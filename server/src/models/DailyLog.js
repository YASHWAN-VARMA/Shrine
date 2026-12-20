'use strict';

const mongoose = require('mongoose');

// One journal entry per day. Unique on the day so an editor save is idempotent, and
// partial so a deleted day can be written again.
const dailyLogSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    dayKey: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    dayStart: { type: Date, required: true },
    title: { type: String, default: null, maxlength: 120 },
    description: { type: String, default: null, maxlength: 20000 },
    highlights: { type: [String], default: [] },
    challenges: { type: [String], default: [] },
    notes: { type: String, default: null, maxlength: 20000 },
    mood: { type: Number, default: null, min: 1, max: 5 },
    energy: { type: Number, default: null, min: 1, max: 5 },
    tags: { type: [String], default: [] },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, toJSON: { virtuals: true, transform(doc, ret) { delete ret.__v; return ret; } } }
);

dailyLogSchema.index(
  { userId: 1, dayKey: 1 },
  { unique: true, partialFilterExpression: { deletedAt: null } }
);
dailyLogSchema.index({ userId: 1, dayStart: -1 });
dailyLogSchema.index({ userId: 1, tags: 1 });
dailyLogSchema.index({ title: 'text', description: 'text', highlights: 'text', notes: 'text' });

module.exports = mongoose.model('DailyLog', dailyLogSchema);
