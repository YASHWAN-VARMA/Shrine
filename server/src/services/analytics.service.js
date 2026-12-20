'use strict';

const dateKey = require('../utils/dateKey');
const ApiError = require('../utils/ApiError');
const habitStats = require('./habitStats.service');
const habitEntryRepository = require('../repositories/habitEntry.repository');
const cpRepository = require('../repositories/cp.repository');
const opensourceRepository = require('../repositories/opensource.repository');
const dailyLogRepository = require('../repositories/dailyLog.repository');
const achievementRepository = require('../repositories/achievement.repository');
const projectRepository = require('../repositories/project.repository');
const skillRepository = require('../repositories/skill.repository');
const learningRepository = require('../repositories/learning.repository');

const METRICS = ['activity', 'habits', 'problems'];

// A year and a bit is the widest window the heatmap renders, so a `range=all` dashboard
// does not ship 9,000 zero days. Anything older is still reachable by asking for explicit
// dates.
const MAX_HEATMAP_DAYS = 400;

function windowFor(fromKey, toKey) {
  const from = dateKey.assertDayKey(fromKey);
  const to = dateKey.assertDayKey(toKey);
  if (dateKey.daysBetween(from, to) < 0) {
    throw ApiError.badRequest('INVALID_RANGE', '`from` is after `to`.', [
      { path: 'from', message: 'Must be on or before `to`.' },
    ]);
  }
  if (dateKey.daysBetween(from, to) + 1 > MAX_HEATMAP_DAYS) {
    return { from: dateKey.addDays(to, -(MAX_HEATMAP_DAYS - 1)), to, capped: true };
  }
  return { from, to, capped: false };
}

// One row per day in the window. Days with nothing recorded are present with a zero, so
// the client renders a continuous calendar instead of guessing at gaps.
async function heatmap(userId, { fromKey, toKey, metric = 'activity' }) {
  if (!METRICS.includes(metric)) {
    throw ApiError.badRequest('INVALID_METRIC', 'Unknown metric: ' + String(metric), [
      { path: 'metric', message: 'Use one of: ' + METRICS.join(', ') + '.' },
    ]);
  }

  const { from, to, capped } = windowFor(fromKey, toKey);

  const [entries, problemsPerDay, logs, contributions, achievementDays] = await Promise.all([
    habitEntryRepository.listInRange(userId, from, to),
    cpRepository.problemsPerDay(userId, from, to),
    dailyLogRepository.summariesInRange(userId, from, to),
    opensourceRepository.mergedPerDay(userId, from, to),
    achievementRepository.dayKeysInRange(userId, from, to),
  ]);

  const perDay = new Map();
  const bucket = (dayKey) => {
    if (!perDay.has(dayKey)) {
      perDay.set(dayKey, { journal: 0, habits: 0, problems: 0, contributions: 0, achievements: 0 });
    }
    return perDay.get(dayKey);
  };

  for (const log of logs) bucket(log.dayKey).journal += 1;
  for (const entry of entries) {
    if (entry.status === 'completed') bucket(entry.dayKey).habits += 1;
  }
  for (const row of problemsPerDay) bucket(row._id).problems += row.count;
  for (const row of contributions) bucket(row._id).contributions += row.count;
  for (const row of achievementDays) bucket(row.dayKey).achievements += 1;

  const data = dateKey.eachDay(from, to).map((dayKey) => {
    const breakdown = perDay.get(dayKey) || {
      journal: 0,
      habits: 0,
      problems: 0,
      contributions: 0,
      achievements: 0,
    };
    const value =
      metric === 'habits'
        ? breakdown.habits
        : metric === 'problems'
          ? breakdown.problems
          : breakdown.journal + breakdown.habits + breakdown.problems + breakdown.contributions + breakdown.achievements;
    return { dayKey, value, breakdown };
  });

  return {
    data,
    meta: {
      metric,
      from,
      to,
      days: data.length,
      capped,
      total: data.reduce((sum, day) => sum + day.value, 0),
    },
  };
}

// Totals per module for a window. Same sources as the dashboard, without the per-item
// lists, so a "this month in numbers" view stays one request.
async function summary(userId, timeZone, { fromKey, toKey, weekStartsOn = 1 }) {
  const from = dateKey.assertDayKey(fromKey);
  const to = dateKey.assertDayKey(toKey);
  if (dateKey.daysBetween(from, to) < 0) {
    throw ApiError.badRequest('INVALID_RANGE', '`from` is after `to`.', [
      { path: 'from', message: 'Must be on or before `to`.' },
    ]);
  }

  const [habits, problems, contributions, logs, achievements, projects, skills, learning] =
    await Promise.all([
      habitStats.stats(userId, timeZone, { fromKey: from, toKey: to, weekStartsOn }),
      cpRepository.totals(userId, from, to),
      opensourceRepository.contributionsByKind(userId, from, to),
      dailyLogRepository.summariesInRange(userId, from, to),
      achievementRepository.countInRange(userId, from, to),
      projectRepository.list(userId, {}),
      skillRepository.list(userId, {}),
      learningRepository.list(userId, { status: 'learning' }),
    ]);

  const openSource = contributions.reduce(
    (acc, row) => {
      acc.total += row.count;
      if (row._id === 'pr-merged') acc.prsMerged += row.count;
      return acc;
    },
    { total: 0, prsMerged: 0 }
  );

  return {
    from,
    to,
    habits: {
      scheduled: habits.totals.scheduled,
      completed: habits.totals.completed,
      missed: habits.totals.missed,
      completionRate: habits.totals.completionRate,
    },
    problems: { solved: problems.problems, activeDays: problems.activeDays },
    contests: { attended: problems.contests },
    openSource,
    journal: { days: logs.length },
    achievements: { count: achievements },
    projects: {
      total: projects.length,
      completed: projects.filter((project) => project.status === 'completed').length,
    },
    skills: { total: skills.length },
    learning: { activeTopics: learning.length },
  };
}

module.exports = { METRICS, MAX_HEATMAP_DAYS, heatmap, summary };
