'use strict';

const dateKey = require('../utils/dateKey');
const cpRepository = require('../repositories/cp.repository');

// Every number here comes from the two collections, grouped at read time. Nothing is
// stored, so a corrected record immediately corrects the chart.
async function stats(userId, { fromKey, toKey }) {
  const from = dateKey.assertDayKey(fromKey);
  const to = dateKey.assertDayKey(toKey);

  const [totals, perDay, byDifficulty, byTopic, problemsPerPlatform, contestsPerPlatform, rating] =
    await Promise.all([
      cpRepository.totals(userId, from, to),
      cpRepository.problemsPerDay(userId, from, to),
      cpRepository.problemsByDifficulty(userId, from, to),
      cpRepository.problemsByTopic(userId, from, to),
      cpRepository.problemsByPlatform(userId, from, to),
      cpRepository.contestsByPlatform(userId, from, to),
      cpRepository.ratingSeries(userId),
    ]);

  let running = 0;
  const problemsOverTime = perDay.map((row) => {
    running += row.count;
    return { dayKey: row._id, count: row.count, cumulative: running };
  });

  const seriesByPlatform = new Map();
  for (const contest of rating) {
    const key = String(contest.platformId);
    if (!seriesByPlatform.has(key)) {
      seriesByPlatform.set(key, {
        platform: contest.platformName,
        platformId: contest.platformId,
        points: [],
      });
    }
    seriesByPlatform.get(key).points.push({
      dayKey: contest.dayKey,
      contest: contest.name,
      rating: contest.ratingAfter,
      delta: contest.ratingDelta,
    });
  }

  const platformActivity = new Map();
  for (const row of problemsPerPlatform) {
    platformActivity.set(String(row._id), {
      platformId: row._id,
      platform: row.name,
      problems: row.problems,
      contests: 0,
    });
  }
  for (const row of contestsPerPlatform) {
    const key = String(row._id);
    const entry = platformActivity.get(key) || {
      platformId: row._id,
      platform: row.name,
      problems: 0,
      contests: 0,
    };
    entry.contests = row.contests;
    if (row.bestRank !== null && row.bestRank !== undefined) entry.bestRank = row.bestRank;
    platformActivity.set(key, entry);
  }

  return {
    from,
    to,
    totals,
    problemsOverTime,
    byDifficulty: byDifficulty.map((row) => ({
      difficulty: row._id || 'unrated',
      count: row.count,
      averageRank: row.avgRank ? Number(row.avgRank.toFixed(2)) : null,
    })),
    byTopic: byTopic.map((row) => ({ topic: row._id, count: row.count })),
    ratingSeries: Array.from(seriesByPlatform.values()),
    platformActivity: Array.from(platformActivity.values()).sort((a, b) => b.problems - a.problems),
  };
}

module.exports = { stats };
