'use strict';

const ApiError = require('../utils/ApiError');
const dateKey = require('../utils/dateKey');
const slugify = require('../utils/slug');
const cpRepository = require('../repositories/cp.repository');
const platformRepository = require('../repositories/platform.repository');

// The identity of a problem is the platform plus a slug of its name, unless a revisit is
// deliberate, in which case the day is part of the key so the re-solve is its own record.
function buildProblemKey(platformSlug, problemName, { isRevisit = false, solvedOn } = {}) {
  const base = platformSlug + ':' + (slugify(problemName) || 'problem');
  return isRevisit ? base + ':revisit:' + solvedOn : base;
}

function buildContestKey(platformSlug, name, contestUrl) {
  if (contestUrl) {
    const tail = contestUrl.replace(/\/+$/, '').split('/').pop();
    if (tail) return platformSlug + ':' + slugify(tail);
  }
  return platformSlug + ':' + (slugify(name) || 'contest');
}

async function platformOrThrow(userId, platformId) {
  const platform = await platformRepository.findById(userId, platformId);
  if (!platform) throw ApiError.notFound('Platform not found.');
  return platform;
}

// Difficulty is stored as given and also as a 1 to 10 rank, so a chart can compare
// LeetCode and CodeChef on one axis.
function difficultyRankFor(difficulty) {
  if (!difficulty) return null;
  const named = { easy: 3, medium: 5, hard: 8 };
  const lower = String(difficulty).toLowerCase();
  if (named[lower]) return named[lower];
  const numeric = Number(difficulty);
  if (Number.isFinite(numeric) && numeric >= 1 && numeric <= 10) return Math.round(numeric);
  return null;
}

async function createProblem(userId, timeZone, payload) {
  const platform = await platformOrThrow(userId, payload.platformId);
  const solvedOn = dateKey.assertDayKey(payload.solvedOn);
  const problemKey = buildProblemKey(platform.slug, payload.problemName, {
    isRevisit: payload.isRevisit,
    solvedOn,
  });

  const existing = await cpRepository.findProblemByKey(userId, platform._id, problemKey);
  if (existing) {
    throw ApiError.conflict('DUPLICATE', 'That problem is already recorded.', {
      existingId: String(existing._id),
      problemKey,
    });
  }

  return cpRepository.createProblem({
    userId,
    platformId: platform._id,
    platformName: platform.name,
    problemKey,
    problemName: payload.problemName,
    problemUrl: payload.problemUrl || null,
    difficulty: payload.difficulty || null,
    difficultyRank: difficultyRankFor(payload.difficulty),
    topics: payload.topics || [],
    solvedOn,
    dayStart: dateKey.dayStartFor(solvedOn, timeZone),
    solvedAt: payload.solvedAt ? new Date(payload.solvedAt) : null,
    attempts: payload.attempts === undefined ? null : payload.attempts,
    timeMinutes: payload.timeMinutes === undefined ? null : payload.timeMinutes,
    language: payload.language || null,
    solutionUrl: payload.solutionUrl || null,
    notes: payload.notes || null,
    isRevisit: Boolean(payload.isRevisit),
  });
}

async function listProblems(userId, query) {
  const from = dateKey.assertDayKey(query.from);
  const to = dateKey.assertDayKey(query.to);
  const { rows, nextCursor } = await cpRepository.listProblems(userId, {
    platformId: query.platformId || null,
    difficulty: query.difficulty || null,
    topic: query.topic || null,
    fromKey: from,
    toKey: to,
    limit: query.limit || 50,
    cursor: query.cursor || null,
  });
  return { data: rows, meta: { limit: query.limit || 50, nextCursor, hasMore: Boolean(nextCursor) } };
}

async function getProblem(userId, id) {
  const record = await cpRepository.findProblem(userId, id);
  if (!record) throw ApiError.notFound('Problem not found.');
  return record;
}

async function updateProblem(userId, id, changes) {
  const record = await getProblem(userId, id);
  const update = {};
  for (const key of [
    'problemName',
    'problemUrl',
    'difficulty',
    'topics',
    'solvedAt',
    'attempts',
    'timeMinutes',
    'language',
    'solutionUrl',
    'notes',
  ]) {
    if (changes[key] !== undefined) update[key] = changes[key];
  }
  if (changes.difficulty !== undefined) {
    update.difficultyRank = difficultyRankFor(changes.difficulty);
  }
  if (changes.solvedOn !== undefined) {
    const solvedOn = dateKey.assertDayKey(changes.solvedOn);
    update.solvedOn = solvedOn;
    update.dayStart = dateKey.dayStartFor(solvedOn, 'Asia/Kolkata');
  }
  const updated = await cpRepository.updateProblem(userId, id, update);
  if (!updated) throw ApiError.notFound('Problem not found.');
  return { updated, record };
}

