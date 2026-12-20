'use strict';

const ApiError = require('../utils/ApiError');
const dateKey = require('../utils/dateKey');
const learningRepository = require('../repositories/learning.repository');

const WRITABLE = [
  'topic',
  'skillIds',
  'goal',
  'startedOn',
  'targetOn',
  'completedOn',
  'resources',
  'notes',
  'tags',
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
  return learningRepository.list(userId, {
    status: query.status || null,
    skillId: query.skillId || null,
  });
}

async function get(userId, id) {
  const record = await learningRepository.findById(userId, id);
  if (!record) throw ApiError.notFound('Learning record not found.');
  return record;
}

async function create(userId, payload) {
  const slug = await learningRepository.uniqueSlug(userId, payload.topic);
  const status = payload.status || 'learning';
  return learningRepository.create({
    ...payload,
    userId,
    slug,
    status,
    statusHistory: [{ from: null, to: status, changedAt: new Date(), note: 'Created' }],
  });
}

// `status` in a PATCH is treated as a status change, not a silent overwrite: it appends
// to the history exactly as the dedicated endpoint would.
async function update(userId, timeZone, id, changes) {
  const record = await get(userId, id);
  const update_ = pick(changes);

  if (changes.status !== undefined && changes.status !== record.status) {
    const change = {
      from: record.status,
      to: changes.status,
      changedAt: new Date(),
      note: changes.statusNote || null,
    };
    const updated = await learningRepository.appendStatus(userId, id, change);
    if (Object.keys(update_).length === 0) return updated;
    return learningRepository.updateById(userId, id, update_);
  }

  if (Object.keys(update_).length === 0) return record;
  const updated = await learningRepository.updateById(userId, id, update_);
  if (!updated) throw ApiError.notFound('Learning record not found.');
  return updated;
}

async function changeStatus(userId, id, { status, note }) {
  const record = await get(userId, id);
  if (record.status === status) {
    throw ApiError.unprocessable('SAME_STATUS', 'The topic is already ' + status + '.');
  }
  const patch = { status: record.status };
  return learningRepository.appendStatus(userId, id, {
    from: patch.status,
    to: status,
    changedAt: new Date(),
    note: note || null,
  });
}

async function remove(userId, id) {
  await get(userId, id);
  await learningRepository.softDelete(userId, id);
  return { deleted: true };
}

async function addMilestone(userId, timeZone, id, payload) {
  await get(userId, id);
  const dayKey = dateKey.assertDayKey(payload.dayKey);
  return learningRepository.pushMilestone(userId, id, {
    title: payload.title,
    dayKey,
    dayStart: dateKey.dayStartFor(dayKey, timeZone),
    note: payload.note === undefined ? null : payload.note,
    evidenceUrl: payload.evidenceUrl === undefined ? null : payload.evidenceUrl,
  });
}

async function updateMilestone(userId, timeZone, id, milestoneId, changes) {
  await get(userId, id);
  const update_ = {};
  for (const key of ['title', 'note', 'evidenceUrl']) {
    if (changes[key] !== undefined) update_[key] = changes[key];
  }
  if (changes.dayKey !== undefined) {
    const dayKey = dateKey.assertDayKey(changes.dayKey);
    update_.dayKey = dayKey;
    update_.dayStart = dateKey.dayStartFor(dayKey, timeZone);
  }
  const updated = await learningRepository.updateMilestone(userId, id, milestoneId, update_);
  if (!updated) throw ApiError.notFound('Milestone not found.');
  return updated;
}

async function removeMilestone(userId, id, milestoneId) {
  await get(userId, id);
  const updated = await learningRepository.removeMilestone(userId, id, milestoneId);
  if (!updated) throw ApiError.notFound('Milestone not found.');
  return updated;
}

module.exports = {
  list,
  get,
  create,
  update,
  changeStatus,
  remove,
  addMilestone,
  updateMilestone,
  removeMilestone,
};
