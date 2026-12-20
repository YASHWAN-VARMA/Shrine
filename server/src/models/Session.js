'use strict';

const mongoose = require('mongoose');

// One row per refresh-token family. Rotation writes a new row and marks the old one
// replaced; a replay of a rotated token revokes the whole family.
const sessionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    familyId: { type: String, required: true, index: true },
    userAgent: { type: String, default: null, maxlength: 255 },
    ipHash: { type: String, default: null },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    replacedByTokenHash: { type: String, default: null },
    lastUsedAt: { type: Date, default: Date.now },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform(doc, ret) {
        delete ret.tokenHash;
        delete ret.replacedByTokenHash;
        delete ret.ipHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

sessionSchema.index({ userId: 1, revokedAt: 1 });
// Mongo deletes expired rows on its own; the service still checks expiresAt, because
// the TTL monitor runs about once a minute.
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('Session', sessionSchema);
