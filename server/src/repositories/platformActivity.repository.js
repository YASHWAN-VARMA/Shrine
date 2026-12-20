'use strict';

const { PlatformActivity } = require('../models');

class PlatformActivityRepository {
  async create(data) {
    return PlatformActivity.create(data);
  }

  async findById(userId, id) {
    return PlatformActivity.findOne({ _id: id, userId, deletedAt: null });
  }

  async findByDedupeKey(userId, dedupeKey) {
    return PlatformActivity.findOne({ userId, dedupeKey, deletedAt: null });
  }

  async list(userId, { fromKey, toKey, platformId = null, activityTypeKey = null, limit = 50, cursor = null }) {
    const filter = { userId, deletedAt: null, dayKey: { $gte: fromKey, $lte: toKey } };
    if (platformId) filter.platformId = platformId;
    if (activityTypeKey) filter.activityTypeKey = activityTypeKey;
    if (cursor) filter.dayKey = { $lt: cursor };

    const rows = await PlatformActivity.find(filter)
      .sort({ dayKey: -1, createdAt: -1 })
      .limit(limit + 1);
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    return { rows: page, nextCursor: hasMore ? page[page.length - 1].dayKey : null };
  }

  async countForPlatform(userId, platformId) {
    return PlatformActivity.countDocuments({ userId, platformId, deletedAt: null });
  }

  // One aggregation for the platform cards, instead of one count query per platform.
  async countsByPlatform(userId, fromKey, toKey) {
    const rows = await PlatformActivity.aggregate([
      { $match: { userId, deletedAt: null, dayKey: { $gte: fromKey, $lte: toKey } } },
      { $group: { _id: '$platformId', count: { $sum: 1 }, lastDay: { $max: '$dayKey' } } },
    ]);
    return new Map(rows.map((row) => [String(row._id), row]));
  }

  async updateById(userId, id, changes) {
    return PlatformActivity.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: changes },
      { new: true, runValidators: true }
    );
  }

  async softDelete(userId, id) {
    return PlatformActivity.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: { deletedAt: new Date() } },
      { new: true }
    );
  }
}

module.exports = new PlatformActivityRepository();
