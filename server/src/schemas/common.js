'use strict';

const mongoose = require('mongoose');

// Reusable sub-schemas. Nothing here is a collection; these are the shapes other
// models embed, so a field like `visibility` means the same thing everywhere.
const { VISIBILITY, EVIDENCE_KINDS } = require('../config/constants');

const evidenceSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true, maxlength: 120 },
    url: { type: String, required: true, trim: true, maxlength: 2000 },
    kind: { type: String, enum: EVIDENCE_KINDS, default: 'link' },
  },
  { _id: false }
);

const visibilityFields = {
  visibility: { type: String, enum: VISIBILITY, default: 'private', index: true },
  shareSlug: { type: String, default: null, trim: true, lowercase: true },
};

const softDeleteField = {
  deletedAt: { type: Date, default: null },
};

module.exports = { evidenceSchema, visibilityFields, softDeleteField };
