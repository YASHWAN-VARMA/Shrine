'use strict';

// Enums live here so models and validators cannot drift apart.
const VISIBILITY = ['private', 'unlisted', 'public'];
const EVIDENCE_KINDS = ['link', 'repo', 'certificate', 'document', 'other'];

const DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const REFRESH_COOKIE_NAME = 'shrine_rt';
const REFRESH_COOKIE_PATH = '/api/v1/auth';

const RATE_LIMITS = {
  globalPerMinute: 300,
  loginAttempts: 5,
  loginWindowMinutes: 15,
  loginLockMinutes: 15,
  publicPerMinute: 60,
};

module.exports = {
  VISIBILITY,
  EVIDENCE_KINDS,
  DAY_KEY_PATTERN,
  REFRESH_COOKIE_NAME,
  REFRESH_COOKIE_PATH,
  RATE_LIMITS,
};
