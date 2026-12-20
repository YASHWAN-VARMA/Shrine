'use strict';

const dateKey = require('../utils/dateKey');
const cpService = require('../services/cp.service');
const cpStats = require('../services/cpStats.service');

function zone(req) {
  return req.user.timezone || 'Asia/Kolkata';
}

function defaultRange(req) {
  const today = dateKey.todayKey(zone(req));
  return { from: req.query.from || dateKey.addDays(today, -90), to: req.query.to || today };
}

async function listProblems(req, res) {
  const { from, to } = defaultRange(req);
  res.json(await cpService.listProblems(req.user._id, { ...req.query, from: req.query.from || from, to: req.query.to || to }));
}

async function createProblem(req, res) {
  res.status(201).json(await cpService.createProblem(req.user._id, zone(req), req.body));
}

async function getProblem(req, res) {
  res.json(await cpService.getProblem(req.user._id, req.params.id));
}

async function updateProblem(req, res) {
  const result = await cpService.updateProblem(req.user._id, req.params.id, req.body);
  res.json(result.updated);
}

async function deleteProblem(req, res) {
  res.json(await cpService.deleteProblem(req.user._id, req.params.id));
}

async function listContests(req, res) {
  const { from, to } = defaultRange(req);
  res.json(await cpService.listContests(req.user._id, { ...req.query, from: req.query.from || from, to: req.query.to || to }));
}

async function createContest(req, res) {
  res.status(201).json(await cpService.createContest(req.user._id, zone(req), req.body));
}

async function getContest(req, res) {
  res.json(await cpService.getContest(req.user._id, req.params.id));
}

async function updateContest(req, res) {
  res.json(await cpService.updateContest(req.user._id, req.params.id, req.body));
}

async function deleteContest(req, res) {
  res.json(await cpService.deleteContest(req.user._id, req.params.id));
}

async function stats(req, res) {
  const { from, to } = defaultRange(req);
  res.json(
    await cpStats.stats(req.user._id, {
      fromKey: req.query.from || from,
      toKey: req.query.to || to,
    })
  );
}

module.exports = {
  listProblems,
  createProblem,
  getProblem,
  updateProblem,
  deleteProblem,
  listContests,
  createContest,
  getContest,
  updateContest,
  deleteContest,
  stats,
};
