'use strict';

const { CompetitiveProgrammingRecord, ContestRecord } = require('../models');

class CpRepository {
  // ---- problems -------------------------------------------------------------

  async createProblem(data) {
    return CompetitiveProgrammingRecord.create(data);
  }

  async findProblem(userId, id) {
    return CompetitiveProgrammingRecord.findOne({ _id: id, userId, deletedAt: null });
  }

  async findProblemByKey(userId, platformId, problemKey) {
    return CompetitiveProgrammingRecord.findOne({ userId, platformId, problemKey, deletedAt: null });
  }

  async listProblems(userId, { platformId = null, difficulty = null, topic = null, fromKey, toKey, limit = 50, cursor = null }) {
    const filter = { userId, deletedAt: null, solvedOn: { $gte: fromKey, $lte: toKey } };
    if (platformId) filter.platformId = platformId;
    if (difficulty) filter.difficulty = difficulty;
    if (topic) filter.topics = topic;
    if (cursor) filter.solvedOn = { $lt: cursor };

    const rows = await CompetitiveProgrammingRecord.find(filter)
      .sort({ solvedOn: -1, createdAt: -1 })
      .limit(limit + 1);
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    return { rows: page, nextCursor: hasMore ? page[page.length - 1].solvedOn : null };
  }

  async updateProblem(userId, id, changes) {
    return CompetitiveProgrammingRecord.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: changes },
      { new: true, runValidators: true }
    );
  }

  async deleteProblem(userId, id) {
    return CompetitiveProgrammingRecord.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: { deletedAt: new Date() } },
      { new: true }
    );
  }

  // ---- contests -------------------------------------------------------------

  async createContest(data) {
    return ContestRecord.create(data);
  }

  async findContest(userId, id) {
    return ContestRecord.findOne({ _id: id, userId, deletedAt: null });
  }

  async findContestByKey(userId, platformId, contestKey) {
    return ContestRecord.findOne({ userId, platformId, contestKey, deletedAt: null });
  }

  async listContests(userId, { platformId = null, fromKey, toKey, limit = 50, cursor = null }) {
    const filter = { userId, deletedAt: null, dayKey: { $gte: fromKey, $lte: toKey } };
    if (platformId) filter.platformId = platformId;
    if (cursor) filter.dayKey = { $lt: cursor };

    const rows = await ContestRecord.find(filter)
      .sort({ dayKey: -1, createdAt: -1 })
      .limit(limit + 1);
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    return { rows: page, nextCursor: hasMore ? page[page.length - 1].dayKey : null };
  }

  async updateContest(userId, id, changes) {
    return ContestRecord.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: changes },
      { new: true, runValidators: true }
    );
  }

  async deleteContest(userId, id) {
    return ContestRecord.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: { deletedAt: new Date() } },
      { new: true }
    );
  }

  // ---- stats ----------------------------------------------------------------

  async problemsPerDay(userId, fromKey, toKey) {
    return CompetitiveProgrammingRecord.aggregate([
      { $match: { userId, deletedAt: null, solvedOn: { $gte: fromKey, $lte: toKey } } },
      { $group: { _id: '$solvedOn', count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]);
  }

  async problemsByDifficulty(userId, fromKey, toKey) {
    return CompetitiveProgrammingRecord.aggregate([
      { $match: { userId, deletedAt: null, solvedOn: { $gte: fromKey, $lte: toKey } } },
      { $group: { _id: '$difficulty', count: { $sum: 1 }, avgRank: { $avg: '$difficultyRank' } } },
      { $sort: { count: -1 } },
    ]);
  }

  async problemsByTopic(userId, fromKey, toKey) {
    return CompetitiveProgrammingRecord.aggregate([
      { $match: { userId, deletedAt: null, solvedOn: { $gte: fromKey, $lte: toKey } } },
      { $unwind: '$topics' },
      { $group: { _id: '$topics', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 30 },
    ]);
  }

  async problemsByPlatform(userId, fromKey, toKey) {
    return CompetitiveProgrammingRecord.aggregate([
      { $match: { userId, deletedAt: null, solvedOn: { $gte: fromKey, $lte: toKey } } },
      { $group: { _id: '$platformId', name: { $first: '$platformName' }, problems: { $sum: 1 } } },
    ]);
  }

  async contestsByPlatform(userId, fromKey, toKey) {
    return ContestRecord.aggregate([
      { $match: { userId, deletedAt: null, dayKey: { $gte: fromKey, $lte: toKey } } },
      {
        $group: {
          _id: '$platformId',
          name: { $first: '$platformName' },
          contests: { $sum: 1 },
          bestRank: { $min: '$rank' },
        },
      },
    ]);
  }

  // The rating series is the contest list itself, oldest first, per platform.
  async ratingSeries(userId, platformId = null) {
    const filter = { userId, deletedAt: null, ratingAfter: { $ne: null } };
    if (platformId) filter.platformId = platformId;
    return ContestRecord.find(filter).sort({ dayStart: 1 }).select('platformId platformName dayKey name ratingBefore ratingAfter ratingDelta');
  }

  async totals(userId, fromKey, toKey) {
    const [problems, contests, activeDays] = await Promise.all([
      CompetitiveProgrammingRecord.countDocuments({
        userId,
        deletedAt: null,
        solvedOn: { $gte: fromKey, $lte: toKey },
      }),
      ContestRecord.countDocuments({ userId, deletedAt: null, dayKey: { $gte: fromKey, $lte: toKey } }),
      CompetitiveProgrammingRecord.distinct('solvedOn', {
        userId,
        deletedAt: null,
        solvedOn: { $gte: fromKey, $lte: toKey },
      }),
    ]);
    return { problems, contests, activeDays: activeDays.length };
  }
}

module.exports = new CpRepository();
