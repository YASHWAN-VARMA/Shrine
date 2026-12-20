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
  'skillMilestone',
  'project',
  'skill',
];

function parseTypes(input) {
  if (input === undefined || input === null || input === '') return TYPES;
  const list = (Array.isArray(input) ? input : String(input).split(','))
    .map((type) => type.trim())
    .filter(Boolean);
  const unknown = list.filter((type) => !TYPES.includes(type));
  if (unknown.length) {
    throw ApiError.badRequest('UNKNOWN_TYPE', 'Unknown timeline type: ' + unknown.join(', '), [
      { path: 'types', message: 'Use any of: ' + TYPES.join(', ') + '.' },
    ]);
  }
  return list.length ? list : TYPES;
}

function sortKeyOf(event) {
  return [event.dayKey, event.entityType, String(event.entityId), event.kind].join('~');
}

// One ordered list of what happened, assembled from the records themselves rather than
// from a separate event log, so the timeline can never disagree with the data it shows.
// Paging is a cursor over (dayKey, entityType, entityId, kind): stable, and no row is
// returned twice.
async function timeline(userId, timeZone, { fromKey, toKey, before = null, limit = 50, types = null }) {
  const today = dateKey.todayKey(timeZone);
  const to = dateKey.assertDayKey(toKey || today);
  const from = dateKey.assertDayKey(fromKey || dateKey.addDays(to, -30));
  if (dateKey.daysBetween(from, to) < 0) {
    throw ApiError.badRequest('INVALID_RANGE', '`from` is after `to`.', [
      { path: 'from', message: 'Must be on or before `to`.' },
    ]);
  }

  const wanted = parseTypes(types);
  const pageLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const sliceLimit = 200;

  const slices = await searchRepository.timelineSlices(userId, {
    fromKey: from,
    toKey: to,
    before: null,
    limit: sliceLimit,
  });

  const events = [];
  const add = (event) => {
    if (wanted.includes(event.entityType)) events.push(event);
  };

  for (const log of slices.logs) {
    add({
      entityType: 'dailyLog',
      entityId: log._id,
      kind: 'journal',
      title: log.title || 'Journal entry',
      summary: log.mood ? 'mood ' + log.mood + '/5' : null,
      dayKey: log.dayKey,
    });
  }

  for (const entry of slices.entries) {
    if (entry.status !== 'completed') continue;
    add({
      entityType: 'habitEntry',
      entityId: entry._id,
      kind: 'habit',
      title: entry.habitName,
      summary:
        entry.value === null || entry.value === undefined
          ? null
          : entry.value + (entry.unit ? ' ' + entry.unit : ''),
      dayKey: entry.dayKey,
    });
  }

  for (const problem of slices.problems) {
    add({
      entityType: 'problem',
      entityId: problem._id,
      kind: 'problem',
      title: problem.problemName,
      summary: [problem.platformName, problem.difficulty].filter(Boolean).join(' · '),
      dayKey: problem.solvedOn,
      link: problem.problemUrl || null,
    });
  }

  for (const contest of slices.contests) {
    add({
      entityType: 'contest',
      entityId: contest._id,
      kind: 'contest',
      title: contest.name,
      summary: [contest.platformName, contest.ratingDelta ? (contest.ratingDelta > 0 ? '+' : '') + contest.ratingDelta : null]
        .filter(Boolean)
        .join(' · '),
      dayKey: contest.dayKey,
    });
  }

  for (const contribution of slices.contributions) {
    add({
      entityType: 'contribution',
      entityId: contribution._id,
      kind: 'contribution',
      title: contribution.title,
      summary: contribution.kind + ' · ' + contribution.organisationName,
      dayKey: contribution.dayKey,
      link: contribution.url || null,
    });
  }

  for (const achievement of slices.achievements) {
    add({
      entityType: 'achievement',
      entityId: achievement._id,
      kind: 'achievement',
      title: achievement.title,
      summary: achievement.category,
      dayKey: achievement.dayKey,
    });
  }

  for (const milestone of slices.milestones) {
    add({
      entityType: 'skillMilestone',
      entityId: milestone._id,
      kind: 'milestone',
      title: milestone.title,
      summary: null,
      dayKey: milestone.dayKey,
    });
  }

  for (const project of slices.projects) {
    if (project.startedOn) {
      add({
        entityType: 'project',
        entityId: project._id,
        kind: 'project-started',
        title: 'Started ' + project.name,
        summary: project.status,
        dayKey: project.startedOn,
      });
    }
    if (project.completedOn) {
      add({
        entityType: 'project',
        entityId: project._id,
        kind: 'project-completed',
        title: 'Completed ' + project.name,
        summary: null,
        dayKey: project.completedOn,
      });
    }
  }

  // A skill status change is dated by the instant it happened, so its day is derived in
  // the user's timezone rather than stored.
  for (const skill of slices.skills) {
    for (const change of skill.statusHistory || []) {
      if (!change.changedAt) continue;
      const dayKey = dateKey.dayKeyFor(new Date(change.changedAt), timeZone);
      if (dayKey < from || dayKey > to) continue;
      add({
        entityType: 'skill',
        entityId: skill._id,
        kind: 'skill-status',
        title: skill.name + ' → ' + change.to,
        summary: change.note || null,
        dayKey,
      });
    }
  }

  events.sort((left, right) => {
    const a = sortKeyOf(left);
    const b = sortKeyOf(right);
    if (a === b) return 0;
    return a < b ? 1 : -1;
  });

  const cursor = before ? String(before) : null;
  const remaining = cursor ? events.filter((event) => sortKeyOf(event) < cursor) : events;
  const page = remaining.slice(0, pageLimit);
  const nextCursor = remaining.length > pageLimit ? sortKeyOf(page[page.length - 1]) : null;

  return {
    data: page,
    meta: {
      from,
      to,
      types: wanted,
      limit: pageLimit,
      nextCursor,
      hasMore: Boolean(nextCursor),
    },
  };
}

module.exports = { TYPES, parseTypes, timeline };
