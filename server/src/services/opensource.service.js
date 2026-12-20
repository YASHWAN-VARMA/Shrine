'use strict';

const ApiError = require('../utils/ApiError');
const dateKey = require('../utils/dateKey');
const slugify = require('../utils/slug');
const repo = require('../repositories/opensource.repository');

// ---- programmes -------------------------------------------------------------

async function listProgrammes(userId) {
  const programmes = await repo.listProgrammes(userId);
  const withCounts = await Promise.all(
    programmes.map(async (programme) => ({
      ...programme.toJSON(),
      organisationCount: await repo.countOrganisationsForProgramme(userId, programme._id),
    }))
  );
  return withCounts;
}

async function createProgramme(userId, payload) {
  const slug = slugify(payload.name);
  const existing = await repo.findProgrammeBySlug(userId, slug);
  if (existing) throw ApiError.conflict('DUPLICATE', 'That programme already exists.');
  return repo.createProgramme({ ...payload, userId, slug });
}

async function getProgramme(userId, id) {
  const programme = await repo.findProgramme(userId, id);
  if (!programme) throw ApiError.notFound('Programme not found.');
  return programme;
}

async function updateProgramme(userId, id, changes) {
  await getProgramme(userId, id);
  const update = {};
  for (const key of ['name', 'url', 'cycle', 'status', 'applicationOpensOn', 'applicationClosesOn', 'notes']) {
    if (changes[key] !== undefined) update[key] = changes[key];
  }
  const updated = await repo.updateProgramme(userId, id, update);
  if (!updated) throw ApiError.notFound('Programme not found.');
  return updated;
}

// A programme with organisations is kept: the organisations are the history.
async function removeProgramme(userId, id) {
  await getProgramme(userId, id);
  const organisations = await repo.countOrganisationsForProgramme(userId, id);
  if (organisations > 0) {
    throw ApiError.conflict('HAS_CHILDREN', 'This programme has organisations. Remove them first.', {
      organisations,
    });
  }
  await repo.updateProgramme(userId, id, { deletedAt: new Date() });
  return { deleted: true };
}

// ---- organisations ----------------------------------------------------------

async function listOrganisations(userId, query = {}) {
  return repo.listOrganisations(userId, {
    programmeId: query.programmeId || null,
    status: query.status || null,
  });
}

async function createOrganisation(userId, payload) {
  const programme = await repo.findProgramme(userId, payload.programmeId);
  if (!programme) throw ApiError.notFound('Programme not found.');
  const slug = slugify(payload.name);
  const existing = await repo.findOrganisationBySlug(userId, programme._id, slug);
  if (existing) {
    throw ApiError.conflict('DUPLICATE', 'That organisation is already in this programme.');
  }
  return repo.createOrganisation({ ...payload, userId, slug });
}

async function getOrganisation(userId, id) {
  const organisation = await repo.findOrganisation(userId, id);
  if (!organisation) throw ApiError.notFound('Organisation not found.');
  return organisation;
}

async function updateOrganisation(userId, id, changes) {
  await getOrganisation(userId, id);
  const update = {};
  for (const key of [
    'name',
    'githubOrgUrl',
    'repositoryUrls',
    'technologies',
    'status',
    'appliedOn',
    'resultOn',
    'mentorContacts',
    'docsExplored',
    'notes',
  ]) {
    if (changes[key] !== undefined) update[key] = changes[key];
  }
  const updated = await repo.updateOrganisation(userId, id, update);
  if (!updated) throw ApiError.notFound('Organisation not found.');
  return updated;
}

async function removeOrganisation(userId, id) {
  await getOrganisation(userId, id);
  const contributions = await repo.countContributionsForOrganisation(userId, id);
  if (contributions > 0) {
    throw ApiError.conflict('HAS_CHILDREN', 'This organisation has contributions. Remove them first.', {
      contributions,
    });
  }
  await repo.updateOrganisation(userId, id, { deletedAt: new Date() });
  return { deleted: true };
}

// ---- contributions ----------------------------------------------------------