async function deleteProblem(userId, id) {
  const removed = await cpRepository.deleteProblem(userId, id);
  if (!removed) throw ApiError.notFound('Problem not found.');
  return { deleted: true };
}

async function createContest(userId, timeZone, payload) {
  const platform = await platformOrThrow(userId, payload.platformId);
  const dayKey = dateKey.assertDayKey(payload.dayKey);
  const contestKey = payload.contestKey
    ? platform.slug + ':' + slugify(payload.contestKey)
    : buildContestKey(platform.slug, payload.name, payload.contestUrl);

  const existing = await cpRepository.findContestByKey(userId, platform._id, contestKey);
  if (existing) {
    throw ApiError.conflict('DUPLICATE', 'That contest is already recorded.', {
      existingId: String(existing._id),
      contestKey,
    });
  }

  const ratingDelta =
    payload.ratingBefore !== undefined &&
    payload.ratingBefore !== null &&
    payload.ratingAfter !== undefined &&
    payload.ratingAfter !== null
      ? payload.ratingAfter - payload.ratingBefore
      : null;

  return cpRepository.createContest({
    userId,
    platformId: platform._id,
    platformName: platform.name,
    contestKey,
    name: payload.name,
    contestUrl: payload.contestUrl || null,
    dayKey,
    dayStart: dateKey.dayStartFor(dayKey, timeZone),
    participated: payload.participated === undefined ? true : payload.participated,
    rank: payload.rank === undefined ? null : payload.rank,
    totalParticipants: payload.totalParticipants === undefined ? null : payload.totalParticipants,
    problemsSolved: payload.problemsSolved === undefined ? null : payload.problemsSolved,
    ratingBefore: payload.ratingBefore === undefined ? null : payload.ratingBefore,
    ratingAfter: payload.ratingAfter === undefined ? null : payload.ratingAfter,
    ratingDelta,
    performance: payload.performance || {},
    division: payload.division || null,
    notes: payload.notes || null,
    visibility: payload.visibility || 'private',
    shareSlug: payload.shareSlug || null,
  });
}

async function listContests(userId, query) {
  const from = dateKey.assertDayKey(query.from);
  const to = dateKey.assertDayKey(query.to);
  const { rows, nextCursor } = await cpRepository.listContests(userId, {
    platformId: query.platformId || null,
    fromKey: from,
    toKey: to,
    limit: query.limit || 50,
    cursor: query.cursor || null,
  });
  return { data: rows, meta: { limit: query.limit || 50, nextCursor, hasMore: Boolean(nextCursor) } };
}

async function getContest(userId, id) {
  const record = await cpRepository.findContest(userId, id);
  if (!record) throw ApiError.notFound('Contest not found.');
  return record;
}

// The rating change is always recomputed from before and after, never taken from input.
async function updateContest(userId, id, changes) {
  const record = await getContest(userId, id);
  const update = {};
  for (const key of [
    'name',
    'contestUrl',
    'participated',
    'rank',
    'totalParticipants',
    'problemsSolved',
    'ratingBefore',
    'ratingAfter',
    'performance',
    'division',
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
  const before = update.ratingBefore !== undefined ? update.ratingBefore : record.ratingBefore;
  const after = update.ratingAfter !== undefined ? update.ratingAfter : record.ratingAfter;
  update.ratingDelta = before !== null && after !== null ? after - before : null;

  const updated = await cpRepository.updateContest(userId, id, update);
  if (!updated) throw ApiError.notFound('Contest not found.');
  return updated;
}

async function deleteContest(userId, id) {
  const removed = await cpRepository.deleteContest(userId, id);
  if (!removed) throw ApiError.notFound('Contest not found.');
  return { deleted: true };
}

module.exports = {
  buildProblemKey,
  buildContestKey,
  difficultyRankFor,
  createProblem,
  listProblems,
  getProblem,
  updateProblem,
  deleteProblem,
  createContest,
  listContests,
  getContest,
  updateContest,
  deleteContest,
};
