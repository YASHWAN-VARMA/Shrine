'use strict';

const mongoose = require('mongoose');
const { visibilityFields, softDeleteField } = require('../schemas/common');

// One open-source act: an issue explored, a PR opened, a PR merged, a mentor reply. The
// organisation and programme names are copied at write time, so renaming an organisation
// later never rewrites the history of what was contributed to.
const contributionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    organisationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organisation', required: true, index: true },
    kind: {
      type: String,
      enum: [
        'issue-explored',
        'issue-worked',
        'pr-opened',
        'pr-merged',
        'pr-closed',
        'review',
        'mentor-interaction',
        'doc-improvement',
        'other',
      ],
      required: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    url: { type: String, default: null, maxlength: 2000 },
    repositoryUrl: { type: String, default: null, maxlength: 2000 },
    organisationName: { type: String, required: true },
    programmeName: { type: String, required: true },
    dayKey: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    dayStart: { type: Date, required: true },
    mergedOn: { type: String, default: null, match: /^\d{4}-\d{2}-\d{2}$/ },
    linesAdded: { type: Number, default: null, min: 0 },
    linesRemoved: { type: Number, default: null, min: 0 },
    technologies: { type: [String], default: [] },
    notes: { type: String, default: null, maxlength: 5000 },
    mentorName: { type: String, default: null, maxlength: 120 },
    dedupeKey: { type: String },
    ...visibilityFields,
    ...softDeleteField,
  },
  { timestamps: true, toJSON: { virtuals: true, transform(doc, ret) { delete ret.__v; return ret; } } }
);

contributionSchema.index({ userId: 1, organisationId: 1, dayStart: -1 });
contributionSchema.index({ userId: 1, kind: 1, dayStart: -1 });
contributionSchema.index({ userId: 1, dayStart: -1 });
// A compound sparse index still indexes documents where only userId exists, so the
// uniqueness has to be partial on the key actually being a string.
contributionSchema.index(
  { userId: 1, dedupeKey: 1 },
  { unique: true, partialFilterExpression: { dedupeKey: { $type: 'string' } } }
);
contributionSchema.index({ userId: 1, visibility: 1 });
contributionSchema.index({ title: 'text', notes: 'text' });

module.exports = mongoose.model('Contribution', contributionSchema);
