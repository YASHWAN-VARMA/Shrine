'use strict';

const mongoose = require('mongoose');

// Global Mongoose behaviour, in one place, applied by the server at boot and by the test
// suite before it connects. Keeping it shared is the point: tests that connect directly
// used to run without these settings, so a setting that broke every range query in the
// real process still passed the suite.
function applyMongooseSettings() {
  // An unknown field in a filter is an error, not a silent no-op.
  mongoose.set('strictQuery', true);
  // `sanitizeFilter` stays off, deliberately. It wraps every plain-object filter value in
  // `$eq` to block operator injection, which also turns a legitimate `{ $gte: dayKey }`
  // range into `{ $eq: { $gte: dayKey } }` and fails the cast. Injection is blocked one
  // layer earlier instead: every query and body is parsed by a zod schema before it
  // reaches a repository, so a request can never contribute an operator of its own.
  mongoose.set('sanitizeFilter', false);
}

module.exports = { applyMongooseSettings };
