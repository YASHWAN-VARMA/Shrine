'use strict';

// The only layer that talks to Mongoose. Every finder takes a userId first and puts it
// in the filter, so ownership cannot be forgotten by a caller.
class BaseRepository {
  constructor(model) {
    this.model = model;
  }

  async create(data) {
    return this.model.create(data);
  }

  async findByIdForUser(id, userId, { includeDeleted = false, lean = false } = {}) {
    const filter = { _id: id, userId };
    if (!includeDeleted) filter.deletedAt = null;
    const query = this.model.findOne(filter);
    return lean ? query.lean() : query;
  }

  async findOneForUser(filter, userId, { lean = false } = {}) {
    const query = this.model.findOne({ ...filter, userId, deletedAt: null });
    return lean ? query.lean() : query;
  }

  async countForUser(userId, filter = {}) {
    return this.model.countDocuments({ ...filter, userId, deletedAt: null });
  }

  async softDeleteForUser(id, userId) {
    return this.model.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: { deletedAt: new Date() } },
      { new: true }
    );
  }
}

module.exports = BaseRepository;
