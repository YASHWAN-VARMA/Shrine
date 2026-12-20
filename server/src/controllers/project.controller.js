'use strict';

const projectService = require('../services/project.service');

async function list(req, res) {
  res.json({ data: await projectService.list(req.user._id, req.query) });
}

async function create(req, res) {
  res.status(201).json(await projectService.create(req.user._id, req.body));
}

async function get(req, res) {
  res.json(await projectService.detail(req.user._id, req.params.id));
}

async function update(req, res) {
  res.json(await projectService.update(req.user._id, req.params.id, req.body));
}

async function remove(req, res) {
  res.json(await projectService.remove(req.user._id, req.params.id));
}

module.exports = { list, create, get, update, remove };
