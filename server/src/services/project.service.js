'use strict';

const ApiError = require('../utils/ApiError');
const projectRepository = require('../repositories/project.repository');
const achievementRepository = require('../repositories/achievement.repository');

async function list(userId, query = {}) {
  return projectRepository.list(userId, {
    status: query.status || null,
    technology: query.technology || null,
    visibility: query.visibility || null,
  });
}

async function get(userId, id) {
  const project = await projectRepository.findById(userId, id);
  if (!project) throw ApiError.notFound('Project not found.');
  return project;
}

async function create(userId, payload) {
  const slug = await projectRepository.uniqueSlug(userId, payload.name);
  return projectRepository.create({
    ...payload,
    userId,
    slug,
    statusHistory: [{ from: null, to: payload.status || 'ongoing', changedAt: new Date(), note: 'Created' }],
  });
}

// A status change is appended, so "paused, then finished" is visible in the record.
async function update(userId, id, changes) {
  const project = await get(userId, id);
  const update = {};
  for (const key of [
    'name',
    'summary',
    'description',
    'repoUrl',
    'liveUrl',
    'technologies',
    'startedOn',
    'completedOn',
    'features',
    'challenges',
    'lessons',
    'media',
    'role',
    'teamSize',
    'visibility',
    'shareSlug',
    'status',
  ]) {
    if (changes[key] !== undefined) update[key] = changes[key];
  }

  if (changes.status !== undefined && changes.status !== project.status) {
    const updated = await projectRepository.appendStatus(userId, id, {
      from: project.status,
      to: changes.status,
      changedAt: new Date(),
      note: changes.statusNote || null,
    });
    if (Object.keys(update).length === 1) return updated;
    delete update.status;
    return projectRepository.updateById(userId, id, update);
  }

  if (Object.keys(update).length === 0) return project;
  const updated = await projectRepository.updateById(userId, id, update);
  if (!updated) throw ApiError.notFound('Project not found.');
  return updated;
}

async function remove(userId, id) {
  await get(userId, id);
  await projectRepository.softDelete(userId, id);
  return { deleted: true };
}

// A project's own page: the project, its achievements, and its status history as a
// readable series.
async function detail(userId, id) {
  const project = await get(userId, id);
  const achievements = await achievementRepository.list(userId, { limit: 200 });
  return {
    ...project.toJSON(),
    achievements: achievements.rows.filter(
      (achievement) => String(achievement.projectId) === String(project._id)
    ),
  };
}

module.exports = { list, get, create, update, remove, detail };
