'use strict';

const crypto = require('crypto');
const ApiError = require('../utils/ApiError');
const dateKey = require('../utils/dateKey');
const slugify = require('../utils/slug');
const achievementRepository = require('../repositories/achievement.repository');
const projectRepository = require('../repositories/project.repository');
const cpRepository = require('../repositories/cp.repository');
const opensourceRepository = require('../repositories/opensource.repository');

const CATEGORIES = ['competitive', 'opensource', 'project', 'learning', 'skill', 'award', 'other'];

function manualDedupeKey(title, dayKey) {
  const hash = crypto.createHash('sha1').update(title.trim().toLowerCase() + '|' + dayKey).digest('hex');
  return 'manual:' + hash;
}

async function list(userId, query = {}) {
  const { rows, nextCursor } = await achievementRepository.list(userId, {
    category: query.category || null,
    visibility: query.visibility || null,
    fromKey: query.from || null,
    toKey: query.to || null,
    limit: query.limit || 50,
    cursor: query.cursor || null,
  });
  return { data: rows, meta: { limit: query.limit || 50, nextCursor, hasMore: Boolean(nextCursor) } };
}

async function get(userId, id) {
  const achievement = await achievementRepository.findById(userId, id);
  if (!achievement) throw ApiError.notFound('Achievement not found.');
  return achievement;
}

async function create(userId, timeZone, payload) {
  const dayKey = dateKey.assertDayKey(payload.dayKey);
  const dedupeKey = manualDedupeKey(payload.title, dayKey);

  const existing = await achievementRepository.findByDedupeKey(userId, dedupeKey);
  if (existing) {
    throw ApiError.conflict('DUPLICATE', 'That achievement is already recorded.', {
      existingId: String(existing._id),
    });
  }

  const slug = slugify(payload.title + '-' + dayKey);
  return achievementRepository.create({
    ...payload,
    userId,
    slug,
    dayKey,
    dayStart: dateKey.dayStartFor(dayKey, timeZone),
    dedupeKey,
    source: { kind: 'manual', ruleKey: null, ruleVersion: null, recordType: null, recordId: null },
  });
}

async function update(userId, id, changes) {
  await get(userId, id);
  const update = {};
  for (const key of [
    'title',
    'description',
    'category',
    'platformId',
    'projectId',
    'contributionId',
    'evidence',
    'featured',
    'notes',
    'visibility',
    'shareSlug',
  ]) {
    if (changes[key] !== undefined) update[key] = changes[key];
  }
  if (changes.dayKey !== undefined) {
    const dayKey = dateKey.assertDayKey(changes.dayKey);
    update.dayKey = dayKey;
    update.dayStart = dateKey.dayStartFor(dayKey, 'Asia/Kolkata');
  }
  const updated = await achievementRepository.updateById(userId, id, update);
  if (!updated) throw ApiError.notFound('Achievement not found.');
  return updated;
}

async function setVisibility(userId, id, { visibility, shareSlug }) {
  const achievement = await get(userId, id);
  if (visibility === 'unlisted' && !shareSlug && !achievement.shareSlug) {
    throw ApiError.badRequest('VALIDATION_ERROR', 'An unlisted achievement needs a share slug.', [
      { path: 'shareSlug', message: 'Required when visibility is unlisted.' },
    ]);
  }
  return achievementRepository.updateById(userId, id, {
    visibility,
    shareSlug: shareSlug === undefined ? achievement.shareSlug : shareSlug,
  });
}

async function remove(userId, id) {
  await get(userId, id);
  await achievementRepository.softDelete(userId, id);
  return { deleted: true };
}

// Suggestions are computed from real records every time and never stored. A suggestion
// only becomes an achievement when it is explicitly accepted, which is what keeps the
// "generated from tracked milestones" requirement from inventing anything.
async function suggestions(userId, timeZone) {
  const today = dateKey.todayKey(timeZone);
  const from = '2000-01-01';
  const existing = await achievementRepository.listDedupeKeys(userId);

  const [totals, contributionsByKind, completedProjects] = await Promise.all([
    cpRepository.totals(userId, from, today),
    opensourceRepository.contributionsByKind(userId, from, today),
    projectRepository.listCompleted(userId),
  ]);

  const merged = (contributionsByKind.find((row) => row._id === 'pr-merged') || { count: 0 }).count;
  const candidates = [];

  for (const target of [50, 100, 200, 300, 500]) {
    if (totals.problems >= target) {
      candidates.push({
        ruleKey: 'cp.problems-' + target,
        title: 'Solved ' + target + ' competitive programming problems',
        reason: 'You have ' + totals.problems + ' problems recorded.',
        category: 'competitive',
        dayKey: today,
        evidence: [],
      });
    }
  }

  for (const target of [10, 25, 50]) {
    if (totals.contests >= target) {
      candidates.push({
        ruleKey: 'cp.contests-' + target,
        title: 'Competed in ' + target + ' programming contests',
        reason: 'You have ' + totals.contests + ' contests recorded.',
        category: 'competitive',
        dayKey: today,
        evidence: [],
      });
    }
  }

  for (const target of [1, 5, 10, 25]) {
    if (merged >= target) {
      candidates.push({
        ruleKey: 'opensource.merged-' + target,
        title:
          target === 1
            ? 'Merged an open-source pull request'
            : 'Merged ' + target + ' open-source pull requests',
        reason: 'You have ' + merged + ' merged pull requests recorded.',
        category: 'opensource',
        dayKey: today,
        evidence: [],
      });
    }
  }

  for (const project of completedProjects) {
    candidates.push({
      ruleKey: 'project.completed-' + project.slug,
      title: 'Completed ' + project.name,
      reason: 'The project is marked completed.',
      category: 'project',
      dayKey: project.completedOn || today,
      projectId: project._id,
      evidence: [],
    });
  }

  return candidates
    .filter((candidate) => !existing.has('rule:' + candidate.ruleKey))
    .map((candidate) => ({ ...candidate, dedupeKey: 'rule:' + candidate.ruleKey }));
}

// Accepting a suggestion re-derives the candidates rather than trusting the client, so a
// rule key that no longer holds is refused instead of creating a false achievement.
async function createFromSuggestion(userId, timeZone, { ruleKey, description, notes, evidence }) {
  const candidates = await suggestions(userId, timeZone);
  const candidate = candidates.find((entry) => entry.ruleKey === ruleKey);
  if (!candidate) {
    throw ApiError.unprocessable(
      'UNKNOWN_SUGGESTION',
      'That milestone is not currently earned by your records.'
    );
  }

  const slug = slugify(candidate.title + '-' + candidate.dayKey);
  return achievementRepository.create({
    userId,
    title: candidate.title,
    slug,
    description: description === undefined ? candidate.reason : description,
    dayKey: candidate.dayKey,
    dayStart: dateKey.dayStartFor(candidate.dayKey, timeZone),
    category: candidate.category,
    projectId: candidate.projectId || null,
    evidence: evidence || candidate.evidence || [],
    notes: notes || null,
    dedupeKey: candidate.dedupeKey,
    source: {
      kind: 'milestone',
      ruleKey: candidate.ruleKey,
      ruleVersion: 1,
      recordType: null,
      recordId: candidate.projectId || null,
    },
  });
}

module.exports = {
  CATEGORIES,
  manualDedupeKey,
  list,
  get,
  create,
  update,
  setVisibility,
  remove,
  suggestions,
  createFromSuggestion,
};
