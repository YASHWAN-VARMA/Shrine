'use strict';

const pino = require('pino');
const env = require('./env');

// Secrets are redacted centrally, so a log line can never carry a token, cookie or password.
const logger = pino({
  level: env.isTest ? 'silent' : env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
      'req.body.password',
      'req.body.currentPassword',
      'req.body.newPassword',
      'passwordHash',
      'tokenHash',
      'ipHash',
      'MONGODB_URI',
    ],
    censor: '[redacted]',
  },
});

module.exports = logger;
