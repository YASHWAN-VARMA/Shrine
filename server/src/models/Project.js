'use strict';

const mongoose = require('mongoose');
const { evidenceSchema, visibilityFields, softDeleteField } = require('../schemas/common');

// A project I built. Status changes append to `statusHistory` rather than overwriting the
// old state, so "paused for two months, then finished" stays visible.
const statusChangeSchema = new mongoose.Schema(
  {
    from: { type: String, default: null },
    to: { type: String, required: true },
    changedAt: { type: Date, default: Date.now },
    note: { type: String, default: null, maxlength: 500 },
  },
  { _id: false }
);

const projectSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 120 },
    summary: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, default: null, maxlength: 20000 },
    repoUrl: { type: String, default: null, maxlength: 2000 },
    liveUrl: { type: String, default: null, maxlength: 2000 },
    technologies: { type: [String], default: [] },
    startedOn: { type: String, default: null, match: /^\d{4}-\d{2}-\d{2}$/ },
    completedOn: { type: String, default: null, match: /^\d{4}-\d{2}-\d{2}$/ },
    status: {
      type: String,
      enum: ['ongoing', 'completed', 'paused', 'abandoned', 'archived'],
      default: 'ongoing',
    },
    statusHistory: { type: [statusChangeSchema], default: [] },
    features: { type: [String], default: [] },
    challenges: { type: [String], default: [] },
    lessons: { type: [String], default: [] },
    media: { type: [evidenceSchema], default: [] },
    role: { type: String, default: null, maxlength: 120 },
    teamSize: { type: Number, default: 1, min: 1, max: 500 },
    ...visibilityFields,
    ...softDeleteField,
  },
  { timestamps: true, toJSON: { virtuals: true, transform(doc, ret) { delete ret.__v; return ret; } } }
);

projectSchema.index({ userId: 1, slug: 1 }, { unique: true });
projectSchema.index({ userId: 1, status: 1, startedOn: -1 });
projectSchema.index({ userId: 1, technologies: 1 });
projectSchema.index({ userId: 1, visibility: 1 });
projectSchema.index({ name: 'text', summary: 'text', description: 'text' });

module.exports = mongoose.model('Project', projectSchema);