// The organisation and programme names are copied onto the contribution, so a later rename
// does not rewrite what was contributed to at the time.
async function createContribution(userId, timeZone, payload) {
  const organisation = await repo.findOrganisation(userId, payload.organisationId);
  if (!organisation) throw ApiError.notFound('Organisation not found.');
  const programme = await repo.findProgramme(userId, organisation.programmeId);

  const dayKey = dateKey.assertDayKey(payload.dayKey);

  if (payload.dedupeKey) {
    const existing = await repo.findContributionByDedupeKey(userId, payload.dedupeKey);
    if (existing) {
      throw ApiError.conflict('DUPLICATE', 'That contribution is already recorded.', {
        existingId: String(existing._id),
      });
    }
  }

  return repo.createContribution({
    userId,
    organisationId: organisation._id,
    organisationName: organisation.name,
    programmeName: programme ? programme.name : 'Unknown programme',
    kind: payload.kind,
    title: payload.title,
    url: payload.url || null,
    repositoryUrl: payload.repositoryUrl || null,
    dayKey,
    dayStart: dateKey.dayStartFor(dayKey, timeZone),
    mergedOn: payload.mergedOn || null,
    linesAdded: payload.linesAdded === undefined ? null : payload.linesAdded,
    linesRemoved: payload.linesRemoved === undefined ? null : payload.linesRemoved,
    technologies: payload.technologies || [],
    notes: payload.notes || null,
    mentorName: payload.mentorName || null,
    visibility: payload.visibility || 'private',
    shareSlug: payload.shareSlug || null,
    dedupeKey: payload.dedupeKey || undefined,
  });
}

async function listContributions(userId, query) {
  const from = dateKey.assertDayKey(query.from);
  const to = dateKey.assertDayKey(query.to);
  const { rows, nextCursor } = await repo.listContributions(userId, {
    organisationId: query.organisationId || null,
    programmeId: query.programmeId || null,
    kind: query.kind || null,
    fromKey: from,
    toKey: to,
    limit: query.limit || 50,
    cursor: query.cursor || null,
  });
  return { data: rows, meta: { limit: query.limit || 50, nextCursor, hasMore: Boolean(nextCursor) } };
}

async function getContribution(userId, id) {
  const contribution = await repo.findContribution(userId, id);
  if (!contribution) throw ApiError.notFound('Contribution not found.');
  return contribution;
}

async function updateContribution(userId, id, changes) {
  await getContribution(userId, id);
  const update = {};
  for (const key of [
    'kind',
    'title',
    'url',
    'repositoryUrl',
    'mergedOn',
    'linesAdded',
    'linesRemoved',
    'technologies',
    'notes',
    'mentorName',
    'visibility',
    'shareSlug',
  ]) {
    if (changes[key] !== undefined) update[key] = changes[key];
  }
  if (changes.dayKey !== undefined) {
    const dayKey = dateKey.assertDayKey(changes.dayKey);
    update.dayKey = dayKey;
    update.dayStart = dateKey.dayStartFor(dayKey, 'Asia/Kolkata');
  }
  const updated = await repo.updateContribution(userId, id, update);
  if (!updated) throw ApiError.notFound('Contribution not found.');
  return updated;
}

async function removeContribution(userId, id) {
  const removed = await repo.deleteContribution(userId, id);
  if (!removed) throw ApiError.notFound('Contribution not found.');
  return { deleted: true };
}

// ---- stats ------------------------------------------------------------------

async function stats(userId, { fromKey, toKey }) {
  const from = dateKey.assertDayKey(fromKey);
  const to = dateKey.assertDayKey(toKey);

  const [byKind, byProgramme, byOrganisation, mergedPerDay] = await Promise.all([
    repo.contributionsByKind(userId, from, to),
    repo.contributionsByProgramme(userId, from, to),
    repo.contributionsByOrganisation(userId, from, to),
    repo.mergedPerDay(userId, from, to),
  ]);

  const totals = byKind.reduce(
    (acc, row) => {
      acc.total += row.count;
      if (row._id === 'pr-merged') acc.merged += row.count;
      if (row._id === 'pr-opened') acc.opened += row.count;
      return acc;
    },
    { total: 0, merged: 0, opened: 0 }
  );

  return {
    from,
    to,
    totals,
    byKind: byKind.map((row) => ({ kind: row._id, count: row.count })),
    byProgramme: byProgramme.map((row) => ({ programme: row._id, count: row.count })),
    byOrganisation: byOrganisation.map((row) => ({
      organisation: row._id,
      count: row.count,
      merged: row.merged,
    })),
    mergedPerDay: mergedPerDay.map((row) => ({ dayKey: row._id, count: row.count })),
  };
}

module.exports = {
  listProgrammes,
  createProgramme,
  getProgramme,
  updateProgramme,
  removeProgramme,
  listOrganisations,
  createOrganisation,
  getOrganisation,
  updateOrganisation,
  removeOrganisation,
  createContribution,
  listContributions,
  getContribution,
  updateContribution,
  removeContribution,
  stats,
};
