'use strict';

const mongoose = require('mongoose');

// The reusable definition. Editing this must never touch history: entries keep their own
// copy of the name, category and target from the moment they were written.
const habitSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 80 },
    description: { type: String, default: null, maxlength: 1000 },
    category: {
      type: String,
      enum: ['routine', 'health', 'learning', 'practice', 'competition', 'custom'],
      default: 'routine',
    },
    frequency: {
      type: {
        type: String,
        enum: ['daily', 'weekly', 'monthly', 'custom', 'occasional'],
        default: 'daily',
      },
      timesPerWeek: { type: Number, default: null, min: 1, max: 7 },
      timesPerMonth: { type: Number, default: null, min: 1, max: 31 },
      daysOfWeek: { type: [Number], default: [] },
    },
    targetValue: { type: Number, default: null, min: 0 },
    unit: { type: String, default: null, maxlength: 24 },
    schedule: {
      daysOfWeek: { type: [Number], default: [] },
      timeOfDay: { type: String, default: null },
      effectiveFrom: { type: String, default: null },
    },
    allowMultiplePerDay: { type: Boolean, default: false },
    color: { type: String, default: null, maxlength: 9 },
    icon: { type: String, default: null, maxlength: 40 },
    sortOrder: { type: Number, default: 0 },
    archivedAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, toJSON: { virtuals: true, transform(doc, ret) { delete ret.__v; return ret; } } }
);

habitSchema.index({ userId: 1, slug: 1 }, { unique: true });
habitSchema.index({ userId: 1, archivedAt: 1, sortOrder: 1 });
habitSchema.index({ userId: 1, deletedAt: 1 });

module.exports = mongoose.model('Habit', habitSchema);
