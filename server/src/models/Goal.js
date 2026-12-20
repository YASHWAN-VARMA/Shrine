'use strict';

const mongoose = require('mongoose');
const { softDeleteField } = require('../schemas/common');

// A goal with an append-only progress log. The current value is the last entry, so a
// correction is a new entry rather than an erased one.
const progressEntrySchema = new mongoose.Schema(
  {
    dayKey: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    dayStart: { type: Date, required: true },
    value: { type: Number, required: true },
    note: { type: String, default: null, maxlength: 500 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const goalSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 200 },
    description: { type: String, default: null, maxlength: 5000 },
    scope: {
      type: String,
      enum: ['personal', 'skill', 'cp', 'opensource', 'project', 'learning'],
      default: 'personal',
    },
    targetValue: { type: Number, default: null, min: 0 },
    unit: { type: String, default: null, maxlength: 24 },
    startedOn: { type: String, default: null, match: /^\d{4}-\d{2}-\d{2}$/ },
    dueOn: { type: String, default: null, match: /^\d{4}-\d{2}-\d{2}$/ },
    status: {
      type: String,
      enum: ['active', 'paused', 'achieved', 'missed', 'abandoned'],
      default: 'active',
    },
    progress: { type: [progressEntrySchema], default: [] },
    linkedSkillIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Skill' }],
    linkedProjectIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Project' }],
    completedOn: { type: String, default: null, match: /^\d{4}-\d{2}-\d{2}$/ },
    ...softDeleteField,
  },
  { timestamps: true, toJSON: { virtuals: true, transform(doc, ret) { delete ret.__v; return ret; } } }
);

goalSchema.index({ userId: 1, slug: 1 }, { unique: true });
goalSchema.index({ userId: 1, status: 1, dueOn: 1 });
goalSchema.index({ userId: 1, scope: 1 });

module.exports = mongoose.model('Goal', goalSchema);
