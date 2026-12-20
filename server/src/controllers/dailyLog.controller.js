'use strict';

const dateKey = require('../utils/dateKey');
const dailyLogService = require('../services/dailyLog.service');

function zone(req) {
  return req.user.timezone || 'Asia/Kolkata';
}

function defaultRange(req) {
  const today = dateKey.todayKey(zone(req));
  return { from: req.query.from || dateKey.addDays(today, -30), to: req.query.to || today };
}

async function get(req, res) {
  const result = await dailyLogService.getOrEmpty(req.user._id, zone(req), req.params.dayKey);
  res.json(result);
}

async function put(req, res) {
  const log = await dailyLogService.upsertByDay(req.user._id, zone(req), req.params.dayKey, req.body);
  res.json(log);
}

async function patch(req, res) {
  const log = await dailyLogService.patchByDay(req.user._id, zone(req), req.params.dayKey, req.body);
  res.json(log);
}

async function remove(req, res) {
  const result = await dailyLogService.removeByDay(req.user._id, req.params.dayKey);
  res.json(result);
}

async function list(req, res) {
  const { from, to } = defaultRange(req);
  const tags = req.query.tags
    ? String(req.query.tags)
        .split(',')
        .map((tag) => tag.trim().toLowerCase())
        .filter(Boolean)
    : [];
  const result = await dailyLogService.list(req.user._id, {
    fromKey: from,
    toKey: to,
    tags,
    limit: req.query.limit || 50,
    cursor: req.query.cursor || null,
  });
  res.json(result);
}

async function calendar(req, res) {
  const { from, to } = defaultRange(req);
  const days = await dailyLogService.calendar(req.user._id, zone(req), { fromKey: from, toKey: to });
  res.json({ from, to, data: days });
}

module.exports = { get, put, patch, remove, list, calendar };
