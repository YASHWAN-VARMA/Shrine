'use strict';

const mongoose = require('mongoose');
const { softDeleteField } = require('../schemas/common');

// A programme: GSoC, LFX, OSPP, Summer of Bitcoin, ESoC, or anything added later.
const openSourceProgrammeSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 120 },
    url: { type: String, default: null, maxlength: 2000 },
    cycle: { type: String, default: null, maxlength: 40 },
    status: {
      type: String,
      enum: ['exploring', 'preparing', 'applied', 'selected', 'rejected', 'withdrawn'],
      default: 'exploring',
    },
    applicationOpensOn: { type: String, default: null, match: /^\d{4}-\d{2}-\d{2}$/ },
    applicationClosesOn: { type: String, default: null, match: /^\d{4}-\d{2}-\d{2}$/ },
    notes: { type: String, default: null, maxlength: 10000 },
    ...softDeleteField,
  },
  { timestamps: true, toJSON: { virtuals: true, transform(doc, ret) { delete ret.__v; return ret; } } }
);

openSourceProgrammeSchema.index({ userId: 1, slug: 1 }, { unique: true });
openSourceProgrammeSchema.index({ userId: 1, status: 1 });
openSourceProgrammeSchema.index({ userId: 1, cycle: 1 });

module.exports = mongoose.model('OpenSourceProgramme', openSourceProgrammeSchema);
