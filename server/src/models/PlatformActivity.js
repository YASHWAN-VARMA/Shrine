'use strict';

const mongoose = require('mongoose');

// One dated activity record for a platform that has no typed module: a GitHub session,
// a custom site, anything the registry describes with fields. The values carry their own
// labels so a later change to the field definition cannot rewrite this record.
const activityValueSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    type: {
      type: String,
      enum: ['number', 'text', 'boolean', 'date', 'url', 'enum'],
      default: 'number',
    },
    value: { type: mongoose.Schema.Types.Mixed, default: null },
    unit: { type: String, default: null },
  },
  { _id: false }
);

const platformActivitySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    platformId: { type: mongoose.Schema.Types.ObjectId, ref: 'Platform', required: true, index: true },
    activityTypeKey: { type: String, required: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    dayKey: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    dayStart: { type: Date, required: true },
    values: { type: [activityValueSchema], default: [] },
    description: { type: String, default: null, maxlength: 5000 },
    link: { type: String, default: null, maxlength: 2000 },
    linkedRecord: {
      type: { type: String, enum: ['ContestRecord', 'CompetitiveProgrammingRecord', 'Contribution', 'Project', null], default: null },
      id: { type: mongoose.Schema.Types.ObjectId, default: null },
    },
    tags: { type: [String], default: [] },
    dedupeKey: { type: String, default: null },
    platformName: { type: String, required: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, toJSON: { virtuals: true, transform(doc, ret) { delete ret.__v; return ret; } } }
);

platformActivitySchema.index({ userId: 1, platformId: 1, dayStart: -1 });
platformActivitySchema.index({ userId: 1, activityTypeKey: 1, dayStart: -1 });
platformActivitySchema.index({ userId: 1, dayStart: -1 });
platformActivitySchema.index({ userId: 1, dedupeKey: 1 }, { unique: true, sparse: true });
platformActivitySchema.index({ userId: 1, tags: 1 });
platformActivitySchema.index({ title: 'text', description: 'text' });

module.exports = mongoose.model('PlatformActivity', platformActivitySchema);
