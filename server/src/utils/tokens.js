'use strict';

const crypto = require('crypto');
const argon2 = require('argon2');
const jwt = require('jsonwebtoken');
const env = require('../config/env');

// argon2id with the OWASP baseline parameters. Chosen once, here, so no caller can
// pick a weaker setting.
const ARGON2_OPTIONS = Object.freeze({
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
});

async function hashPassword(plain) {
  return argon2.hash(plain, ARGON2_OPTIONS);
}

async function verifyPassword(hash, plain) {
  try {
    return await argon2.verify(hash, plain);
  } catch {
    // A malformed hash is a failed verification, never a crash.
    return false;
  }
}

function signAccessToken({ userId, sessionId }) {
  return jwt.sign({ sub: String(userId), sid: String(sessionId) }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
    algorithm: 'HS256',
  });
}

function verifyAccessToken(token) {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
    if (!payload.sub || !payload.sid) return null;
    return payload;
  } catch {
    return null;
  }
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// 256 bits of entropy, returned to the client once and stored only as a hash.
function generateRefreshToken() {
  const token = crypto.randomBytes(32).toString('base64url');
  return { token, hash: hashToken(token) };
}

function newFamilyId() {
  return crypto.randomUUID();
}

// IP addresses are personal data; only a peppered hash is stored.
function hashIp(ip) {
  if (!ip) return null;
  return crypto.createHash('sha256').update(ip + '|' + env.IP_HASH_PEPPER).digest('hex').slice(0, 32);
}

module.exports = {
  hashPassword,
  verifyPassword,
  signAccessToken,
  verifyAccessToken,
  hashToken,
  generateRefreshToken,
  newFamilyId,
  hashIp,
};
