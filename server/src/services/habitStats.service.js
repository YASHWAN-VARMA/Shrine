'use strict';

const dateKey = require('../utils/dateKey');
const habitRepository = require('../repositories/habit.repository');
const habitEntryRepository = require('../repositories/habitEntry.repository');

// Which days a habit was expected on. This is what makes "missed" honest:
// - daily: every day
// - weekly with chosen weekdays: those weekdays
// - weekly without chosen weekdays, or occasional: nothing is scheduled, so a quiet day
//   is neutral rather than a miss
function isScheduledOn(habit, dayKey) {
  const frequency = habit.frequency || {};
  if (frequency.type === 'daily') return true;
  const days = (frequency.daysOfWeek && frequency.daysOfWeek.length ? frequency.daysOfWeek : habit.schedule?.daysOfWeek) || [];
  if (days.length) return days.includes(dateKey.weekdayIndex(dayKey));
  return false;
}

function scheduledDaysBetween(habit, fromKey, toKey, today) {
  const days = [];
  for (const day of dateKey.eachDay(fromKey, toKey)) {
    if (day > today) break;
    if (isScheduledOn(habit, day)) days.push(day);
  }
  return days;
}

// Streaks are computed, never stored, so they cannot drift from the entries.
function streakFor(habit, entries, today) {
  const completedDays = new Set(
    entries.filter((entry) => entry.status === 'completed').map((entry) => entry.dayKey)
  );

  const scheduled = isScheduledOn(habit, today) || (habit.frequency?.type === 'daily');
  let current = 0;
  let cursor = today;
  let guard = 0;

  // Walk backwards over the days that counted. A day with no expectation is skipped,
  // not counted and not broken, which is why an occasional habit can hold a streak.
  while (guard < 400) {
    guard += 1;
    const expected = scheduled ? isScheduledOn(habit, cursor) : true;
    if (completedDays.has(cursor)) {
      current += 1;
    } else if (expected) {
      // Today is not a miss yet: it may still be completed.
      if (cursor !== today) break;
    }
    cursor = dateKey.addDays(cursor, -1);
    if (cursor < dateKey.addDays(today, -365)) break;
  }

  const sorted = Array.from(completedDays).sort();
  let longest = 0;
  let run = 0;
  let previous = null;
  for (const day of sorted) {
    run = previous && dateKey.daysBetween(previous, day) === 1 ? run + 1 : 1;
    if (run > longest) longest = run;
    previous = day;
  }

  return { current, longest, lastCompletedOn: sorted.length ? sorted[sorted.length - 1] : null };
}

// Completion rates for a window, per habit and overall. Every number comes from rows.
async function stats(userId, timeZone, { fromKey, toKey, weekStartsOn = 1 }) {
  const from = dateKey.assertDayKey(fromKey);
  const to = dateKey.assertDayKey(toKey);
  const today = dateKey.todayKey(timeZone);

  const habits = await habitRepository.listForUser(userId, { includeArchived: true });
  const entries = await habitEntryRepository.listInRange(userId, from, to);
  const byHabit = new Map();
  for (const entry of entries) {
    const key = String(entry.habitId);
    if (!byHabit.has(key)) byHabit.set(key, []);
    byHabit.get(key).push(entry);
  }

  const perHabit = habits.map((habit) => {
    const habitEntries = byHabit.get(String(habit._id)) || [];
    // Days before the habit existed are not misses. Without this clamp, a habit created
    // today reports every earlier day in the window as missed, which is a number that
    // looks like a fact and is not one. An entry on an earlier day is proof the habit was
    // active then (a backfilled day), so the window starts at the earliest of the two.
    const createdDay = habit.createdAt
      ? dateKey.dayKeyFor(new Date(habit.createdAt), timeZone)
      : from;
    const entryDays = habitEntries.map((entry) => entry.dayKey).sort();
    const firstEntryDay = entryDays.length ? entryDays[0] : createdDay;
    let startDay = firstEntryDay < createdDay ? firstEntryDay : createdDay;
    if (habit.schedule && habit.schedule.effectiveFrom) {
      startDay = habit.schedule.effectiveFrom;
    }
    const windowFrom = startDay > from ? startDay : from;
    const scheduled = scheduledDaysBetween(habit, windowFrom, to, today);
    const scheduledSet = new Set(scheduled);
    const completed = habitEntries.filter((entry) => entry.status === 'completed').length;
    const skipped = habitEntries.filter((entry) => entry.status === 'skipped').length;
    // Today is still open, so it counts towards the rate but can never be a miss yet.
    const missed = scheduled.filter(
      (day) =>
        day < today &&
        !habitEntries.some((entry) => entry.dayKey === day && entry.status !== 'missed')
    ).length;

    return {
      habitId: habit._id,
      name: habit.name,
      category: habit.category,
      archived: Boolean(habit.archivedAt),
      scheduled: scheduledSet.size,
      completed,
      missed,
      skipped,
      completionRate: scheduledSet.size === 0 ? null : Number((completed / scheduledSet.size).toFixed(3)),
      streak: streakFor(habit, habitEntries, today),
    };
  });

  const totals = perHabit.reduce(
    (acc, habit) => {
      acc.scheduled += habit.scheduled;
      acc.completed += habit.completed;
      acc.missed += habit.missed;
      acc.skipped += habit.skipped;
      return acc;
    },
    { scheduled: 0, completed: 0, missed: 0, skipped: 0 }
  );

  return {
    from,
    to,
    weekStartsOn,
    totals: {
      ...totals,
      completionRate: totals.scheduled === 0 ? null : Number((totals.completed / totals.scheduled).toFixed(3)),
    },
    habits: perHabit,
  };
}

async function streak(userId, timeZone, habitId) {
  const habit = await habitRepository.findById(userId, habitId);
  if (!habit) return null;
  const today = dateKey.todayKey(timeZone);
  const entries = await habitEntryRepository.listInRange(userId, dateKey.addDays(today, -365), today, {
    habitIds: [habit._id],
  });
  return { habitId: habit._id, dayKey: today, ...streakFor(habit, entries, today) };
}

module.exports = { isScheduledOn, scheduledDaysBetween, streakFor, stats, streak };
