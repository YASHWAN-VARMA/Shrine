'use strict';

const mongoose = require('mongoose');
const { softDeleteField } = require('../schemas/common');

// A participating organisation inside one programme. Application status, mentors and the
// result live here because they are per organisation per programme: the same org under
// two programmes is two records, which is what makes "applied, then rejected" honest.
const mentorContactSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    handle: { type: String, default: null, maxlength: 120 },
    channel: { type: String, default: null, maxlength: 60 },
    note: { type: String, default: null, maxlength: 1000 },
    contactedOn: { type: String, default: null, match: /^\d{4}-\d{2}-\d{2}$/ },
  },
  { _id: false }
);

const organisationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    programmeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'OpenSourceProgramme',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 120 },
    githubOrgUrl: { type: String, default: null, maxlength: 2000 },
    repositoryUrls: { type: [String], default: [] },
    technologies: { type: [String], default: [] },
    status: {
      type: String,
      enum: ['exploring', 'engaged', 'applied', 'shortlisted', 'selected', 'rejected', 'not-applying'],
      default: 'exploring',
    },
    appliedOn: { type: String, default: null, match: /^\d{4}-\d{2}-\d{2}$/ },
    resultOn: { type: String, default: null, match: /^\d{4}-\d{2}-\d{2}$/ },
    mentorContacts: { type: [mentorContactSchema], default: [] },
    docsExplored: { type: [String], default: [] },
    notes: { type: String, default: null, maxlength: 10000 },
    ...softDeleteField,
  },
  { timestamps: true, toJSON: { virtuals: true, transform(doc, ret) { delete ret.__v; return ret; } } }
);

organisationSchema.index({ userId: 1, programmeId: 1, slug: 1 }, { unique: true });
organisationSchema.index({ userId: 1, status: 1 });
organisationSchema.index({ userId: 1, technologies: 1 });

module.exports = mongoose.model('Organisation', organisationSchema);
