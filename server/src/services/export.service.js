'use strict';

const ApiError = require('../utils/ApiError');
const dateKey = require('../utils/dateKey');
const {
  DailyLog,
  HabitEntry,
  CompetitiveProgrammingRecord,
  ContestRecord,
  Contribution,
  Achievement,
  Project,
  Skill,
  LearningRecord,
  Goal,
} = require('../models');

// One entry per exportable collection. `columns` is the fixed CSV column order, sent in
// the response headers so a spreadsheet import never has to guess. A collection with no
// `dateField` has no day of its own (a skill, a goal), so it exports in full.
const COLLECTIONS = {
  dailyLogs: {
    model: DailyLog,
    dateField: 'dayKey',
    columns: ['dayKey', 'title', 'mood', 'energy', 'highlights', 'challenges', 'description', 'notes', 'tags', 'createdAt'],
  },
  habitEntries: {
    model: HabitEntry,
    dateField: 'dayKey',
    columns: ['dayKey', 'habitName', 'habitCategory', 'status', 'value', 'unit', 'note', 'source', 'createdAt'],
  },
  problems: {
    model: CompetitiveProgrammingRecord,
    dateField: 'solvedOn',
    columns: ['solvedOn', 'platformName', 'problemName', 'problemKey', 'difficulty', 'topics', 'problemUrl', 'language', 'attempts', 'timeMinutes', 'isRevisit', 'notes'],
  },
  contests: {
    model: ContestRecord,
    dateField: 'dayKey',
    columns: ['dayKey', 'platformName', 'name', 'contestKey', 'participated', 'rank', 'totalParticipants', 'problemsSolved', 'ratingBefore', 'ratingAfter', 'ratingDelta', 'division', 'notes'],
  },
  contributions: {
    model: Contribution,
    dateField: 'dayKey',
    columns: ['dayKey', 'kind', 'organisationName', 'programmeName', 'title', 'url', 'repositoryUrl', 'mergedOn', 'linesAdded', 'linesRemoved', 'technologies', 'mentorName', 'notes'],
  },
  achievements: {
    model: Achievement,
    dateField: 'dayKey',
    columns: ['dayKey', 'title', 'slug', 'category', 'featured', 'description', 'evidence', 'source', 'notes'],
  },
  projects: {
    model: Project,
    dateField: null,
    columns: ['name', 'slug', 'status', 'startedOn', 'completedOn', 'role', 'teamSize', 'summary', 'description', 'technologies', 'repoUrl', 'liveUrl', 'features', 'challenges', 'lessons'],
  },
  skills: {
    model: Skill,
    dateField: null,
    columns: ['name', 'slug', 'category', 'status', 'proficiency', 'startedOn', 'lastPracticedOn', 'resources', 'notes'],
  },
  learning: {
    model: LearningRecord,
    dateField: 'startedOn',
    columns: ['topic', 'slug', 'status', 'goal', 'startedOn', 'targetOn', 'completedOn', 'tags', 'notes'],
  },
  goals: {
    model: Goal,
    dateField: null,
    columns: ['title', 'slug', 'scope', 'status', 'targetValue', 'unit', 'startedOn', 'dueOn', 'completedOn', 'description'],
  },
};

const NAMES = Object.keys(COLLECTIONS);

function parseCollections(input) {
  if (input === undefined || input === null || input === '') return NAMES;
  const list = (Array.isArray(input) ? input : String(input).split(','))
    .map((name) => name.trim())
    .filter(Boolean);
  const unknown = list.filter((name) => !NAMES.includes(name));
  if (unknown.length) {
    throw ApiError.badRequest('UNKNOWN_COLLECTION', 'Unknown export collection: ' + unknown.join(', '), [
      { path: 'types', message: 'Use any of: ' + NAMES.join(', ') + '.' },
    ]);
  }
  return list.length ? list : NAMES;
}

function filterFor(name, userId, from, to) {
  const entry = COLLECTIONS[name];
  const filter = { userId, deletedAt: null };
  if (entry.dateField && from && to) {
    filter[entry.dateField] = { $gte: from, $lte: to };
  }
  return filter;
}

function sortFor(name) {
  const entry = COLLECTIONS[name];
  return entry.dateField ? { [entry.dateField]: 1, _id: 1 } : { _id: 1 };
}

// Everything a spreadsheet cell can hold, flattened predictably: dates as ISO, arrays
// joined, nested objects as JSON.
function cell(value) {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) {
    return value
      .map((item) => (item instanceof Date ? item.toISOString() : String(item)))
      .join('; ');
  }
  if (typeof value === 'object') {
    if (typeof value.toHexString === 'function') return value.toHexString();
    return JSON.stringify(value);
  }
  return String(value);
}

