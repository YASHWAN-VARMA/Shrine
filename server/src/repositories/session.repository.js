'use strict';

const { Session } = require('../models');

class SessionRepository {
  async create(data) {
    return Session.create(data);
  }

  async findByTokenHash(tokenHash) {
    return Session.findOne({ tokenHash });
  }

  async touch(id) {
    return Session.findByIdAndUpdate(id, { $set: { lastUsedAt: new Date() } });
  }

  async revokeById(id, { replacedByTokenHash = null } = {}) {
    return Session.findByIdAndUpdate(
      id,
      { $set: { revokedAt: new Date(), replacedByTokenHash } },
      { new: true }
    );
  }

  async revokeFamily(familyId) {
    return Session.updateMany(
      { familyId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
  }

  async revokeAllForUser(userId) {
    return Session.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
  }

  async listActiveForUser(userId) {
    return Session.find({ userId, revokedAt: null, expiresAt: { $gt: new Date() } })
      .sort({ lastUsedAt: -1 })
      .lean();
  }

  async findActiveForUser(userId, id) {
    return Session.findOne({ _id: id, userId, revokedAt: null, expiresAt: { $gt: new Date() } });
  }
}

module.exports = new SessionRepository();
