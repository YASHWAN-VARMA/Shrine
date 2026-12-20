'use strict';

const mongoose = require('mongoose');

// A registry of external sites plus the vocabulary of what can be recorded on each.
// The `key` of an activity type is the contract: labels can be renamed, keys cannot,
// and retiring a field hides it from new entries without touching old ones.
const activityTypeSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true, lowercase: true, maxlength: 40 },
    label: { type: String, required: true, trim: true, maxlength: 80 },
    unit: { type: String, default: null, maxlength: 24 },
    valueType: {
      type: String,
      enum: ['number', 'text', 'boolean', 'date', 'url', 'enum'],
      default: 'number',
    },
    options: { type: [String], default: [] },
    required: { type: Boolean, default: false },
    multiple: { type: Boolean, default: false },
    retiredAt: { type: Date, default: null },
  },
  { _id: false }
);

const platformSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 80 },
    kind: {
      type: String,
      enum: ['competitive', 'developer', 'opensource', 'learning', 'custom'],
      default: 'custom',
    },
    // Which typed module owns this platform's data. `activity` means the generic
    // PlatformActivity collection, which is the only one this phase implements.
    module: {
      type: String,
      enum: ['activity', 'cp', 'github', 'opensource'],
      default: 'activity',
    },
    url: { type: String, default: null, maxlength: 2000 },
    handle: { type: String, default: null, maxlength: 80 },
    description: { type: String, default: null, maxlength: 1000 },
    activityTypes: { type: [activityTypeSchema], default: [] },
    sortOrder: { type: Number, default: 0 },
    archivedAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, toJSON: { virtuals: true, transform(doc, ret) { delete ret.__v; return ret; } } }
);

platformSchema.index({ userId: 1, slug: 1 }, { unique: true });
platformSchema.index({ userId: 1, module: 1 });
platformSchema.index({ userId: 1, archivedAt: 1 });

module.exports = mongoose.model('Platform', platformSchema);
