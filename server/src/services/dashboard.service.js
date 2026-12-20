'use strict';

const dateKey = require('../utils/dateKey');
const ApiError = require('../utils/ApiError');
const habitStats = require('./habitStats.service');
const goalService = require('./goal.service');
const analytics = require('./analytics.service');
const dailyLogRepository = require('../repositories/dailyLog.repository');
const cpRepository = require('../repositories/cp.repository');
const opensourceRepository = require('../repositories/opensource.repository');
const skillRepository = require('../repositories/skill.repository');
const learningRepository = require('../repositories/learning.repository');
const projectRepository = require('../repositories/project.repository');
const achievementRepository = require('../repositories/achievement.repository');
const goalRepository = require('../repositories/goal.repository');

const RANGES = ['today', 'week', 'month', 'all'];

// The dashboard is the most-read endpoint and it costs a dozen aggregations, so it is
// cached per user and range for 30 seconds. The cache is off under test, where a read
// must see a record written a millisecond earlier.
const CACHE_TTL_MS = process.env.NODE_ENV === 'test' ? 0 : 30000;
const cache = new Map();

function rangeFor(range, timeZone, weekStartsOn = 1, anchorDay = null) {
  if (!RANGES.includes(range)) {
    throw ApiError.badRequest('INVALID_RANGE', 'Unknown range: ' + String(range), [
      { path: 'range', message: 'Use one of: ' + RANGES.join(', ') + '.' },
    ]);
  }
  const today = dateKey.todayKey(timeZone);
  const anchor = anchorDay ? dateKey.assertDayKey(anchorDay) : today;
  switch (range) {
    case 'week':
      return { from: dateKey.startOfWeek(anchor, weekStartsOn), to: anchor };
    case 'month':
      return { from: dateKey.startOfMonth(anchor), to: anchor };
    case 'all':
      // Everything this account has ever recorded; the floor is a real day key so the
      // range stays a valid string comparison.
      return { from: '2000-01-01', to: anchor };
    default:
      return { from: anchor, to: anchor };
  }
}

async function assemble(userId, timeZone, { range, from, to, weekStartsOn }) {
  const today = dateKey.todayKey(timeZone);

  const [
    todayLog,
    journalDays,
    habits,
    problemsByDifficulty,
    problemsByPlatform,
    contests,
    contributionsByKind,
    learning,
    skills,
    projects,
    achievements,
    goals,
    heatmap,
  ] = await Promise.all([
    dailyLogRepository.findByDay(userId, today),
    dailyLogRepository.summariesInRange(userId, from, to),
    habitStats.stats(userId, timeZone, { fromKey: from, toKey: to, weekStartsOn }),
    cpRepository.problemsByDifficulty(userId, from, to),
    cpRepository.problemsByPlatform(userId, from, to),
    cpRepository.listContests(userId, { fromKey: from, toKey: to, limit: 10 }),
    opensourceRepository.contributionsByKind(userId, from, to),
    learningRepository.list(userId, {}),
    skillRepository.list(userId, {}),
    projectRepository.list(userId, {}),
    achievementRepository.list(userId, { fromKey: from, toKey: to, limit: 5 }),
    goalService.list(userId, { status: 'active' }),
    analytics.heatmap(userId, { fromKey: from, toKey: to, metric: 'activity' }),
  ]);

  const openSource = contributionsByKind.reduce(
    (acc, row) => {
      acc.contributions += row.count;
      if (row._id === 'pr-merged') acc.prsMerged += row.count;
      if (row._id === 'pr-opened') acc.prsOpened += row.count;
      if (row._id === 'issue-explored' || row._id === 'issue-worked') acc.issuesOpened += row.count;
      return acc;
    },
    { prsOpened: 0, prsMerged: 0, issuesOpened: 0, contributions: 0 }
  );

  const byDifficulty = {};
  for (const row of problemsByDifficulty) {
    byDifficulty[row._id || 'unrated'] = row.count;
  }

  const activeTopics = learning.filter((record) => record.status === 'learning');

  const byStatus = {};
  for (const skill of skills) {
    byStatus[skill.status] = (byStatus[skill.status] || 0) + 1;
  }

  return {
    range,
    from,
    to,
    today: {
      dayKey: today,
      hasLog: Boolean(todayLog),
      mood: todayLog ? todayLog.mood : null,
      energy: todayLog ? todayLog.energy : null,
    },
    habits: {
      scheduled: habits.totals.scheduled,
      completed: habits.totals.completed,
      missed: habits.totals.missed,
      skipped: habits.totals.skipped,
      completionRate: habits.totals.completionRate,
      byHabit: habits.habits.map((habit) => ({
        habitId: habit.habitId,
        name: habit.name,
        scheduled: habit.scheduled,
        completed: habit.completed,
        streak: habit.streak.current,
      })),
    },
    problems: {
      solved: problemsByPlatform.reduce((sum, row) => sum + row.problems, 0),
      byDifficulty,
      byPlatform: problemsByPlatform.map((row) => ({ platform: row.name, count: row.problems })),
    },
    contests: contests.rows.map((contest) => ({
      contestId: contest._id,
      name: contest.name,
      platform: contest.platformName,
      dayKey: contest.dayKey,
      ratingDelta: contest.ratingDelta,
    })),
    openSource,
    learning: {
      activeTopics: activeTopics.length,
      milestonesCompleted: learning.reduce((sum, record) => sum + (record.milestones || []).length, 0),
      byTopic: activeTopics.map((record) => ({
        id: record._id,
        topic: record.topic,
        status: record.status,
        milestones: (record.milestones || []).length,
      })),
    },
    skills: {
      total: skills.length,
      byStatus,
    },
    projects: {
      total: projects.length,
      ongoing: projects.filter((project) => project.status === 'ongoing').length,
      completed: projects.filter((project) => project.status === 'completed').length,
    },
    achievements: achievements.rows.map((achievement) => ({
      id: achievement._id,
      title: achievement.title,
      dayKey: achievement.dayKey,
    })),
    goals: goals.map((goal) => ({
      id: goal._id,
      title: goal.title,
      current: goal.current,
      target: goal.targetValue,
      dueOn: goal.dueOn,
    })),
    journalDays: journalDays.length,
    heatmap: heatmap.data,
  };
}

async function build(userId, timeZone, { range = 'today', anchorDay = null, weekStartsOn = 1 } = {}) {
  const { from, to } = rangeFor(range, timeZone, weekStartsOn, anchorDay);
  const key = [userId, range, from, to, weekStartsOn].join('|');

  if (CACHE_TTL_MS > 0) {
    const hit = cache.get(key);
    if (hit && hit.expiresAt > Date.now()) return hit.value;
  }

  const value = await assemble(userId, timeZone, { range, from, to, weekStartsOn });

  if (CACHE_TTL_MS > 0) {
    cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
    // One entry per user and range, so the map cannot grow past a handful of keys.
    if (cache.size > 200) {
      for (const [entryKey, entry] of cache) {
        if (entry.expiresAt <= Date.now()) cache.delete(entryKey);
      }
    }
  }

  return value;
}

function clearCache() {
  cache.clear();
}

module.exports = { RANGES, rangeFor, build, clearCache };
