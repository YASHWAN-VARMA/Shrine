'use strict';

const mongoose = require('mongoose');
const { evidenceSchema, visibilityFields, softDeleteField } = require('../schemas/common');

// A publishable fact. The dedupeKey is what stops the same achievement existing twice,
// whether it was typed by hand or generated from a milestone.
const achievementSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 200 },
    description: { type: String, default: null, maxlength: 5000 },
    dayKey: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    dayStart: { type: Date, required: true },
    category: {
      type: String,
      enum: ['competitive', 'opensource', 'project', 'learning', 'skill', 'award', 'other'],
      default: 'other',
    },
    platformId: { type: mongoose.Schema.Types.ObjectId, ref: 'Platform', default: null },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null },
    contributionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contribution', default: null },
    evidence: { type: [evidenceSchema], default: [] },
    // Where it came from: typed by hand, or accepted from a suggestion computed off real
    // records. The rule key is what makes a generated achievement impossible to duplicate.
    source: {
      kind: { type: String, enum: ['manual', 'milestone'], default: 'manual' },
      ruleKey: { type: String, default: null },
      ruleVersion: { type: Number, default: null },
      recordType: { type: String, default: null },
      recordId: { type: mongoose.Schema.Types.ObjectId, default: null },
    },
    dedupeKey: { type: String, required: true },
    featured: { type: Boolean, default: false },
    notes: { type: String, default: null, maxlength: 5000 },
    ...visibilityFields,
    ...softDeleteField,
  },
  { timestamps: true, toJSON: { virtuals: true, transform(doc, ret) { delete ret.__v; return ret; } } }
);

achievementSchema.index({ userId: 1, dedupeKey: 1 }, { unique: true });
achievementSchema.index({ userId: 1, slug: 1 }, { unique: true });
achievementSchema.index({ userId: 1, dayStart: -1 });
achievementSchema.index({ userId: 1, category: 1 });
achievementSchema.index({ userId: 1, visibility: 1, featured: -1 });
achievementSchema.index({ title: 'text', description: 'text' });

module.exports = mongoose.model('Achievement', achievementSchema);
