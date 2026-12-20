'use strict';

const mongoose = require('mongoose');
const { evidenceSchema, visibilityFields, softDeleteField } = require('../schemas/common');

// A skill's status is the current value; `statusHistory` is the append-only record of how
// it got there. Nothing here is ever overwritten, which is what makes the progression
// timeline honest.
const statusChangeSchema = new mongoose.Schema(
  {
    from: { type: String, default: null },
    to: { type: String, required: true },
    changedAt: { type: Date, default: Date.now },
    note: { type: String, default: null, maxlength: 500 },
    evidenceUrl: { type: String, default: null, maxlength: 2000 },
  },
  { _id: false }
);

const skillSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 80 },
    category: {
      type: String,
      enum: ['language', 'frontend', 'backend', 'database', 'ai-ml', 'cs-fundamentals', 'tooling', 'other'],
      default: 'language',
    },
    status: {
      type: String,
      enum: ['interested', 'learning', 'practicing', 'familiar', 'proficient', 'advanced'],
      default: 'interested',
    },
    // A self-rating, never derived from time spent. Zero means "not rated yet".
    proficiency: { type: Number, default: 0, min: 0, max: 5 },
    startedOn: { type: String, default: null, match: /^\d{4}-\d{2}-\d{2}$/ },
    lastPracticedOn: { type: String, default: null, match: /^\d{4}-\d{2}-\d{2}$/ },
    resources: { type: [evidenceSchema], default: [] },
    notes: { type: String, default: null, maxlength: 10000 },
    relatedProjectIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Project' }],
    relatedContributionIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Contribution' }],
    relatedLearningIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'LearningRecord' }],
    evidence: { type: [evidenceSchema], default: [] },
    statusHistory: { type: [statusChangeSchema], default: [] },
    ...visibilityFields,
    ...softDeleteField,
  },
  { timestamps: true, toJSON: { virtuals: true, transform(doc, ret) { delete ret.__v; return ret; } } }
);

skillSchema.index({ userId: 1, slug: 1 }, { unique: true });
skillSchema.index({ userId: 1, category: 1, status: 1 });
skillSchema.index({ userId: 1, visibility: 1 });
skillSchema.index({ name: 'text', notes: 'text' });

module.exports = mongoose.model('Skill', skillSchema);
