'use strict';

const ApiError = require('../utils/ApiError');
const dateKey = require('../utils/dateKey');
const slugify = require('../utils/slug');
const goalRepository = require('../repositories/goal.repository');

// The current value of a goal is the last progress entry, computed on read so it cannot
// drift from the log.
function withProgress(goal) {
  const entries = goal.progress || [];
  const current = entries.length ? entries[entries.length - 1].value : 0;
  const target = goal.targetValue;
  return {
    ...goal.toJSON(),
    current,
    remaining: target === null ? null : Math.max(0, target - current),
    percentComplete: target ? Math.min(100, Math.round((current / target) * 100)) : null,
    entries: entries.length,
  };
}

async function list(userId, query = {}) {
  const goals = await goalRepository.list(userId, {
    status: query.status || null,
    scope: query.scope || null,
  });
  return goals.map(withProgress);
}

async function get(userId, id) {
  const goal = await goalRepository.findById(userId, id);
  if (!goal) throw ApiError.notFound('Goal not found.');
  return goal;
}

async function create(userId, payload) {
  const slug = slugify(payload.title);
  const existing = await goalRepository.findBySlug(userId, slug);
  if (existing) throw ApiError.conflict('DUPLICATE', 'A goal with that title already exists.');
  return goalRepository.create({ ...payload, userId, slug });
}

async function update(userId, id, changes) {
  await get(userId, id);
  const update = {};
  for (const key of [
    'title',
    'description',
    'scope',
    'targetValue',
    'unit',
    'startedOn',
    'dueOn',
    'status',
    'linkedSkillIds',
    'linkedProjectIds',
    'completedOn',
  ]) {
    if (changes[key] !== undefined) update[key] = changes[key];
  }
  const updated = await goalRepository.updateById(userId, id, update);
  if (!updated) throw ApiError.notFound('Goal not found.');
  return withProgress(updated);
}

// Appending, not overwriting: a wrong number is corrected by adding a right one.
async function addProgress(userId, timeZone, id, payload) {
  const goal = await get(userId, id);
  const dayKey = dateKey.assertDayKey(payload.dayKey);
  const updated = await goalRepository.pushProgress(userId, id, {
    dayKey,
    dayStart: dateKey.dayStartFor(dayKey, timeZone),
    value: payload.value,
    note: payload.note === undefined ? null : payload.note,
    createdAt: new Date(),
  });
  if (!updated) throw ApiError.notFound('Goal not found.');

  // Reaching the target closes the goal, but only if it was open.
  if (
    goal.targetValue !== null &&
    payload.value >= goal.targetValue &&
    updated.status === 'active'
  ) {
    const closed = await goalRepository.updateById(userId, id, {
      status: 'achieved',
      completedOn: dayKey,
    });
    return withProgress(closed);
  }

  return withProgress(updated);
}

async function remove(userId, id) {
  await get(userId, id);
  await goalRepository.softDelete(userId, id);
  return { deleted: true };
}

module.exports = { list, get, create, update, addProgress, remove, withProgress };
