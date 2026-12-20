'use strict';

const { OpenSourceProgramme, Organisation, Contribution } = require('../models');

class OpenSourceRepository {
  // ---- programmes -----------------------------------------------------------

  async createProgramme(data) {
    return OpenSourceProgramme.create(data);
  }

  async findProgramme(userId, id) {
    return OpenSourceProgramme.findOne({ _id: id, userId, deletedAt: null });
  }

  async findProgrammeBySlug(userId, slug) {
    return OpenSourceProgramme.findOne({ userId, slug, deletedAt: null });
  }

  async listProgrammes(userId) {
    return OpenSourceProgramme.find({ userId, deletedAt: null }).sort({ name: 1 });
  }

  async updateProgramme(userId, id, changes) {
    return OpenSourceProgramme.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: changes },
      { new: true, runValidators: true }
    );
  }

  async countOrganisationsForProgramme(userId, programmeId) {
    return Organisation.countDocuments({ userId, programmeId, deletedAt: null });
  }

  // ---- organisations --------------------------------------------------------

  async createOrganisation(data) {
    return Organisation.create(data);
  }

  async findOrganisation(userId, id) {
    return Organisation.findOne({ _id: id, userId, deletedAt: null });
  }

  async findOrganisationBySlug(userId, programmeId, slug) {
    return Organisation.findOne({ userId, programmeId, slug, deletedAt: null });
  }

  async listOrganisations(userId, { programmeId = null, status = null } = {}) {
    const filter = { userId, deletedAt: null };
    if (programmeId) filter.programmeId = programmeId;
    if (status) filter.status = status;
    return Organisation.find(filter).sort({ name: 1 });
  }

  async updateOrganisation(userId, id, changes) {
    return Organisation.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: changes },
      { new: true, runValidators: true }
    );
  }

  async countContributionsForOrganisation(userId, organisationId) {
    return Contribution.countDocuments({ userId, organisationId, deletedAt: null });
  }

  // ---- contributions --------------------------------------------------------

  async createContribution(data) {
    return Contribution.create(data);
  }

  async findContribution(userId, id) {
    return Contribution.findOne({ _id: id, userId, deletedAt: null });
  }

  async findContributionByDedupeKey(userId, dedupeKey) {
    return Contribution.findOne({ userId, dedupeKey, deletedAt: null });
  }

  async listContributions(userId, { organisationId = null, programmeId = null, kind = null, fromKey, toKey, limit = 50, cursor = null }) {
    const filter = { userId, deletedAt: null, dayKey: { $gte: fromKey, $lte: toKey } };
    if (organisationId) filter.organisationId = organisationId;
    if (kind) filter.kind = kind;
    if (cursor) filter.dayKey = { $lt: cursor };

    let organisationIds = null;
    if (programmeId) {
      const orgs = await Organisation.find({ userId, programmeId, deletedAt: null }).select('_id').lean();
      organisationIds = orgs.map((org) => org._id);
      filter.organisationId = { $in: organisationIds };
    }

    const rows = await Contribution.find(filter).sort({ dayKey: -1, createdAt: -1 }).limit(limit + 1);
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    return { rows: page, nextCursor: hasMore ? page[page.length - 1].dayKey : null };
  }

  async updateContribution(userId, id, changes) {
    return Contribution.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: changes },
      { new: true, runValidators: true }
    );
  }

  async deleteContribution(userId, id) {
    return Contribution.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: { deletedAt: new Date() } },
      { new: true }
    );
  }

  // ---- stats ----------------------------------------------------------------

  async contributionsByKind(userId, fromKey, toKey) {
    return Contribution.aggregate([
      { $match: { userId, deletedAt: null, dayKey: { $gte: fromKey, $lte: toKey } } },
      { $group: { _id: '$kind', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]);
  }

  async contributionsByProgramme(userId, fromKey, toKey) {
    return Contribution.aggregate([
      { $match: { userId, deletedAt: null, dayKey: { $gte: fromKey, $lte: toKey } } },
      { $group: { _id: '$programmeName', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]);
  }

  async contributionsByOrganisation(userId, fromKey, toKey) {
    return Contribution.aggregate([
      { $match: { userId, deletedAt: null, dayKey: { $gte: fromKey, $lte: toKey } } },
      { $group: { _id: '$organisationName', count: { $sum: 1 }, merged: { $sum: { $cond: [{ $eq: ['$kind', 'pr-merged'] }, 1, 0] } } } },
      { $sort: { count: -1 } },
      { $limit: 50 },
    ]);
  }

  async mergedPerDay(userId, fromKey, toKey) {
    return Contribution.aggregate([
      { $match: { userId, deletedAt: null, kind: 'pr-merged', dayKey: { $gte: fromKey, $lte: toKey } } },
      { $group: { _id: '$dayKey', count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]);
  }
}

module.exports = new OpenSourceRepository();
