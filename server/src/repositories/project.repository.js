'use strict';

const slugify = require('../utils/slug');
const { Project } = require('../models');

class ProjectRepository {
  async list(userId, { status = null, technology = null, visibility = null } = {}) {
    const filter = { userId, deletedAt: null };
    if (status) filter.status = status;
    if (technology) filter.technologies = technology;
    if (visibility) filter.visibility = visibility;
    return Project.find(filter).sort({ startedOn: -1, createdAt: -1 });
  }

  async findById(userId, id) {
    return Project.findOne({ _id: id, userId, deletedAt: null });
  }

  async findBySlug(userId, slug) {
    return Project.findOne({ userId, slug, deletedAt: null });
  }

  async uniqueSlug(userId, name) {
    const base = slugify(name) || 'project';
    let candidate = base;
    let suffix = 2;
    while (await this.findBySlug(userId, candidate)) {
      candidate = base + '-' + suffix;
      suffix += 1;
    }
    return candidate;
  }

  async create(data) {
    return Project.create(data);
  }

  async updateById(userId, id, changes) {
    return Project.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: changes },
      { new: true, runValidators: true }
    );
  }

  // Status and its history move together so they cannot disagree.
  async appendStatus(userId, id, change) {
    return Project.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: { status: change.to }, $push: { statusHistory: change } },
      { new: true, runValidators: true }
    );
  }

  async softDelete(userId, id) {
    return Project.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: { deletedAt: new Date() } },
      { new: true }
    );
  }

  async listCompleted(userId) {
    return Project.find({ userId, deletedAt: null, status: 'completed' }).select(
      'name slug completedOn technologies'
    );
  }
}

module.exports = new ProjectRepository();
