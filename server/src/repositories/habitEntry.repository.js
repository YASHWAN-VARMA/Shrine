'use strict';

const { HabitEntry } = require('../models');

class HabitEntryRepository {
  // Upsert on (userId, habitId, dayKey) for single-entry habits, so a double submit or a
  // retried request writes one row. Multi-entry habits always insert.
  async upsertForDay({ userId, habitId, dayKey, dayStart, allowMultiple, fields }) {
    if (allowMultiple) {
      return HabitEntry.create({ userId, habitId, dayKey, dayStart, ...fields });
    }
    return HabitEntry.findOneAndUpdate(
      { userId, habitId, dayKey, deletedAt: null },
      { $set: { ...fields, dayStart } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
  }

  async findForDay(userId, habitId, dayKey) {
    return HabitEntry.findOne({ userId, habitId, dayKey, deletedAt: null });
  }

  async findById(userId, id) {
    return HabitEntry.findOne({ _id: id, userId, deletedAt: null });
  }

  async listInRange(userId, fromKey, toKey, { habitIds = null } = {}) {
    const filter = { userId, deletedAt: null, dayKey: { $gte: fromKey, $lte: toKey } };
    if (habitIds && habitIds.length) filter.habitId = { $in: habitIds };
    return HabitEntry.find(filter).sort({ dayKey: 1 });
  }

  async countForHabit(userId, habitId) {
    return HabitEntry.countDocuments({ userId, habitId, deletedAt: null });
  }

  async deleteForDay(userId, habitId, dayKey) {
    return HabitEntry.findOneAndUpdate(
      { userId, habitId, dayKey, deletedAt: null },
      { $set: { deletedAt: new Date() } },
      { new: true }
    );
  }

  async deleteById(userId, id) {
    return HabitEntry.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: { deletedAt: new Date() } },
      { new: true }
    );
  }
}

module.exports = new HabitEntryRepository();
