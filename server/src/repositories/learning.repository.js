'use strict';

const { LearningRecord } = require('../models');

class LearningRepository {
  async list(userId, { status = null, skillId = null } = {}) {
    const filter = { userId, deletedAt: null };
    if (status) filter.status = status;
    if (skillId) filter.skillIds = skillId;
    return LearningRecord.find(filter).sort({ status: 1, startedOn: -1 });
  }

  async findById(userId, id) {
    return LearningRecord.findOne({ _id: id, userId, deletedAt: null });
  }

  async findBySlug(userId, slug) {
    return LearningRecord.findOne({ userId, slug, deletedAt: null });
  }

  async uniqueSlug(userId, topic) {
    const slugify = require('../utils/slug');
    const base = slugify(topic) || 'topic';
    let candidate = base;
    let suffix = 2;
    while (await this.findBySlug(userId, candidate)) {
      candidate = base + '-' + suffix;
      suffix += 1;
    }
    return candidate;
  }

  async create(data) {
    return LearningRecord.create(data);
  }

  async updateById(userId, id, changes) {
    return LearningRecord.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: changes },
      { new: true, runValidators: true }
    );
  }

  // A status change is a new event in the history, not an overwrite.
  async appendStatus(userId, id, change) {
    return LearningRecord.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: { status: change.to }, $push: { statusHistory: change } },
      { new: true, runValidators: true }
    );
  }

  async pushMilestone(userId, id, milestone) {
    return LearningRecord.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $push: { milestones: milestone } },
      { new: true, runValidators: true }
    );
  }

  async updateMilestone(userId, id, milestoneId, changes) {
    const record = await this.findById(userId, id);
    if (!record) return null;
    const milestone = record.milestones.id(milestoneId);
    if (!milestone) return null;
    for (const [key, value] of Object.entries(changes)) {
      if (value !== undefined) milestone[key] = value;
    }
    await record.save();
    return record;
  }

  async removeMilestone(userId, id, milestoneId) {
    const record = await this.findById(userId, id);
    if (!record) return null;
    const milestone = record.milestones.id(milestoneId);
    if (!milestone) return null;
    milestone.deleteOne();
    await record.save();
    return record;
  }

  async softDelete(userId, id) {
    return LearningRecord.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: { deletedAt: new Date() } },
      { new: true }
    );
  }
}

module.exports = new LearningRepository();
