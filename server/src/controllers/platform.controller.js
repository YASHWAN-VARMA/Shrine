'use strict';

const dateKey = require('../utils/dateKey');
const platformService = require('../services/platform.service');

function zone(req) {
  return req.user.timezone || 'Asia/Kolkata';
}

function defaultRange(req) {
  const today = dateKey.todayKey(zone(req));
  return { from: req.query.from || dateKey.startOfMonth(today), to: req.query.to || today };
}

async function list(req, res) {
  const { from, to } = defaultRange(req);
  const platforms = await platformService.listPlatforms(req.user._id, {
    includeArchived: req.query.includeArchived === 'true',
    fromKey: from,
    toKey: to,
  });
  res.json({ data: platforms });
}

async function create(req, res) {
  const platform = await platformService.createPlatform(req.user._id, req.body);
  res.status(201).json(platform);
}

async function get(req, res) {
  const platform = await platformService.getPlatform(req.user._id, req.params.id);
  res.json(platform);
}

async function update(req, res) {
  const platform = await platformService.updatePlatform(req.user._id, req.params.id, req.body);
  res.json(platform);
}

async function archive(req, res) {
  res.json(await platformService.setArchived(req.user._id, req.params.id, true));
}

async function unarchive(req, res) {
  res.json(await platformService.setArchived(req.user._id, req.params.id, false));
}

async function remove(req, res) {
  res.json(await platformService.removePlatform(req.user._id, req.params.id));
}

async function addType(req, res) {
  res.status(201).json(await platformService.addActivityType(req.user._id, req.params.id, req.body));
}

async function updateType(req, res) {
  res.json(
    await platformService.updateActivityType(req.user._id, req.params.id, req.params.key, req.body)
  );
}

async function retireType(req, res) {
  res.json(await platformService.retireActivityType(req.user._id, req.params.id, req.params.key));
}

async function listActivities(req, res) {
  const { from, to } = defaultRange(req);
  const result = await platformService.listActivities(req.user._id, {
    ...req.query,
    from: req.query.from || from,
    to: req.query.to || to,
  });
  res.json(result);
}

async function createActivity(req, res) {
  const activity = await platformService.createActivity(
    req.user._id,
    zone(req),
    req.params.id,
    req.body
  );
  res.status(201).json(activity);
}

async function getActivity(req, res) {
  res.json(await platformService.getActivity(req.user._id, req.params.activityId));
}

async function updateActivity(req, res) {
  const activity = await platformService.updateActivity(
    req.user._id,
    zone(req),
    req.params.activityId,
    req.body
  );
  res.json(activity);
}

async function removeActivity(req, res) {
  res.json(await platformService.removeActivity(req.user._id, req.params.activityId));
}

module.exports = {
  list,
  create,
  get,
  update,
  archive,
  unarchive,
  remove,
  addType,
  updateType,
  retireType,
  listActivities,
  createActivity,
  getActivity,
  updateActivity,
  removeActivity,
};
