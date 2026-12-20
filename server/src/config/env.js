'use strict';

const path = require('path');
const { z } = require('zod');

// Loaded once, validated once, then frozen. A missing or malformed variable stops
// the process at boot instead of failing later inside a request handler.
if (process.env.NODE_ENV !== 'test') {
  require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
}

const isTest = process.env.NODE_ENV === 'test';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  MONGODB_URI: z
    .string()
    .min(1)
    .default(isTest ? 'mongodb://127.0.0.1:27017/shrine_test' : 'mongodb://127.0.0.1:27017/shrine'),
  JWT_SECRET: z.string().min(32).default(isTest ? 'test-secret-that-is-long-enough-32b' : ''),
  JWT_EXPIRES_IN: z.string().default('15m'),
  REFRESH_TOKEN_DAYS: z.coerce.number().int().positive().default(30),
  COOKIE_DOMAIN: z.string().optional().default(''),
  IP_HASH_PEPPER: z.string().min(8).default(isTest ? 'test-pepper' : ''),
  PUBLIC_API_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  PUBLIC_API_ORIGINS: z.string().default(''),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues.map((issue) => issue.path.join('.') + ': ' + issue.message);
  // eslint-disable-next-line no-console
  console.error('Invalid environment configuration:\n  ' + issues.join('\n  '));
  process.exit(1);
}

const env = Object.freeze({
  ...parsed.data,
  isProduction: parsed.data.NODE_ENV === 'production',
  isTest: parsed.data.NODE_ENV === 'test',
  publicApiOrigins: parsed.data.PUBLIC_API_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
});

module.exports = env;
