'use strict';

const { Goal } = require('../models');

class GoalRepository {
  async list(userId, { status = null, scope = null } = {}) {
    const filter = { userId, deletedAt: null };
    if (status) filter.status = status;
    if (scope) filter.scope = scope;
    return Goal.find(filter).sort({ status: 1, dueOn: 1, createdAt: -1 });
  }

  async findById(userId, id) {
    return Goal.findOne({ _id: id, userId, deletedAt: null });
  }

  async findBySlug(userId, slug) {
    return Goal.findOne({ userId, slug, deletedAt: null });
  }

  async create(data) {
    return Goal.create(data);
  }

  async updateById(userId, id, changes) {
    return Goal.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: changes },
      { new: true, runValidators: true }
    );
  }

  // Progress is appended, never overwritten.
  async pushProgress(userId, id, entry) {
    return Goal.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $push: { progress: entry } },
      { new: true, runValidators: true }
    );
  }

  async softDelete(userId, id) {
    return Goal.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: { deletedAt: new Date() } },
      { new: true }
    );
  }
}

module.exports = new GoalRepository();
