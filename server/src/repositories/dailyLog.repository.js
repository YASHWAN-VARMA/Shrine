'use strict';

const { DailyLog } = require('../models');

class DailyLogRepository {
  async findByDay(userId, dayKey) {
    return DailyLog.findOne({ userId, dayKey, deletedAt: null });
  }

  async upsertByDay({ userId, dayKey, dayStart, fields }) {
    return DailyLog.findOneAndUpdate(
      { userId, dayKey, deletedAt: null },
      { $set: { ...fields, dayStart } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
  }

  async listInRange(userId, fromKey, toKey, { tags = [], limit = 50, cursor = null } = {}) {
    const filter = { userId, deletedAt: null, dayKey: { $gte: fromKey, $lte: toKey } };
    if (tags.length) filter.tags = { $in: tags };
    if (cursor) filter.dayKey = { ...filter.dayKey, $lt: cursor };

    const rows = await DailyLog.find(filter).sort({ dayKey: -1 }).limit(limit + 1);
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    return { rows: page, nextCursor: hasMore ? page[page.length - 1].dayKey : null };
  }

  // One query for the calendar view instead of one per day.
  async summariesInRange(userId, fromKey, toKey) {
    return DailyLog.find({
      userId,
      deletedAt: null,
      dayKey: { $gte: fromKey, $lte: toKey },
    })
      .select('dayKey title mood energy tags')
      .lean();
  }

  async softDelete(userId, dayKey) {
    return DailyLog.findOneAndUpdate(
      { userId, dayKey, deletedAt: null },
      { $set: { deletedAt: new Date() } },
      { new: true }
    );
  }
}

module.exports = new DailyLogRepository();
