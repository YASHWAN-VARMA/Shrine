'use strict';

const ApiError = require('../utils/ApiError');
const dateKey = require('../utils/dateKey');
const platformRepository = require('../repositories/platform.repository');
const activityRepository = require('../repositories/platformActivity.repository');

function normaliseKey(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

// Values arrive as { key, value }. The label, type and unit are resolved from the
// platform definition and copied onto the record, which is what keeps old records
// readable after a field is renamed or retired.
function coerceValue(definition, raw) {
  const { key, valueType } = definition;
  if (raw === null || raw === undefined || raw === '') {
    return { ok: false, path: 'values.' + key, message: 'Value is required.' };
  }
  switch (valueType) {
    case 'number': {
      const numeric = typeof raw === 'number' ? raw : Number(raw);
      if (!Number.isFinite(numeric) || numeric < 0) {
        return { ok: false, path: 'values.' + key, message: 'Must be a number of zero or more.' };
      }
      return { ok: true, value: numeric };
    }
    case 'boolean': {
      if (typeof raw === 'boolean') return { ok: true, value: raw };
      if (raw === 'true' || raw === 'false') return { ok: true, value: raw === 'true' };
      return { ok: false, path: 'values.' + key, message: 'Must be true or false.' };
    }
    case 'date': {
      if (!dateKey.isValidDayKey(raw)) {
        return { ok: false, path: 'values.' + key, message: 'Use YYYY-MM-DD.' };
      }
      return { ok: true, value: raw };
    }
    case 'url': {
      if (typeof raw !== 'string' || !/^https?:\/\//i.test(raw)) {
        return { ok: false, path: 'values.' + key, message: 'Must be an http or https link.' };
      }
      return { ok: true, value: raw };
    }
    case 'enum': {
      if (!definition.options.includes(raw)) {
        return {
          ok: false,
          path: 'values.' + key,
          message: 'Must be one of: ' + definition.options.join(', ') + '.',
        };
      }
      return { ok: true, value: raw };
    }
    default: {
      if (typeof raw !== 'string') {
        return { ok: false, path: 'values.' + key, message: 'Must be text.' };
      }
      return { ok: true, value: raw.trim().slice(0, 2000) };
    }
  }
}

// Turns the incoming key/value pairs into stored values with their labels attached,
// rejecting unknown keys and missing required ones in one pass so the UI can show every
// problem at once.
function buildValues(platform, activityTypeKey, incoming, { partial = false } = {}) {
  const definition = platform.activityTypes.find(
    (type) => type.key === activityTypeKey && !type.retiredAt
  );
  if (!definition) {
    throw ApiError.badRequest('UNKNOWN_ACTIVITY_TYPE', 'That platform has no such activity type.', [
      { path: 'activityTypeKey', message: 'Unknown or retired activity type.' },
    ]);
  }

  const active = platform.activityTypes.filter((type) => !type.retiredAt);
  const incomingByKey = new Map((incoming || []).map((item) => [item.key, item.value]));
  const details = [];
  const values = [];

  for (const key of incomingByKey.keys()) {
    if (!active.some((type) => type.key === key)) {
      details.push({ path: 'values.' + key, message: 'That platform has no such field.' });
    }
  }

  for (const type of active) {
    const present = incomingByKey.has(type.key);
    if (!present) {
      // A partial update only has to be valid for the fields it touches.
      if (type.required && !partial) {
        details.push({ path: 'values.' + type.key, message: 'This field is required.' });
      }
      continue;
    }
    const coerced = coerceValue(type, incomingByKey.get(type.key));
    if (!coerced.ok) {
      details.push({ path: coerced.path, message: coerced.message });
      continue;
    }
    values.push({
      key: type.key,
      label: type.label,
      type: type.valueType,
      value: coerced.value,
      unit: type.unit,
    });
  }

  if (details.length) {
    throw ApiError.badRequest('VALIDATION_ERROR', 'Activity values do not match the platform.', details);
  }

  return { definition, values };
}

async function listPlatforms(userId, { includeArchived = false, fromKey, toKey } = {}) {
  const platforms = await platformRepository.listForUser(userId, { includeArchived });
  const counts = await activityRepository.countsByPlatform(userId, fromKey, toKey);

  return platforms.map((platform) => {
    const stats = counts.get(String(platform._id));
    return {
      ...platform.toJSON(),
      activityCount: stats ? stats.count : 0,
      lastActivityOn: stats ? stats.lastDay : null,
    };
  });
}

async function getPlatform(userId, platformId) {
  const platform = await platformRepository.findById(userId, platformId);
  if (!platform) throw ApiError.notFound('Platform not found.');
  return platform;
}

async function createPlatform(userId, payload) {
  const slug = await platformRepository.uniqueSlug(userId, payload.name);
  const activityTypes = (payload.activityTypes || []).map((type) => ({
    ...type,
    key: normaliseKey(type.key || type.label),
  }));
  const seen = new Set();
  for (const type of activityTypes) {
    if (seen.has(type.key)) {
      throw ApiError.conflict('DUPLICATE', 'Two fields share the key ' + type.key + '.');
    }
    seen.add(type.key);
  }
  return platformRepository.create({ ...payload, activityTypes, userId, slug });
}

async function updatePlatform(userId, platformId, changes) {
  await getPlatform(userId, platformId);
  const allowed = ['name', 'kind', 'module', 'url', 'handle', 'description', 'sortOrder'];
  const update = {};
  for (const key of allowed) {
    if (changes[key] !== undefined) update[key] = changes[key];
  }
  if (Object.keys(update).length === 0) return getPlatform(userId, platformId);
  const updated = await platformRepository.updateById(userId, platformId, update);
  if (!updated) throw ApiError.notFound('Platform not found.');
  return updated;
}

async function setArchived(userId, platformId, archived) {
  const platform = await platformRepository.setArchived(userId, platformId, archived);
  if (!platform) throw ApiError.notFound('Platform not found.');
  return platform;
}

// A platform with activity is archived, never deleted: the activity is history.
async function removePlatform(userId, platformId) {
  await getPlatform(userId, platformId);
  const activities = await activityRepository.countForPlatform(userId, platformId);
  if (activities > 0) {
    throw ApiError.conflict('HAS_CHILDREN', 'This platform has activity. Archive it instead.', {
      activities,
    });
  }
  await platformRepository.updateById(userId, platformId, { deletedAt: new Date() });
  return { deleted: true };
}

async function addActivityType(userId, platformId, type) {
  const platform = await getPlatform(userId, platformId);
  const key = normaliseKey(type.key || type.label);
  if (!key) throw ApiError.badRequest('VALIDATION_ERROR', 'A field needs a key or a label.');
  if (platform.activityTypes.some((existing) => existing.key === key)) {
    throw ApiError.conflict('DUPLICATE', 'That field key already exists on this platform.');
  }
  platform.activityTypes.push({ ...type, key });
  await platform.save();
  return platform;
}

// Labels, units, options and required flags are editable. The key is not, because old
// records are stored against it.
async function updateActivityType(userId, platformId, key, changes) {
  const platform = await getPlatform(userId, platformId);
  const type = platform.activityTypes.find((entry) => entry.key === key);
  if (!type) throw ApiError.notFound('Field not found on this platform.');

  for (const field of ['label', 'unit', 'options', 'required', 'multiple', 'valueType']) {
    if (changes[field] !== undefined) type[field] = changes[field];
  }
  await platform.save();
  return platform;
}

// Retiring keeps the field's data readable and stops new entries from using it.
async function retireActivityType(userId, platformId, key) {
  const platform = await getPlatform(userId, platformId);
  const type = platform.activityTypes.find((entry) => entry.key === key);
  if (!type) throw ApiError.notFound('Field not found on this platform.');
  type.retiredAt = new Date();
  await platform.save();
  return platform;
}

async function createActivity(userId, timeZone, platformId, payload) {
  const platform = await getPlatform(userId, platformId);
  const dayKey = dateKey.assertDayKey(payload.dayKey);
  const { definition, values } = buildValues(platform, payload.activityTypeKey, payload.values);

  if (payload.dedupeKey) {
    const existing = await activityRepository.findByDedupeKey(userId, payload.dedupeKey);
    if (existing) {
      throw ApiError.conflict('DUPLICATE', 'That activity is already recorded.', {
        existingId: String(existing._id),
      });
    }
  }

  return activityRepository.create({
    userId,
    platformId: platform._id,
    platformName: platform.name,
    activityTypeKey: definition.key,
    title: payload.title,
    dayKey,
    dayStart: dateKey.dayStartFor(dayKey, timeZone),
    values,
    description: payload.description === undefined ? null : payload.description,
    link: payload.link === undefined ? null : payload.link,
    tags: payload.tags || [],
    dedupeKey: payload.dedupeKey || null,
    linkedRecord: payload.linkedRecord || { type: null, id: null },
  });
}

// Values merge by key: sending one field updates that field and leaves the others alone,
// and every value it touches is re-snapshotted with the current label.
async function updateActivity(userId, timeZone, activityId, payload) {
  const activity = await activityRepository.findById(userId, activityId);
  if (!activity) throw ApiError.notFound('Activity not found.');
  const platform = await getPlatform(userId, activity.platformId);

  const update = {};
  if (payload.title !== undefined) update.title = payload.title;
  if (payload.description !== undefined) update.description = payload.description;
  if (payload.link !== undefined) update.link = payload.link;
  if (payload.tags !== undefined) update.tags = payload.tags;

  if (payload.dayKey !== undefined) {
    const dayKey = dateKey.assertDayKey(payload.dayKey);
    update.dayKey = dayKey;
    update.dayStart = dateKey.dayStartFor(dayKey, timeZone);
  }

  if (payload.values !== undefined) {
    const { values } = buildValues(platform, activity.activityTypeKey, payload.values, {
      partial: true,
    });
    const merged = new Map(activity.values.map((entry) => [entry.key, entry.toObject ? entry.toObject() : entry]));
    for (const entry of values) merged.set(entry.key, entry);
    update.values = Array.from(merged.values());
  }

  const updated = await activityRepository.updateById(userId, activityId, update);
  if (!updated) throw ApiError.notFound('Activity not found.');
  return updated;
}

async function listActivities(userId, query) {
  const from = dateKey.assertDayKey(query.from);
  const to = dateKey.assertDayKey(query.to);
  const { rows, nextCursor } = await activityRepository.list(userId, {
    fromKey: from,
    toKey: to,
    platformId: query.platformId || null,
    activityTypeKey: query.activityTypeKey || null,
    limit: query.limit || 50,
    cursor: query.cursor || null,
  });
  return { data: rows, meta: { limit: query.limit || 50, nextCursor, hasMore: Boolean(nextCursor) } };
}

async function getActivity(userId, activityId) {
  const activity = await activityRepository.findById(userId, activityId);
  if (!activity) throw ApiError.notFound('Activity not found.');
  return activity;
}

async function removeActivity(userId, activityId) {
  const removed = await activityRepository.softDelete(userId, activityId);
  if (!removed) throw ApiError.notFound('Activity not found.');
  return { deleted: true };
}

module.exports = {
  normaliseKey,
  buildValues,
  listPlatforms,
  getPlatform,
  createPlatform,
  updatePlatform,
  setArchived,
  removePlatform,
  addActivityType,
  updateActivityType,
  retireActivityType,
  createActivity,
  updateActivity,
  listActivities,
  getActivity,
  removeActivity,
};
