'use strict';

const skillService = require('../services/skill.service');

function zone(req) {
  return req.user.timezone || 'Asia/Kolkata';
}

async function list(req, res) {
  const skills = await skillService.list(req.user._id, req.query);
  res.json({ data: skills });
}

async function create(req, res) {
  const skill = await skillService.create(req.user._id, req.body);
  res.status(201).json(skill);
}

async function get(req, res) {
  const skill = await skillService.get(req.user._id, req.params.id);
  const milestones = await skillService.listMilestones(req.user._id, req.params.id);
  res.json({ ...skill.toJSON(), milestones });
}

async function update(req, res) {
  const skill = await skillService.update(req.user._id, req.params.id, req.body);
  res.json(skill);
}

async function changeStatus(req, res) {
  const skill = await skillService.changeStatus(req.user._id, req.params.id, req.body);
  res.json(skill);
}

async function remove(req, res) {
  res.json(await skillService.remove(req.user._id, req.params.id));
}

async function timeline(req, res) {
  res.json(await skillService.timeline(req.user._id, req.params.id));
}

async function listMilestones(req, res) {
  const milestones = await skillService.listMilestones(req.user._id, req.params.id);
  res.json({ data: milestones });
}

async function addMilestone(req, res) {
  const milestone = await skillService.addMilestone(
    req.user._id,
    zone(req),
    req.params.id,
    req.body
  );
  res.status(201).json(milestone);
}

async function updateMilestone(req, res) {
  const milestone = await skillService.updateMilestone(
    req.user._id,
    req.params.id,
    req.params.milestoneId,
    req.body
  );
  res.json(milestone);
}

async function removeMilestone(req, res) {
  res.json(await skillService.removeMilestone(req.user._id, req.params.id, req.params.milestoneId));
}

module.exports = {
  list,
  create,
  get,
  update,
  changeStatus,
  remove,
  timeline,
  listMilestones,
  addMilestone,
  updateMilestone,
  removeMilestone,
};
