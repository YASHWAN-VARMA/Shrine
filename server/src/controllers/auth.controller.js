'use strict';

const env = require('../config/env');
const { REFRESH_COOKIE_NAME, REFRESH_COOKIE_PATH } = require('../config/constants');
const authService = require('../services/auth.service');

// The refresh token travels in an httpOnly cookie so a script on the page cannot read
// it, and it is also returned in the body for non-browser clients.
function setRefreshCookie(res, token) {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: 'strict',
    path: REFRESH_COOKIE_PATH,
    maxAge: env.REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000,
    domain: env.COOKIE_DOMAIN || undefined,
  });
}

function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: 'strict',
    path: REFRESH_COOKIE_PATH,
    domain: env.COOKIE_DOMAIN || undefined,
  });
}

function refreshTokenFromRequest(req) {
  return req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken || null;
}

async function registrationStatus(req, res) {
  const status = await authService.registrationStatus();
  res.json(status);
}

async function register(req, res) {
  const result = await authService.register({
    ...req.body,
    ip: req.ip,
    userAgent: req.get('user-agent'),
  });
  setRefreshCookie(res, result.refreshToken);
  res.status(201).json({ user: result.user, accessToken: result.accessToken });
}

async function login(req, res) {
  const result = await authService.login({
    ...req.body,
    ip: req.ip,
    userAgent: req.get('user-agent'),
  });
  setRefreshCookie(res, result.refreshToken);
  res.json({ user: result.user, accessToken: result.accessToken });
}

async function refresh(req, res) {
  const result = await authService.refresh({
    refreshToken: refreshTokenFromRequest(req),
    ip: req.ip,
    userAgent: req.get('user-agent'),
  });
  setRefreshCookie(res, result.refreshToken);
  res.json({ user: result.user, accessToken: result.accessToken });
}

async function logout(req, res) {
  await authService.logout({ refreshToken: refreshTokenFromRequest(req) });
  clearRefreshCookie(res);
  res.status(204).send();
}

async function logoutAll(req, res) {
  const result = await authService.logoutAll(req.user._id);
  clearRefreshCookie(res);
  res.json(result);
}

async function me(req, res) {
  const user = await authService.getMe(req.user._id);
  res.json(user);
}

async function updateMe(req, res) {
  const user = await authService.updateMe(req.user._id, req.body);
  res.json(user);
}

async function changePassword(req, res) {
  const result = await authService.changePassword(req.user._id, req.body);
  clearRefreshCookie(res);
  res.json(result);
}

async function listSessions(req, res) {
  const sessions = await authService.listSessions(req.user._id, req.sessionId);
  res.json({ data: sessions });
}

async function revokeSession(req, res) {
  const result = await authService.revokeSession(req.user._id, req.params.id);
  res.json(result);
}

module.exports = {
  registrationStatus,
  register,
  login,
  refresh,
  logout,
  logoutAll,
  me,
  updateMe,
  changePassword,
  listSessions,
  revokeSession,
};
