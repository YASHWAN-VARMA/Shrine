'use strict';

const mongoose = require('mongoose');
const { softDeleteField } = require('../schemas/common');

// A dated step inside a skill's development. Separate from Achievement because a
// milestone is internal progress, while an achievement is a publishable fact.
const skillMilestoneSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    skillId: { type: mongoose.Schema.Types.ObjectId, ref: 'Skill', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, default: null, maxlength: 2000 },
    dayKey: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    dayStart: { type: Date, required: true },
    evidenceUrl: { type: String, default: null, maxlength: 2000 },
    relatedProjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null },
    ...softDeleteField,
  },
  { timestamps: true, toJSON: { virtuals: true, transform(doc, ret) { delete ret.__v; return ret; } } }
);

skillMilestoneSchema.index({ userId: 1, skillId: 1, dayStart: -1 });
skillMilestoneSchema.index({ userId: 1, dayStart: -1 });

module.exports = mongoose.model('SkillMilestone', skillMilestoneSchema);
