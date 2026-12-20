'use strict';

const slugify = require('../utils/slug');

const BaseRepository = require('./base.repository');
const { Habit } = require('../models');

class HabitRepository extends BaseRepository {
  constructor() {
    super(Habit);
  }

  async listForUser(userId, { includeArchived = false } = {}) {
    const filter = { userId, deletedAt: null };
    if (!includeArchived) filter.archivedAt = null;
    return this.model.find(filter).sort({ sortOrder: 1, createdAt: 1 });
  }

  async findById(userId, id) {
    return this.model.findOne({ _id: id, userId, deletedAt: null });
  }

  async findBySlug(userId, slug) {
    return this.model.findOne({ userId, slug, deletedAt: null });
  }

  // A rename keeps the slug, because the slug is the stable identity. A collision on the
  // slug gets a numeric suffix rather than overwriting someone else's habit.
  async uniqueSlug(userId, name) {
    const base = slugify(name) || 'habit';
    let candidate = base;
    let suffix = 2;
    while (await this.findBySlug(userId, candidate)) {
      candidate = base + '-' + suffix;
      suffix += 1;
    }
    return candidate;
  }

  async updateById(userId, id, changes) {
    return this.model.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: changes },
      { new: true, runValidators: true }
    );
  }

  async setArchived(userId, id, archived) {
    return this.model.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: { archivedAt: archived ? new Date() : null } },
      { new: true }
    );
  }

  async countAll(userId) {
    return this.model.countDocuments({ userId, deletedAt: null });
  }
}

module.exports = new HabitRepository();