function csvValue(value) {
  const text = cell(value);
  if (/[",\n\r]/.test(text)) return '"' + text.replace(/"/g, '""') + '"';
  return text;
}

function writeChunk(res, chunk) {
  return new Promise((resolve, reject) => {
    if (res.writableEnded || res.destroyed) {
      resolve();
      return;
    }
    const flushed = res.write(chunk);
    if (flushed) {
      resolve();
      return;
    }
    res.once('drain', resolve);
    res.once('error', reject);
  });
}

function rangeFrom(query, timeZone) {
  const to = dateKey.assertDayKey(query.to || dateKey.todayKey(timeZone));
  const from = dateKey.assertDayKey(query.from || '2000-01-01');
  if (dateKey.daysBetween(from, to) < 0) {
    throw ApiError.badRequest('INVALID_RANGE', '`from` is after `to`.', [
      { path: 'from', message: 'Must be on or before `to`.' },
    ]);
  }
  return { from, to };
}

function describe(format, collections, from, to) {
  const single = collections.length === 1 ? collections[0] : null;
  const extension = format === 'csv' ? 'csv' : 'json';
  const filename = single
    ? 'shrine-' + single + '-' + from + '-to-' + to + '.' + extension
    : 'shrine-export-' + from + '-to-' + to + '.' + extension;
  return {
    format,
    filename,
    collections,
    from,
    to,
    columns: single ? COLLECTIONS[single].columns : null,
  };
}

// JSON is one envelope with a key per collection, streamed document by document, so a
// large account never builds the whole export in memory.
async function streamJson(res, userId, { collections, from, to }) {
  const exportedAt = new Date().toISOString();
  await writeChunk(
    res,
    '{"format":"json","exportedAt":' +
      JSON.stringify(exportedAt) +
      ',"from":' +
      JSON.stringify(from) +
      ',"to":' +
      JSON.stringify(to) +
      ',"collections":{'
  );

  for (let index = 0; index < collections.length; index += 1) {
    const name = collections[index];
    await writeChunk(res, (index === 0 ? '' : ',') + JSON.stringify(name) + ':[');
    const cursor = COLLECTIONS[name].model
      .find(filterFor(name, userId, from, to))
      .sort(sortFor(name))
      .lean()
      .cursor();
    let first = true;
    for await (const doc of cursor) {
      const payload = JSON.stringify(doc);
      await writeChunk(res, (first ? '' : ',') + payload);
      first = false;
      if (res.writableEnded || res.destroyed) return;
    }
    await writeChunk(res, ']');
  }

  await writeChunk(res, '}}');
  res.end();
}

// CSV flattens one collection at a time, with the column order sent in the headers.
async function streamCsv(res, userId, { collections, from, to }) {
  const name = collections[0];
  const columns = COLLECTIONS[name].columns;
  await writeChunk(res, columns.join(',') + '\n');

  const cursor = COLLECTIONS[name].model
    .find(filterFor(name, userId, from, to))
    .sort(sortFor(name))
    .lean()
    .cursor();

  for await (const doc of cursor) {
    const row = columns.map((column) => csvValue(doc[column])).join(',');
    await writeChunk(res, row + '\n');
    if (res.writableEnded || res.destroyed) return;
  }

  res.end();
}

// What the response will contain, worked out before a byte is written so the controller
// can set the filename and column headers first.
function plan({ format = 'json', types = null, from, to } = {}, timeZone = 'Asia/Kolkata') {
  const range = rangeFrom({ from, to }, timeZone);
  const collections = parseCollections(types);
  if (format === 'csv' && collections.length !== 1) {
    throw ApiError.badRequest('CSV_ONE_COLLECTION', 'CSV exports one collection at a time.', [
      { path: 'types', message: 'Pass exactly one of: ' + NAMES.join(', ') + '.' },
    ]);
  }
  return describe(format, collections, range.from, range.to);
}

async function stream(res, userId, plan_) {
  if (plan_.format === 'csv') {
    await streamCsv(res, userId, { collections: plan_.collections, from: plan_.from, to: plan_.to });
  } else {
    await streamJson(res, userId, { collections: plan_.collections, from: plan_.from, to: plan_.to });
  }
  return plan_;
}

module.exports = { COLLECTIONS, NAMES, parseCollections, cell, csvValue, describe, plan, stream };
