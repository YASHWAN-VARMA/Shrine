'use strict';

const goalService = require('../services/goal.service');

function zone(req) {
  return req.user.timezone || 'Asia/Kolkata';
}

async function list(req, res) {
  res.json({ data: await goalService.list(req.user._id, req.query) });
}

async function create(req, res) {
  res.status(201).json(await goalService.create(req.user._id, req.body));
}

async function get(req, res) {
  const goal = await goalService.get(req.user._id, req.params.id);
  res.json(goalService.withProgress(goal));
}

async function update(req, res) {
  res.json(await goalService.update(req.user._id, req.params.id, req.body));
}

async function addProgress(req, res) {
  res.json(await goalService.addProgress(req.user._id, zone(req), req.params.id, req.body));
}

async function remove(req, res) {
  res.json(await goalService.remove(req.user._id, req.params.id));
}

module.exports = { list, create, get, update, addProgress, remove };
