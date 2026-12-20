'use strict';

const dateKey = require('../utils/dateKey');
const ApiError = require('../utils/ApiError');
const searchRepository = require('../repositories/search.repository');

const TYPES = [
  'dailyLog',
  'habitEntry',
  'problem',
  'contest',
  'contribution',
  'achievement',
  'project',
  'skill',
  'learning',
];

// A literal substring match, escaped so a user's regex characters stay literal.
function patternFor(term) {
  const escaped = String(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(escaped, 'i');
}

function parseTypes(input) {
  if (input === undefined || input === null || input === '') return TYPES;
  const list = (Array.isArray(input) ? input : String(input).split(','))
    .map((type) => type.trim())
    .filter(Boolean);
  const unknown = list.filter((type) => !TYPES.includes(type));
  if (unknown.length) {
    throw ApiError.badRequest('UNKNOWN_TYPE', 'Unknown search type: ' + unknown.join(', '), [
      { path: 'types', message: 'Use any of: ' + TYPES.join(', ') + '.' },
    ]);
  }
  return list.length ? list : TYPES;
}

// One shape for every result, so a client can render a mixed list without knowing which
// collection a row came from.
function toResult(type, row) {
  switch (type) {
    case 'dailyLog':
      return {
        entityType: type,
        entityId: row._id,
        title: row.title || 'Journal entry',
        summary: row.description ? String(row.description).slice(0, 160) : null,
        dayKey: row.dayKey,
        tags: row.tags || [],
      };
    case 'habitEntry':
      return {
        entityType: type,
        entityId: row._id,
        title: row.habitName + ' on ' + row.dayKey,
        summary: row.status + (row.note ? ': ' + row.note : ''),
        dayKey: row.dayKey,
      };
    case 'problem':
      return {
        entityType: type,
        entityId: row._id,
        title: row.problemName,
        summary: [row.platformName, row.difficulty].filter(Boolean).join(' · '),
        dayKey: row.solvedOn,
        link: row.problemUrl || null,
      };
    case 'contest':
      return {
        entityType: type,
        entityId: row._id,
        title: row.name,
        summary: row.platformName + (row.rank ? ' · rank ' + row.rank : ''),
        dayKey: row.dayKey,
      };
    case 'contribution':
      return {
        entityType: type,
        entityId: row._id,
        title: row.title,
        summary: row.kind + ' · ' + row.organisationName,
        dayKey: row.dayKey,
        link: row.url || null,
      };
    case 'achievement':
      return {
        entityType: type,
        entityId: row._id,
        title: row.title,
        summary: row.category,
        dayKey: row.dayKey,
      };
    case 'project':
      return {
        entityType: type,
        entityId: row._id,
        title: row.name,
        summary: row.summary,
        dayKey: row.startedOn || null,
      };
    case 'skill':
      return {
        entityType: type,
        entityId: row._id,
        title: row.name,
        summary: row.category + ' · ' + row.status,
        dayKey: row.lastPracticedOn || null,
      };
    case 'learning':
      return {
        entityType: type,
        entityId: row._id,
        title: row.topic,
        summary: row.status,
        dayKey: row.startedOn || null,
      };
    default:
      return null;
  }
}

function sortKeyOf(result) {
  return [result.dayKey || '', result.entityType, String(result.entityId)].join('~');
}

// Cross-collection search. Each collection is queried with the same escaped pattern,
// bounded by the day range and capped, then the results are merged into one ordered list
// and paged with an opaque cursor built from (dayKey, entityType, entityId).
async function search(userId, query) {
  const term = String(query.q || '').trim();
  const types = parseTypes(query.types);
  const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
  const to = dateKey.assertDayKey(query.to || dateKey.todayKey(query.timeZone || 'Asia/Kolkata'));
  const from = dateKey.assertDayKey(query.from || '2000-01-01');
  if (dateKey.daysBetween(from, to) < 0) {
    throw ApiError.badRequest('INVALID_RANGE', '`from` is after `to`.', [
      { path: 'from', message: 'Must be on or before `to`.' },
    ]);
  }

  if (!term) {
    return { data: [], meta: { term, types, limit, from, to, nextCursor: null, hasMore: false } };
  }

  const pattern = patternFor(term);
  const perCollection = Math.min(limit * 3, 150);
  const args = { pattern, fromKey: from, toKey: to, limit: perCollection };

  const runners = {
    dailyLog: () => searchRepository.searchDailyLogs(userId, args),
    habitEntry: () => searchRepository.searchHabitEntries(userId, args),
    problem: () => searchRepository.searchProblems(userId, args),
    contest: () => searchRepository.searchContests(userId, args),
    contribution: () => searchRepository.searchContributions(userId, args),
    achievement: () => searchRepository.searchAchievements(userId, args),
    project: () => searchRepository.searchProjects(userId, { pattern, limit: perCollection }),
    skill: () => searchRepository.searchSkills(userId, { pattern, limit: perCollection }),
    learning: () => searchRepository.searchLearning(userId, { pattern, limit: perCollection }),
  };

  const slices = await Promise.all(types.map((type) => runners[type]()));

  const results = [];
  slices.forEach((rows, index) => {
    const type = types[index];
    for (const row of rows) {
      const result = toResult(type, row);
      if (!result) continue;
      // Collections with no day of their own are still bounded by the requested range,
      // using the closest date they do have.
      if (result.dayKey && (result.dayKey < from || result.dayKey > to)) continue;
      results.push(result);
    }
  });

  results.sort((left, right) => {
    const a = sortKeyOf(left);
    const b = sortKeyOf(right);
    if (a === b) return 0;
    return a < b ? 1 : -1;
  });

  const cursor = query.cursor ? String(query.cursor) : null;
  const remaining = cursor ? results.filter((result) => sortKeyOf(result) < cursor) : results;
  const page = remaining.slice(0, limit);
  const nextCursor = remaining.length > limit ? sortKeyOf(page[page.length - 1]) : null;

  return {
    data: page,
    meta: { term, types, limit, from, to, nextCursor, hasMore: Boolean(nextCursor) },
  };
}

module.exports = { TYPES, patternFor, parseTypes, search };
