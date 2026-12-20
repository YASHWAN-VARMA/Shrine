'use strict';

const ApiError = require('../utils/ApiError');
const tokens = require('../utils/tokens');
const userRepository = require('../repositories/user.repository');
const sessionRepository = require('../repositories/session.repository');

// Bearer tokens only. Mounted on the /api/v1 router itself, so a route added later is
// protected by default rather than by remembering to add middleware.
async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');

    if (scheme !== 'Bearer' || !token) {
      throw ApiError.unauthenticated('Authentication required.');
    }

    const payload = tokens.verifyAccessToken(token);
    if (!payload) {
      throw ApiError.unauthenticated('Access token is invalid or expired.');
    }

    const session = await sessionRepository.findActiveForUser(payload.sub, payload.sid);
    if (!session) {
      throw ApiError.unauthenticated('Session is no longer active. Sign in again.');
    }

    const user = await userRepository.findById(payload.sub);
    if (!user) {
      throw ApiError.unauthenticated('Account no longer exists.');
    }

    // A password change invalidates every access token issued before it.
    if (user.passwordChangedAt && payload.iat * 1000 < user.passwordChangedAt.getTime() - 1000) {
      throw ApiError.unauthenticated('Password changed. Sign in again.');
    }

    req.user = user;
    req.sessionId = session._id;
    return next();
  } catch (error) {
    return next(error);
  }
}

module.exports = requireAuth;
