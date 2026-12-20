'use strict';

const ApiError = require('../utils/ApiError');
const dateKey = require('../utils/dateKey');
const dailyLogRepository = require('../repositories/dailyLog.repository');
const habitRepository = require('../repositories/habit.repository');
const habitEntryRepository = require('../repositories/habitEntry.repository');
const habitStats = require('./habitStats.service');

const WRITABLE = [
  'title',
  'description',
  'highlights',
  'challenges',
  'notes',
  'mood',
  'energy',
  'tags',
];

function pick(changes) {
  const update = {};
  for (const key of WRITABLE) {
    if (changes[key] !== undefined) update[key] = changes[key];
  }
  return update;
}

async function getByDay(userId, dayKeyValue) {
  const dayKey = dateKey.assertDayKey(dayKeyValue);
  const log = await dailyLogRepository.findByDay(userId, dayKey);
  if (!log) throw ApiError.notFound('No journal entry for that day.');
  return log;
}

async function getOrEmpty(userId, timeZone, dayKeyValue) {
  const dayKey = dateKey.assertDayKey(dayKeyValue);
  const log = await dailyLogRepository.findByDay(userId, dayKey);
  if (log) return { dayKey, exists: true, log };
  return { dayKey, exists: false, log: null, timeZone };
}

// Idempotent save from the editor: PUT twice writes one row, not two.
async function upsertByDay(userId, timeZone, dayKeyValue, payload) {
  const dayKey = dateKey.assertDayKey(dayKeyValue);
  const dayStart = dateKey.dayStartFor(dayKey, timeZone);
  return dailyLogRepository.upsertByDay({
    userId,
    dayKey,
    dayStart,
    fields: pick(payload),
  });
}

async function patchByDay(userId, timeZone, dayKeyValue, payload) {
  const dayKey = dateKey.assertDayKey(dayKeyValue);
  const existing = await dailyLogRepository.findByDay(userId, dayKey);
  if (!existing) throw ApiError.notFound('No journal entry for that day.');
  const dayStart = dateKey.dayStartFor(dayKey, timeZone);
  return dailyLogRepository.upsertByDay({
    userId,
    dayKey,
    dayStart,
    fields: pick(payload),
  });
}

async function removeByDay(userId, dayKeyValue) {
  const dayKey = dateKey.assertDayKey(dayKeyValue);
  const removed = await dailyLogRepository.softDelete(userId, dayKey);
  if (!removed) throw ApiError.notFound('No journal entry for that day.');
  return { deleted: true };
}

async function list(userId, { fromKey, toKey, tags = [], limit = 50, cursor = null }) {
  const from = dateKey.assertDayKey(fromKey);
  const to = dateKey.assertDayKey(toKey);
  const { rows, nextCursor } = await dailyLogRepository.listInRange(userId, from, to, {
    tags,
    limit,
    cursor,
  });
  return {
    data: rows,
    meta: { limit, nextCursor, hasMore: Boolean(nextCursor) },
  };
}

// The calendar needs, per day: is there a journal entry, and how did habits go. Habits
// are read once for the whole window, not once per day.
async function calendar(userId, timeZone, { fromKey, toKey }) {
  const from = dateKey.assertDayKey(fromKey);
  const to = dateKey.assertDayKey(toKey);

  const [logs, habits, entries] = await Promise.all([
    dailyLogRepository.summariesInRange(userId, from, to),
    habitRepository.listForUser(userId, { includeArchived: true }),
    habitEntryRepository.listInRange(userId, from, to),
  ]);

  const logByDay = new Map(logs.map((log) => [log.dayKey, log]));
  const entriesByDay = new Map();
  for (const entry of entries) {
    if (!entriesByDay.has(entry.dayKey)) entriesByDay.set(entry.dayKey, []);
    entriesByDay.get(entry.dayKey).push(entry);
  }
  const today = dateKey.todayKey(timeZone);

  return dateKey.eachDay(from, to).map((dayKey) => {
    const log = logByDay.get(dayKey);
    const dayEntries = entriesByDay.get(dayKey) || [];
    const scheduled = habits.filter((habit) => habitStats.isScheduledOn(habit, dayKey)).length;

    return {
      dayKey,
      hasLog: Boolean(log),
      title: log ? log.title : null,
      mood: log ? log.mood : null,
      energy: log ? log.energy : null,
      tags: log ? log.tags : [],
      habitsCompleted: dayEntries.filter((entry) => entry.status === 'completed').length,
      habitsScheduled: scheduled,
      isFuture: dayKey > today,
    };
  });
}

module.exports = { getByDay, getOrEmpty, upsertByDay, patchByDay, removeByDay, list, calendar };
