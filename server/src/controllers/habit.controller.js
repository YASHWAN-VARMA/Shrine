'use strict';

const dateKey = require('../utils/dateKey');
const habitService = require('../services/habit.service');
const habitStats = require('../services/habitStats.service');

function zone(req) {
  return req.user.timezone || 'Asia/Kolkata';
}

function defaultRange(req) {
  const today = dateKey.todayKey(zone(req));
  return { from: req.query.from || dateKey.startOfMonth(today), to: req.query.to || today };
}

async function list(req, res) {
  const includeArchived = req.query.includeArchived === 'true';
  const habits = await habitService.list(req.user._id, zone(req), { includeArchived });
  res.json({ data: habits });
}

async function create(req, res) {
  const habit = await habitService.create(req.user._id, req.body);
  res.status(201).json(habit);
}

async function get(req, res) {
  const habit = await habitService.get(req.user._id, req.params.id);
  res.json(habit);
}

async function update(req, res) {
  const habit = await habitService.update(req.user._id, req.params.id, req.body);
  res.json(habit);
}

async function archive(req, res) {
  const habit = await habitService.setArchived(req.user._id, req.params.id, true);
  res.json(habit);
}

async function unarchive(req, res) {
  const habit = await habitService.setArchived(req.user._id, req.params.id, false);
  res.json(habit);
}

async function remove(req, res) {
  const result = await habitService.remove(req.user._id, req.params.id);
  res.json(result);
}

async function setEntry(req, res) {
  const entry = await habitService.setEntry(
    req.user._id,
    zone(req),
    req.params.id,
    req.params.dayKey,
    req.body
  );
  res.json(entry);
}

async function removeEntry(req, res) {
  const result = await habitService.removeEntry(req.user._id, req.params.id, req.params.dayKey);
  res.json(result);
}

async function entries(req, res) {
  const habitIds = req.query.habitIds
    ? String(req.query.habitIds)
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean)
    : null;
  const rows = await habitService.entriesInRange(req.user._id, req.query.from, req.query.to, {
    habitIds,
  });
  res.json({ data: rows });
}

async function stats(req, res) {
  const { from, to } = defaultRange(req);
  const result = await habitStats.stats(req.user._id, zone(req), {
    fromKey: from,
    toKey: to,
    weekStartsOn: req.user.weekStartsOn,
  });
  res.json(result);
}

async function streak(req, res) {
  const result = await habitStats.streak(req.user._id, zone(req), req.params.id);
  if (!result) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Habit not found.', requestId: req.id } });
    return;
  }
  res.json(result);
}

module.exports = {
  list,
  create,
  get,
  update,
  archive,
  unarchive,
  remove,
  setEntry,
  removeEntry,
  entries,
  stats,
  streak,
};
