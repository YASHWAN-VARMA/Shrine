'use strict';

const mongoose = require('mongoose');
const { evidenceSchema } = require('../schemas/common');

// The single account this instance holds. `passwordHash` is never selected by default,
// so it cannot travel to a response by accident.
const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
      maxlength: 254,
    },
    passwordHash: { type: String, required: true, select: false },
    displayName: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    timezone: { type: String, default: 'Asia/Kolkata', trim: true },
    weekStartsOn: { type: Number, default: 1, min: 0, max: 6 },
    handle: { type: String, default: null, trim: true, lowercase: true, maxlength: 40 },
    publicHeadline: { type: String, default: null, trim: true, maxlength: 160 },
    publicBio: { type: String, default: null, maxlength: 4000 },
    publicLinks: { type: [evidenceSchema], default: [] },
    preferences: {
      theme: { type: String, default: 'dark' },
      defaultRange: { type: String, default: 'today' },
      habitReminderTime: { type: String, default: null },
    },
    lastLoginAt: { type: Date, default: null },
    failedLoginCount: { type: Number, default: 0, min: 0 },
    lockedUntil: { type: Date, default: null },
    passwordChangedAt: { type: Date, default: Date.now },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform(doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.index({ handle: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('User', userSchema);
