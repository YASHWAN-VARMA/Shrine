'use strict';

const mongoose = require('mongoose');
const { softDeleteField } = require('../schemas/common');

// One solved problem. This collection is the only place "problems solved" is counted,
// which is what stops the same problem being logged twice across platform fields, the CP
// tracker and the dashboard.
const competitiveProgrammingRecordSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    platformId: { type: mongoose.Schema.Types.ObjectId, ref: 'Platform', required: true, index: true },
    // Normalised identity: platform slug plus a slug of the problem. Unique per account.
    problemKey: { type: String, required: true, trim: true, maxlength: 160 },
    problemName: { type: String, required: true, trim: true, maxlength: 200 },
    problemUrl: { type: String, default: null, maxlength: 2000 },
    difficulty: { type: String, default: null, maxlength: 40 },
    // Normalised 1 to 10 so difficulty can be charted across platforms.
    difficultyRank: { type: Number, default: null, min: 1, max: 10 },
    topics: { type: [String], default: [] },
    solvedOn: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    dayStart: { type: Date, required: true },
    solvedAt: { type: Date, default: null },
    attempts: { type: Number, default: null, min: 0 },
    timeMinutes: { type: Number, default: null, min: 0 },
    language: { type: String, default: null, maxlength: 40 },
    solutionUrl: { type: String, default: null, maxlength: 2000 },
    notes: { type: String, default: null, maxlength: 5000 },
    isRevisit: { type: Boolean, default: false },
    platformName: { type: String, required: true },
    ...softDeleteField,
  },
  { timestamps: true, toJSON: { virtuals: true, transform(doc, ret) { delete ret.__v; return ret; } } }
);

competitiveProgrammingRecordSchema.index({ userId: 1, platformId: 1, problemKey: 1 }, { unique: true });
competitiveProgrammingRecordSchema.index({ userId: 1, dayStart: -1 });
competitiveProgrammingRecordSchema.index({ userId: 1, solvedOn: 1 });
competitiveProgrammingRecordSchema.index({ userId: 1, difficultyRank: 1 });
competitiveProgrammingRecordSchema.index({ userId: 1, topics: 1 });
competitiveProgrammingRecordSchema.index(
  { problemName: 'text', notes: 'text' },
  { language_override: 'textLanguage' }
);

module.exports = mongoose.model('CompetitiveProgrammingRecord', competitiveProgrammingRecordSchema);
