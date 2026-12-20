'use strict';

const { Achievement } = require('../models');

class AchievementRepository {
  async list(userId, { category = null, visibility = null, fromKey = null, toKey = null, limit = 50, cursor = null } = {}) {
    const filter = { userId, deletedAt: null };
    if (category) filter.category = category;
    if (visibility) filter.visibility = visibility;
    if (fromKey || toKey) {
      filter.dayKey = {};
      if (fromKey) filter.dayKey.$gte = fromKey;
      if (toKey) filter.dayKey.$lte = toKey;
    }
    if (cursor) filter.dayKey = { ...(filter.dayKey || {}), $lt: cursor };

    const rows = await Achievement.find(filter)
      .sort({ dayKey: -1, createdAt: -1 })
      .limit(limit + 1);
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    return { rows: page, nextCursor: hasMore ? page[page.length - 1].dayKey : null };
  }

  async findById(userId, id) {
    return Achievement.findOne({ _id: id, userId, deletedAt: null });
  }

  async findByDedupeKey(userId, dedupeKey) {
    return Achievement.findOne({ userId, dedupeKey, deletedAt: null });
  }

  async findBySlug(userId, slug) {
    return Achievement.findOne({ userId, slug, deletedAt: null });
  }

  async create(data) {
    return Achievement.create(data);
  }

  async updateById(userId, id, changes) {
    return Achievement.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: changes },
      { new: true, runValidators: true }
    );
  }

  async softDelete(userId, id) {
    return Achievement.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: { deletedAt: new Date() } },
      { new: true }
    );
  }

  async listDedupeKeys(userId) {
    const rows = await Achievement.find({ userId, deletedAt: null }).select('dedupeKey').lean();
    return new Set(rows.map((row) => row.dedupeKey));
  }

  async countForProject(userId, projectId) {
    return Achievement.countDocuments({ userId, projectId, deletedAt: null });
  }

  // The heatmap needs the days achievements landed on, not the achievements themselves.
  async dayKeysInRange(userId, fromKey, toKey) {
    return Achievement.find({ userId, deletedAt: null, dayKey: { $gte: fromKey, $lte: toKey } })
      .select('dayKey')
      .lean();
  }

  async countInRange(userId, fromKey, toKey) {
    return Achievement.countDocuments({
      userId,
      deletedAt: null,
      dayKey: { $gte: fromKey, $lte: toKey },
    });
  }
}

module.exports = new AchievementRepository();
