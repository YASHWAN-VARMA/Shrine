'use strict';

const BaseRepository = require('./base.repository');
const { Skill, SkillMilestone } = require('../models');

class SkillRepository extends BaseRepository {
  constructor() {
    super(Skill);
  }

  async list(userId, { category = null, status = null, visibility = null } = {}) {
    const filter = { userId, deletedAt: null };
    if (category) filter.category = category;
    if (status) filter.status = status;
    if (visibility) filter.visibility = visibility;
    return this.model.find(filter).sort({ category: 1, name: 1 });
  }

  async findById(userId, id) {
    return this.model.findOne({ _id: id, userId, deletedAt: null });
  }

  async findBySlug(userId, slug) {
    return this.model.findOne({ userId, slug, deletedAt: null });
  }

  async uniqueSlug(userId, name) {
    const slugify = require('../utils/slug');
    const base = slugify(name) || 'skill';
    let candidate = base;
    let suffix = 2;
    while (await this.findBySlug(userId, candidate)) {
      candidate = base + '-' + suffix;
      suffix += 1;
    }
    return candidate;
  }

  async create(data) {
    return this.model.create(data);
  }

  async updateById(userId, id, changes) {
    return this.model.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: changes },
      { new: true, runValidators: true }
    );
  }

  // Status and its history move together, in one document write, so the two can never
  // disagree.
  async appendStatus(userId, id, change) {
    return this.model.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: { status: change.to }, $push: { statusHistory: change } },
      { new: true, runValidators: true }
    );
  }

  async createMilestone(data) {
    return SkillMilestone.create(data);
  }

  async listMilestones(userId, skillId) {
    return SkillMilestone.find({ userId, skillId, deletedAt: null }).sort({ dayStart: -1 });
  }

  async findMilestone(userId, skillId, milestoneId) {
    return SkillMilestone.findOne({ _id: milestoneId, userId, skillId, deletedAt: null });
  }

  async updateMilestone(userId, skillId, milestoneId, changes) {
    return SkillMilestone.findOneAndUpdate(
      { _id: milestoneId, userId, skillId, deletedAt: null },
      { $set: changes },
      { new: true, runValidators: true }
    );
  }

  async deleteMilestone(userId, skillId, milestoneId) {
    return SkillMilestone.findOneAndUpdate(
      { _id: milestoneId, userId, skillId, deletedAt: null },
      { $set: { deletedAt: new Date() } },
      { new: true }
    );
  }
}

module.exports = new SkillRepository();
