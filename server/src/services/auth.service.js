'use strict';

const env = require('../config/env');
const { RATE_LIMITS } = require('../config/constants');
const ApiError = require('../utils/ApiError');
const tokens = require('../utils/tokens');
const userRepository = require('../repositories/user.repository');
const sessionRepository = require('../repositories/session.repository');

// A short deny list of the passwords that would make the rest of this design pointless.
const WEAK_PASSWORDS = new Set([
  'password1234',
  'password12345',
  'qwertyuiop12',
  '123456789012',
  'letmein12345',
  'administrator',
]);

function assertPasswordPolicy(password) {
  if (typeof password !== 'string' || password.length < 12) {
    throw ApiError.badRequest('WEAK_PASSWORD', 'Password must be at least 12 characters.', [
      { path: 'password', message: 'Must be at least 12 characters.' },
    ]);
  }
  if (password.length > 128) {
    throw ApiError.badRequest('WEAK_PASSWORD', 'Password must be at most 128 characters.', [
      { path: 'password', message: 'Must be at most 128 characters.' },
    ]);
  }
  if (WEAK_PASSWORDS.has(password.toLowerCase())) {
    throw ApiError.badRequest('WEAK_PASSWORD', 'That password is too common.', [
      { path: 'password', message: 'Choose a password that is not a common one.' },
    ]);
  }
}

function refreshExpiry() {
  return new Date(Date.now() + env.REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000);
}

// One login (or rotation) writes one session row and returns the pair of tokens.
async function issueSession(userId, { ip, userAgent, familyId }) {
  const { token, hash } = tokens.generateRefreshToken();
  const session = await sessionRepository.create({
    userId,
    tokenHash: hash,
    familyId: familyId || tokens.newFamilyId(),
    userAgent: userAgent ? String(userAgent).slice(0, 255) : null,
    ipHash: tokens.hashIp(ip),
    expiresAt: refreshExpiry(),
    lastUsedAt: new Date(),
  });

  const accessToken = tokens.signAccessToken({ userId, sessionId: session._id });
  return { accessToken, refreshToken: token, session };
}

async function registrationStatus() {
  const count = await userRepository.countAll();
  return count === 0
    ? { open: true, reason: null }
    : { open: false, reason: 'single-account-instance' };
}

// Registration exists for the first run only. After that the account is created by
// scripts/create-user.js on the server, and the closed state is reported, not silent.
async function register({ email, password, displayName, ip, userAgent }) {
  const status = await registrationStatus();
  if (!status.open) {
    throw ApiError.forbidden(
      'REGISTRATION_CLOSED',
      'This instance has one account. Registration is closed.'
    );
  }

  assertPasswordPolicy(password);

  const existing = await userRepository.findByEmailWithPassword(email);
  if (existing) {
    throw ApiError.conflict('DUPLICATE', 'An account with that email already exists.');
  }

  const passwordHash = await tokens.hashPassword(password);
  const user = await userRepository.createUser({
    email,
    passwordHash,
    displayName,
    passwordChangedAt: new Date(),
  });

  const issued = await issueSession(user._id, { ip, userAgent });
  return { user, ...issued };
}

async function login({ email, password, ip, userAgent }) {
  const user = await userRepository.findByEmailWithPassword(email);

  // The same answer for an unknown email and a wrong password, so the endpoint cannot
  // be used to find out whether an account exists.
  if (!user) {
    await tokens.hashPassword('timing-equaliser-value');
    throw ApiError.unauthenticated('Email or password is incorrect.', 'INVALID_CREDENTIALS');
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    throw new ApiError(
      429,
      'ACCOUNT_LOCKED',
      'Too many failed attempts. Try again later.',
      { retryAfter: Math.ceil((user.lockedUntil.getTime() - Date.now()) / 1000) }
    );
  }

  const ok = await tokens.verifyPassword(user.passwordHash, password);
  if (!ok) {
    const nextCount = user.failedLoginCount + 1;
    const lockUntil =
      nextCount >= RATE_LIMITS.loginAttempts
        ? new Date(Date.now() + RATE_LIMITS.loginLockMinutes * 60 * 1000)
        : null;
    await userRepository.recordFailedLogin(user._id, { lockUntil });
    throw ApiError.unauthenticated('Email or password is incorrect.', 'INVALID_CREDENTIALS');
  }

  await userRepository.recordSuccessfulLogin(user._id);
  const issued = await issueSession(user._id, { ip, userAgent });
  return { user, ...issued };
}

