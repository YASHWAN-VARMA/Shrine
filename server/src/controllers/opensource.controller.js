'use strict';

const dateKey = require('../utils/dateKey');
const opensourceService = require('../services/opensource.service');

function zone(req) {
  return req.user.timezone || 'Asia/Kolkata';
}

function defaultRange(req) {
  const today = dateKey.todayKey(zone(req));
  return { from: req.query.from || dateKey.addDays(today, -90), to: req.query.to || today };
}

async function listProgrammes(req, res) {
  res.json({ data: await opensourceService.listProgrammes(req.user._id) });
}

async function createProgramme(req, res) {
  res.status(201).json(await opensourceService.createProgramme(req.user._id, req.body));
}

async function getProgramme(req, res) {
  res.json(await opensourceService.getProgramme(req.user._id, req.params.id));
}

async function updateProgramme(req, res) {
  res.json(await opensourceService.updateProgramme(req.user._id, req.params.id, req.body));
}

async function deleteProgramme(req, res) {
  res.json(await opensourceService.removeProgramme(req.user._id, req.params.id));
}

async function listOrganisations(req, res) {
  res.json({ data: await opensourceService.listOrganisations(req.user._id, req.query) });
}

async function createOrganisation(req, res) {
  res.status(201).json(await opensourceService.createOrganisation(req.user._id, req.body));
}

async function getOrganisation(req, res) {
  res.json(await opensourceService.getOrganisation(req.user._id, req.params.id));
}

async function updateOrganisation(req, res) {
  res.json(await opensourceService.updateOrganisation(req.user._id, req.params.id, req.body));
}

async function deleteOrganisation(req, res) {
  res.json(await opensourceService.removeOrganisation(req.user._id, req.params.id));
}

async function listContributions(req, res) {
  const { from, to } = defaultRange(req);
  res.json(
    await opensourceService.listContributions(req.user._id, {
      ...req.query,
      from: req.query.from || from,
      to: req.query.to || to,
    })
  );
}

async function createContribution(req, res) {
  res.status(201).json(await opensourceService.createContribution(req.user._id, zone(req), req.body));
}

async function getContribution(req, res) {
  res.json(await opensourceService.getContribution(req.user._id, req.params.id));
}

async function updateContribution(req, res) {
  res.json(await opensourceService.updateContribution(req.user._id, req.params.id, req.body));
}

async function deleteContribution(req, res) {
  res.json(await opensourceService.removeContribution(req.user._id, req.params.id));
}

async function stats(req, res) {
  const { from, to } = defaultRange(req);
  res.json(
    await opensourceService.stats(req.user._id, {
      fromKey: req.query.from || from,
      toKey: req.query.to || to,
    })
  );
}

module.exports = {
  listProgrammes,
  createProgramme,
  getProgramme,
  updateProgramme,
  deleteProgramme,
  listOrganisations,
  createOrganisation,
  getOrganisation,
  updateOrganisation,
  deleteOrganisation,
  listContributions,
  createContribution,
  getContribution,
  updateContribution,
  deleteContribution,
  stats,
};
