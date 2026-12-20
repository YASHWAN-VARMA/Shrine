'use strict';

const ApiError = require('../utils/ApiError');
const dateKey = require('../utils/dateKey');
const skillRepository = require('../repositories/skill.repository');

const WRITABLE = [
  'name',
  'category',
  'proficiency',
  'startedOn',
  'lastPracticedOn',
  'resources',
  'notes',
  'relatedProjectIds',
  'relatedContributionIds',
  'relatedLearningIds',
  'evidence',
  'visibility',
  'shareSlug',
];

function pick(changes) {
  const update = {};
  for (const key of WRITABLE) {
    if (changes[key] !== undefined) update[key] = changes[key];
  }
  return update;
}

async function list(userId, query = {}) {
  return skillRepository.list(userId, {
    category: query.category || null,
    status: query.status || null,
    visibility: query.visibility || null,
  });
}

async function get(userId, skillId) {
  const skill = await skillRepository.findById(userId, skillId);
  if (!skill) throw ApiError.notFound('Skill not found.');
  return skill;
}

async function create(userId, payload) {
  const slug = await skillRepository.uniqueSlug(userId, payload.name);
  const status = payload.status || 'interested';
  return skillRepository.create({
    ...payload,
    userId,
    slug,
    status,
    // The first history entry is the creation, so the timeline is never empty.
    statusHistory: [{ from: null, to: status, changedAt: new Date(), note: 'Created' }],
  });
}

// Status is deliberately not assignable here: it must go through changeStatus so the
// history stays complete. The validator rejects it before this runs.
async function update(userId, skillId, changes) {
  await get(userId, skillId);
  const update_ = pick(changes);
  if (Object.keys(update_).length === 0) return get(userId, skillId);
  const updated = await skillRepository.updateById(userId, skillId, update_);
  if (!updated) throw ApiError.notFound('Skill not found.');
  return updated;
}

async function changeStatus(userId, skillId, { status, note, evidenceUrl }) {
  const skill = await get(userId, skillId);
  if (skill.status === status) {
    throw ApiError.unprocessable('SAME_STATUS', 'The skill is already ' + status + '.');
  }
  return skillRepository.appendStatus(userId, skillId, {
    from: skill.status,
    to: status,
    changedAt: new Date(),
    note: note || null,
    evidenceUrl: evidenceUrl || null,
  });
}

async function remove(userId, skillId) {
  await get(userId, skillId);
  await skillRepository.updateById(userId, skillId, { deletedAt: new Date() });
  return { deleted: true };
}

async function listMilestones(userId, skillId) {
  await get(userId, skillId);
  return skillRepository.listMilestones(userId, skillId);
}

async function addMilestone(userId, timeZone, skillId, payload) {
  const skill = await get(userId, skillId);
  const dayKey = dateKey.assertDayKey(payload.dayKey);
  return skillRepository.createMilestone({
    userId,
    skillId: skill._id,
    title: payload.title,
    description: payload.description === undefined ? null : payload.description,
    dayKey,
    dayStart: dateKey.dayStartFor(dayKey, timeZone),
    evidenceUrl: payload.evidenceUrl === undefined ? null : payload.evidenceUrl,
    relatedProjectId: payload.relatedProjectId || null,
  });
}

async function updateMilestone(userId, skillId, milestoneId, changes) {
  await get(userId, skillId);
  const update_ = {};
  for (const key of ['title', 'description', 'evidenceUrl', 'relatedProjectId', 'dayKey']) {
    if (changes[key] !== undefined) update_[key] = changes[key];
  }
  if (update_.dayKey) {
    const dayKey = dateKey.assertDayKey(update_.dayKey);
    update_.dayKey = dayKey;
    update_.dayStart = dateKey.dayStartFor(dayKey, 'Asia/Kolkata');
  }
  const updated = await skillRepository.updateMilestone(userId, skillId, milestoneId, update_);
  if (!updated) throw ApiError.notFound('Milestone not found.');
  return updated;
}

async function removeMilestone(userId, skillId, milestoneId) {
  await get(userId, skillId);
  const removed = await skillRepository.deleteMilestone(userId, skillId, milestoneId);
  if (!removed) throw ApiError.notFound('Milestone not found.');
  return { deleted: true };
}

// The progression timeline: status changes and milestones in one ordered list, which is
// what the skill screen draws.
async function timeline(userId, skillId) {
  const skill = await get(userId, skillId);
  const milestones = await skillRepository.listMilestones(userId, skillId);

  const statusEvents = skill.statusHistory.map((change) => ({
    kind: 'status',
    dayKey: dateKey.dayKeyFor(change.changedAt, 'Asia/Kolkata'),
    occurredAt: change.changedAt,
    from: change.from,
    to: change.to,
    title: change.from ? change.from + ' to ' + change.to : 'Started as ' + change.to,
    note: change.note,
  }));

  const milestoneEvents = milestones.map((milestone) => ({
    kind: 'milestone',
    dayKey: milestone.dayKey,
    occurredAt: milestone.dayStart,
    title: milestone.title,
    note: milestone.description,
    evidenceUrl: milestone.evidenceUrl,
    milestoneId: milestone._id,
  }));

  const events = [...statusEvents, ...milestoneEvents].sort((a, b) => {
    if (a.dayKey === b.dayKey) return new Date(a.occurredAt) - new Date(b.occurredAt);
    return a.dayKey < b.dayKey ? -1 : 1;
  });

  return { skillId: skill._id, name: skill.name, status: skill.status, events };
}

module.exports = {
  list,
  get,
  create,
  update,
  changeStatus,
  remove,
  listMilestones,
  addMilestone,
  updateMilestone,
  removeMilestone,
  timeline,
};
