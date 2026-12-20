'use strict';

const mongoose = require('mongoose');
const { visibilityFields, softDeleteField } = require('../schemas/common');

// One contest. The rating series for a platform is this collection sorted by day, so no
// separate rating table exists to drift out of step.
const contestRecordSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    platformId: { type: mongoose.Schema.Types.ObjectId, ref: 'Platform', required: true, index: true },
    contestKey: { type: String, required: true, trim: true, maxlength: 160 },
    name: { type: String, required: true, trim: true, maxlength: 200 },
    contestUrl: { type: String, default: null, maxlength: 2000 },
    dayKey: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    dayStart: { type: Date, required: true },
    participated: { type: Boolean, default: true },
    rank: { type: Number, default: null, min: 0 },
    totalParticipants: { type: Number, default: null, min: 0 },
    problemsSolved: { type: Number, default: null, min: 0 },
    ratingBefore: { type: Number, default: null },
    ratingAfter: { type: Number, default: null },
    // Computed on write from before and after, never accepted from the client.
    ratingDelta: { type: Number, default: null },
    performance: { type: mongoose.Schema.Types.Mixed, default: {} },
    division: { type: String, default: null, maxlength: 60 },
    notes: { type: String, default: null, maxlength: 5000 },
    platformName: { type: String, required: true },
    ...visibilityFields,
    ...softDeleteField,
  },
  { timestamps: true, toJSON: { virtuals: true, transform(doc, ret) { delete ret.__v; return ret; } } }
);

contestRecordSchema.index({ userId: 1, platformId: 1, contestKey: 1 }, { unique: true });
contestRecordSchema.index({ userId: 1, dayStart: -1 });
contestRecordSchema.index({ userId: 1, platformId: 1, dayStart: 1 });
contestRecordSchema.index({ userId: 1, visibility: 1 });
contestRecordSchema.index({ name: 'text', notes: 'text' });

module.exports = mongoose.model('ContestRecord', contestRecordSchema);
