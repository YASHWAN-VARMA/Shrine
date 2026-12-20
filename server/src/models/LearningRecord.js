'use strict';

const mongoose = require('mongoose');
const { evidenceSchema, visibilityFields, softDeleteField } = require('../schemas/common');

// A topic being learned, with its own append-only status history. Milestones are embedded
// because there are only ever a handful per topic, unlike contributions or problems.
const learningMilestoneSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    dayKey: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    dayStart: { type: Date, required: true },
    note: { type: String, default: null, maxlength: 1000 },
    evidenceUrl: { type: String, default: null, maxlength: 2000 },
  },
  { _id: true }
);

const learningStatusChangeSchema = new mongoose.Schema(
  {
    from: { type: String, default: null },
    to: { type: String, required: true },
    changedAt: { type: Date, default: Date.now },
    note: { type: String, default: null, maxlength: 500 },
  },
  { _id: false }
);

const learningRecordSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    topic: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 120 },
    status: {
      type: String,
      enum: ['queued', 'learning', 'paused', 'completed', 'dropped'],
      default: 'learning',
    },
    skillIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Skill' }],
    goal: { type: String, default: null, maxlength: 1000 },
    startedOn: { type: String, default: null, match: /^\d{4}-\d{2}-\d{2}$/ },
    targetOn: { type: String, default: null, match: /^\d{4}-\d{2}-\d{2}$/ },
    completedOn: { type: String, default: null, match: /^\d{4}-\d{2}-\d{2}$/ },
    resources: { type: [evidenceSchema], default: [] },
    notes: { type: String, default: null, maxlength: 20000 },
    milestones: { type: [learningMilestoneSchema], default: [] },
    statusHistory: { type: [learningStatusChangeSchema], default: [] },
    tags: { type: [String], default: [] },
    ...visibilityFields,
    ...softDeleteField,
  },
  { timestamps: true, toJSON: { virtuals: true, transform(doc, ret) { delete ret.__v; return ret; } } }
);

learningRecordSchema.index({ userId: 1, slug: 1 }, { unique: true });
learningRecordSchema.index({ userId: 1, status: 1, startedOn: -1 });
learningRecordSchema.index({ userId: 1, skillIds: 1 });
learningRecordSchema.index({ topic: 'text', notes: 'text', goal: 'text' });

module.exports = mongoose.model('LearningRecord', learningRecordSchema);
