'use strict';

const slugify = require('../utils/slug');
const BaseRepository = require('./base.repository');
const { Platform } = require('../models');

class PlatformRepository extends BaseRepository {
  constructor() {
    super(Platform);
  }

  async listForUser(userId, { includeArchived = false } = {}) {
    const filter = { userId, deletedAt: null };
    if (!includeArchived) filter.archivedAt = null;
    return this.model.find(filter).sort({ sortOrder: 1, name: 1 });
  }

  async findById(userId, id) {
    return this.model.findOne({ _id: id, userId, deletedAt: null });
  }

  async findBySlug(userId, slug) {
    return this.model.findOne({ userId, slug, deletedAt: null });
  }

  async uniqueSlug(userId, name) {
    const base = slugify(name) || 'platform';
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
}

module.exports = new PlatformRepository();
