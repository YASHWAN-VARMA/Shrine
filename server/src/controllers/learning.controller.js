'use strict';

const learningService = require('../services/learning.service');

function zone(req) {
  return req.user.timezone || 'Asia/Kolkata';
}

async function list(req, res) {
  const records = await learningService.list(req.user._id, req.query);
  res.json({ data: records });
}

async function create(req, res) {
  res.status(201).json(await learningService.create(req.user._id, req.body));
}

async function get(req, res) {
  res.json(await learningService.get(req.user._id, req.params.id));
}

async function update(req, res) {
  res.json(await learningService.update(req.user._id, zone(req), req.params.id, req.body));
}

async function changeStatus(req, res) {
  res.json(await learningService.changeStatus(req.user._id, req.params.id, req.body));
}

async function remove(req, res) {
  res.json(await learningService.remove(req.user._id, req.params.id));
}

async function addMilestone(req, res) {
  res.status(201).json(
    await learningService.addMilestone(req.user._id, zone(req), req.params.id, req.body)
  );
}

async function updateMilestone(req, res) {
  res.json(
    await learningService.updateMilestone(
      req.user._id,
      zone(req),
      req.params.id,
      req.params.milestoneId,
      req.body
    )
  );
}

async function removeMilestone(req, res) {
  res.json(await learningService.removeMilestone(req.user._id, req.params.id, req.params.milestoneId));
}

module.exports = {
  list,
  create,
  get,
  update,
  changeStatus,
  remove,
  addMilestone,
  updateMilestone,
  removeMilestone,
};
