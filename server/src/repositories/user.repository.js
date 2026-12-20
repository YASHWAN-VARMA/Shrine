'use strict';

const BaseRepository = require('./base.repository');
const { User } = require('../models');

class UserRepository extends BaseRepository {
  constructor() {
    super(User);
  }

  // Explicitly opts in to the password hash. Only auth.service calls this.
  async findByEmailWithPassword(email) {
    return this.model.findOne({ email: email.toLowerCase().trim() }).select('+passwordHash');
  }

  async findByIdWithPassword(id) {
    return this.model.findById(id).select('+passwordHash');
  }

  async findById(id) {
    return this.model.findById(id);
  }

  async findByHandle(handle) {
    return this.model.findOne({ handle: handle.toLowerCase().trim() });
  }

  async countAll() {
    return this.model.estimatedDocumentCount();
  }

  async createUser(data) {
    return this.model.create(data);
  }

  async recordFailedLogin(id, { lockUntil = null } = {}) {
    const update = { $inc: { failedLoginCount: 1 } };
    if (lockUntil) update.$set = { lockedUntil: lockUntil };
    return this.model.findByIdAndUpdate(id, update, { new: true });
  }

  async recordSuccessfulLogin(id) {
    return this.model.findByIdAndUpdate(
      id,
      { $set: { lastLoginAt: new Date(), failedLoginCount: 0, lockedUntil: null } },
      { new: true }
    );
  }

  async updatePassword(id, passwordHash) {
    return this.model.findByIdAndUpdate(
      id,
      { $set: { passwordHash, passwordChangedAt: new Date() } },
      { new: true, runValidators: true }
    );
  }

  // Whitelist of fields a request may change. Nothing else is assignable, which is what
  // keeps `userId`, `email`, `passwordHash` and counters out of reach of a body payload.
  async updateProfile(id, changes) {
    const allowed = ['displayName', 'timezone', 'weekStartsOn', 'handle', 'publicHeadline', 'publicBio', 'publicLinks', 'preferences'];
    const update = {};
    for (const key of allowed) {
      if (changes[key] !== undefined) update[key] = changes[key];
    }
    if (Object.keys(update).length === 0) return this.model.findById(id);
    return this.model.findByIdAndUpdate(id, { $set: update }, { new: true, runValidators: true });
  }
}

module.exports = new UserRepository();