// Rotation on every use. A rotated token presented again means someone kept a copy, so
// the whole family is revoked rather than just the one row.
async function refresh({ refreshToken, ip, userAgent }) {
  if (!refreshToken) throw ApiError.unauthenticated('Refresh token missing.');

  const hash = tokens.hashToken(refreshToken);
  const session = await sessionRepository.findByTokenHash(hash);
  if (!session) throw ApiError.unauthenticated('Refresh token is not valid.');

  if (session.revokedAt) {
    if (session.replacedByTokenHash) {
      await sessionRepository.revokeFamily(session.familyId);
      throw new ApiError(401, 'TOKEN_REUSED', 'Refresh token was already used. Sign in again.');
    }
    throw ApiError.unauthenticated('Refresh token was revoked.');
  }

  if (session.expiresAt <= new Date()) {
    throw ApiError.unauthenticated('Refresh token expired.');
  }

  const user = await userRepository.findById(session.userId);
  if (!user) throw ApiError.unauthenticated('Account no longer exists.');

  const issued = await issueSession(user._id, {
    ip,
    userAgent,
    familyId: session.familyId,
  });

  await sessionRepository.revokeById(session._id, {
    replacedByTokenHash: tokens.hashToken(issued.refreshToken),
  });

  return { user, ...issued };
}

async function logout({ refreshToken }) {
  if (!refreshToken) return { revoked: false };
  const session = await sessionRepository.findByTokenHash(tokens.hashToken(refreshToken));
  if (!session || session.revokedAt) return { revoked: false };
  await sessionRepository.revokeById(session._id);
  return { revoked: true };
}

async function logoutAll(userId) {
  const result = await sessionRepository.revokeAllForUser(userId);
  return { revoked: result.modifiedCount };
}

async function getMe(userId) {
  const user = await userRepository.findById(userId);
  if (!user) throw ApiError.notFound('Account not found.');
  return user;
}

async function updateMe(userId, changes) {
  if (changes.handle) {
    const taken = await userRepository.findByHandle(changes.handle);
    if (taken && String(taken._id) !== String(userId)) {
      throw ApiError.conflict('DUPLICATE', 'That handle is already taken.');
    }
  }
  const user = await userRepository.updateProfile(userId, changes);
  if (!user) throw ApiError.notFound('Account not found.');
  return user;
}

// A password change ends every session and invalidates every access token issued
// before it, which is why requireAuth compares iat against passwordChangedAt.
async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await userRepository.findByIdWithPassword(userId);
  if (!user) throw ApiError.notFound('Account not found.');

  const ok = await tokens.verifyPassword(user.passwordHash, currentPassword);
  if (!ok) {
    throw ApiError.unauthenticated('Current password is incorrect.', 'INVALID_CREDENTIALS');
  }

  assertPasswordPolicy(newPassword);
  if (currentPassword === newPassword) {
    throw ApiError.unprocessable(
      'SAME_PASSWORD',
      'The new password must be different from the current one.'
    );
  }

  const passwordHash = await tokens.hashPassword(newPassword);
  await userRepository.updatePassword(userId, passwordHash);
  const result = await sessionRepository.revokeAllForUser(userId);
  return { revokedSessions: result.modifiedCount };
}

async function listSessions(userId, currentSessionId) {
  const sessions = await sessionRepository.listActiveForUser(userId);
  return sessions.map((session) => ({
    id: session._id,
    userAgent: session.userAgent,
    createdAt: session.createdAt,
    lastUsedAt: session.lastUsedAt,
    current: String(session._id) === String(currentSessionId),
  }));
}

async function revokeSession(userId, sessionId) {
  const session = await sessionRepository.findActiveForUser(userId, sessionId);
  if (!session) throw ApiError.notFound('Session not found.');
  await sessionRepository.revokeById(session._id);
  return { revoked: true };
}

module.exports = {
  registrationStatus,
  register,
  login,
  refresh,
  logout,
  logoutAll,
  getMe,
  updateMe,
  changePassword,
  listSessions,
  revokeSession,
};
