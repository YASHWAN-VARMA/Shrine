'use strict';

const mongoose = require('mongoose');

// The fact "habit X was done (or missed) on day D". The snapshot fields are the whole
// point: rename the habit tomorrow and this row still says what it said today.
const habitEntrySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    habitId: { type: mongoose.Schema.Types.ObjectId, ref: 'Habit', required: true, index: true },
    dayKey: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    dayStart: { type: Date, required: true },
    status: {
      type: String,
      enum: ['completed', 'missed', 'skipped'],
      default: 'completed',
    },
    value: { type: Number, default: null, min: 0 },
    note: { type: String, default: null, maxlength: 1000 },
    source: { type: String, enum: ['manual', 'auto'], default: 'manual' },

    // Snapshots of the definition at write time. Never joined, never recomputed.
    habitName: { type: String, required: true },
    habitCategory: { type: String, required: true },
    targetValue: { type: Number, default: null },
    unit: { type: String, default: null },
    frequencySnapshot: {
      type: { type: String, default: 'daily' },
      timesPerWeek: { type: Number, default: null },
      timesPerMonth: { type: Number, default: null },
      daysOfWeek: { type: [Number], default: [] },
    },
    allowMultiple: { type: Boolean, default: false },

    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, toJSON: { virtuals: true, transform(doc, ret) { delete ret.__v; return ret; } } }
);

// One entry per habit per day. Partial on live rows and on habits that take one entry a
// day, so a soft-deleted entry does not block the day and a multi-entry habit still works.
habitEntrySchema.index(
  { userId: 1, habitId: 1, dayKey: 1 },
  { unique: true, partialFilterExpression: { deletedAt: null, allowMultiple: false } }
);
habitEntrySchema.index({ userId: 1, dayKey: 1 });
habitEntrySchema.index({ userId: 1, dayStart: -1 });
habitEntrySchema.index({ userId: 1, habitId: 1, dayStart: -1 });

module.exports = mongoose.model('HabitEntry', habitEntrySchema);
