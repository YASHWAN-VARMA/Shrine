'use strict';

const rateLimit = require('express-rate-limit');
const { RATE_LIMITS } = require('../config/constants');

function handler(req, res) {
  res.status(429).json({
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many requests. Slow down and try again shortly.',
      requestId: req.id,
    },
  });
}

// A wide ceiling for ordinary use. The per-user key means one busy tab cannot lock the
// account out of everything else.
const globalLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: RATE_LIMITS.globalPerMinute,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => (req.user ? String(req.user._id) : req.ip),
  handler,
});

// Login is the one endpoint worth guessing at, so it is counted per address and per
// email together, and a success does not reset the window.
const loginLimiter = rateLimit({
  windowMs: RATE_LIMITS.loginWindowMinutes * 60 * 1000,
  limit: RATE_LIMITS.loginAttempts * 4,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.toLowerCase().trim() : '';
    return req.ip + '|' + email;
  },
  handler,
});

// The public surface is unauthenticated, so it is counted per address and capped well
// below the global ceiling: a portfolio page being loaded a lot must never spend the
// account's ordinary request budget.
const publicLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: RATE_LIMITS.publicPerMinute,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => req.ip,
  handler,
});

module.exports = { globalLimiter, loginLimiter, publicLimiter };
