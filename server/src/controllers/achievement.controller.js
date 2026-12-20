'use strict';

const achievementService = require('../services/achievement.service');

function zone(req) {
  return req.user.timezone || 'Asia/Kolkata';
}

async function list(req, res) {
  res.json(await achievementService.list(req.user._id, req.query));
}

async function create(req, res) {
  res.status(201).json(await achievementService.create(req.user._id, zone(req), req.body));
}

async function get(req, res) {
  res.json(await achievementService.get(req.user._id, req.params.id));
}

async function update(req, res) {
  res.json(await achievementService.update(req.user._id, req.params.id, req.body));
}

async function setVisibility(req, res) {
  res.json(await achievementService.setVisibility(req.user._id, req.params.id, req.body));
}

async function remove(req, res) {
  res.json(await achievementService.remove(req.user._id, req.params.id));
}

async function suggestions(req, res) {
  res.json({ data: await achievementService.suggestions(req.user._id, zone(req)) });
}

async function createFromSuggestion(req, res) {
  res
    .status(201)
    .json(await achievementService.createFromSuggestion(req.user._id, zone(req), req.body));
}

module.exports = {
  list,
  create,
  get,
  update,
  setVisibility,
  remove,
  suggestions,
  createFromSuggestion,
};
