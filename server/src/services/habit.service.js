'use strict';

const ApiError = require('../utils/ApiError');
const dateKey = require('../utils/dateKey');
const habitRepository = require('../repositories/habit.repository');
const habitEntryRepository = require('../repositories/habitEntry.repository');

// Changing a habit definition never rewrites an entry. This is where that is enforced:
// every entry write copies the fields it needs from the habit as it is right now.
function snapshotOf(habit) {
  return {
    habitName: habit.name,
    habitCategory: habit.category,
    targetValue: habit.targetValue,
    unit: habit.unit,
    allowMultiple: habit.allowMultiplePerDay,
    frequencySnapshot: {
      type: habit.frequency.type,
      timesPerWeek: habit.frequency.timesPerWeek,
      timesPerMonth: habit.frequency.timesPerMonth,
      daysOfWeek: habit.frequency.daysOfWeek,
    },
  };
}

async function list(userId, timeZone, { includeArchived = false } = {}) {
  const habits = await habitRepository.listForUser(userId, { includeArchived });
  const today = dateKey.todayKey(timeZone);
  const entries = await habitEntryRepository.listInRange(userId, today, today);
  const byHabit = new Map(entries.map((entry) => [String(entry.habitId), entry]));

  return habits.map((habit) => {
    const entry = byHabit.get(String(habit._id));
    return {
      ...habit.toJSON(),
      today: {
        dayKey: today,
        status: entry ? entry.status : null,
        value: entry ? entry.value : null,
        note: entry ? entry.note : null,
      },
    };
  });
}

async function get(userId, habitId) {
  const habit = await habitRepository.findById(userId, habitId);
  if (!habit) throw ApiError.notFound('Habit not found.');
  return habit;
}

async function create(userId, payload) {
  const slug = await habitRepository.uniqueSlug(userId, payload.name);
  return habitRepository.create({ ...payload, userId, slug });
}

// A rename is allowed and keeps the slug. History is unaffected because entries carry
// their own copy of the name.
async function update(userId, habitId, changes) {
  await get(userId, habitId);
  const allowed = [
    'name',
    'description',
    'category',
    'frequency',
    'targetValue',
    'unit',
    'schedule',
    'allowMultiplePerDay',
    'color',
    'icon',
    'sortOrder',
  ];
  const update = {};
  for (const key of allowed) {
    if (changes[key] !== undefined) update[key] = changes[key];
  }
  if (Object.keys(update).length === 0) return get(userId, habitId);
  const updated = await habitRepository.updateById(userId, habitId, update);
  if (!updated) throw ApiError.notFound('Habit not found.');
  return updated;
}

async function setArchived(userId, habitId, archived) {
  const habit = await habitRepository.setArchived(userId, habitId, archived);
  if (!habit) throw ApiError.notFound('Habit not found.');
  return habit;
}

// A habit with entries is archived, not deleted: the entries are the history.
async function remove(userId, habitId) {
  await get(userId, habitId);
  const entries = await habitEntryRepository.countForHabit(userId, habitId);
  if (entries > 0) {
    throw ApiError.conflict('HAS_CHILDREN', 'This habit has entries. Archive it instead.', {
      entries,
    });
  }
  await habitRepository.updateById(userId, habitId, { deletedAt: new Date() });
  return { deleted: true };
}

async function setEntry(userId, timeZone, habitId, dayKeyValue, { status, value, note, source }) {
  const habit = await get(userId, habitId);
  const dayKey = dateKey.assertDayKey(dayKeyValue);
  const dayStart = dateKey.dayStartFor(dayKey, timeZone);

  const entry = await habitEntryRepository.upsertForDay({
    userId,
    habitId: habit._id,
    dayKey,
    dayStart,
    allowMultiple: habit.allowMultiplePerDay,
    fields: {
      status: status || 'completed',
      value: value === undefined ? null : value,
      note: note === undefined ? null : note,
      source: source || 'manual',
      ...snapshotOf(habit),
    },
  });

  return entry;
}

async function removeEntry(userId, habitId, dayKeyValue) {
  const dayKey = dateKey.assertDayKey(dayKeyValue);
  const removed = await habitEntryRepository.deleteForDay(userId, habitId, dayKey);
  if (!removed) throw ApiError.notFound('No entry for that habit on that day.');
  return { deleted: true };
}

async function entriesInRange(userId, fromKey, toKey, { habitIds = null } = {}) {
  const from = dateKey.assertDayKey(fromKey);
  const to = dateKey.assertDayKey(toKey);
  return habitEntryRepository.listInRange(userId, from, to, { habitIds });
}

module.exports = {
  snapshotOf,
  list,
  get,
  create,
  update,
  setArchived,
  remove,
  setEntry,
  removeEntry,
  entriesInRange,
};
