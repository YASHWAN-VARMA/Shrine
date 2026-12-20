'use strict';

const {
  DailyLog,
  HabitEntry,
  CompetitiveProgrammingRecord,
  ContestRecord,
  Contribution,
  Achievement,
  Project,
  Skill,
  SkillMilestone,
  LearningRecord,
} = require('../models');

// Cross-collection reads for search and the timeline. These are the only queries in the
// app that touch several collections at once, so they live here rather than in the
// per-module repositories.
class SearchRepository {
  // A case-insensitive substring match on the fields a person would search by. Every
  // query is bounded by userId and a day range, and capped, so a bad pattern cannot scan
  // the database.
  async searchDailyLogs(userId, { pattern, fromKey, toKey, limit }) {
    return DailyLog.find({
      userId,
      deletedAt: null,
      dayKey: { $gte: fromKey, $lte: toKey },
      $or: [{ title: pattern }, { description: pattern }, { notes: pattern }, { tags: pattern }],
    })
      .sort({ dayKey: -1 })
      .limit(limit)
      .lean();
  }

  async searchHabitEntries(userId, { pattern, fromKey, toKey, limit }) {
    return HabitEntry.find({
      userId,
      deletedAt: null,
      dayKey: { $gte: fromKey, $lte: toKey },
      $or: [{ habitName: pattern }, { note: pattern }],
    })
      .sort({ dayKey: -1 })
      .limit(limit)
      .lean();
  }

  async searchProblems(userId, { pattern, fromKey, toKey, limit }) {
    return CompetitiveProgrammingRecord.find({
      userId,
      deletedAt: null,
      solvedOn: { $gte: fromKey, $lte: toKey },
      $or: [{ problemName: pattern }, { topics: pattern }, { notes: pattern }],
    })
      .sort({ solvedOn: -1 })
      .limit(limit)
      .lean();
  }

  async searchContests(userId, { pattern, fromKey, toKey, limit }) {
    return ContestRecord.find({
      userId,
      deletedAt: null,
      dayKey: { $gte: fromKey, $lte: toKey },
      $or: [{ name: pattern }, { notes: pattern }],
    })
      .sort({ dayKey: -1 })
      .limit(limit)
      .lean();
  }

  async searchContributions(userId, { pattern, fromKey, toKey, limit }) {
    return Contribution.find({
      userId,
      deletedAt: null,
      dayKey: { $gte: fromKey, $lte: toKey },
      $or: [{ title: pattern }, { notes: pattern }, { organisationName: pattern }],
    })
      .sort({ dayKey: -1 })
      .limit(limit)
      .lean();
  }

  async searchAchievements(userId, { pattern, fromKey, toKey, limit }) {
    return Achievement.find({
      userId,
      deletedAt: null,
      dayKey: { $gte: fromKey, $lte: toKey },
      $or: [{ title: pattern }, { description: pattern }, { notes: pattern }],
    })
      .sort({ dayKey: -1 })
      .limit(limit)
      .lean();
  }

  async searchProjects(userId, { pattern, limit }) {
    return Project.find({
      userId,
      deletedAt: null,
      $or: [{ name: pattern }, { summary: pattern }, { description: pattern }, { technologies: pattern }],
    })
      .sort({ startedOn: -1 })
      .limit(limit)
      .lean();
  }

  async searchSkills(userId, { pattern, limit }) {
    return Skill.find({
      userId,
      deletedAt: null,
      $or: [{ name: pattern }, { notes: pattern }, { category: pattern }],
    })
      .sort({ name: 1 })
      .limit(limit)
      .lean();
  }

  async searchLearning(userId, { pattern, limit }) {
    return LearningRecord.find({
      userId,
      deletedAt: null,
      $or: [{ topic: pattern }, { notes: pattern }, { goal: pattern }, { tags: pattern }],
    })
      .sort({ startedOn: -1 })
      .limit(limit)
      .lean();
  }

  // ---- timeline -------------------------------------------------------------

  async timelineSlices(userId, { fromKey, toKey, before, limit }) {
    const dayFilter = (field) => {
      const filter = { [field]: { $gte: fromKey, $lte: toKey } };
      if (before) filter[field] = { $gte: fromKey, $lt: before };
      return filter;
    };

    const [logs, entries, problems, contests, contributions, achievements, projects, skills, milestones, learning] =
      await Promise.all([
        DailyLog.find({ userId, deletedAt: null, ...dayFilter('dayKey') })
          .select('dayKey title mood tags')
          .sort({ dayKey: -1 })
          .limit(limit)
          .lean(),
        HabitEntry.find({ userId, deletedAt: null, ...dayFilter('dayKey') })
          .select('dayKey habitName status value unit')
          .sort({ dayKey: -1 })
          .limit(limit)
          .lean(),
        CompetitiveProgrammingRecord.find({ userId, deletedAt: null, ...dayFilter('solvedOn') })
          .select('solvedOn problemName difficulty platformName problemUrl')
          .sort({ solvedOn: -1 })
          .limit(limit)
          .lean(),
        ContestRecord.find({ userId, deletedAt: null, ...dayFilter('dayKey') })
          .select('dayKey name platformName rank ratingDelta')
          .sort({ dayKey: -1 })
          .limit(limit)
          .lean(),
        Contribution.find({ userId, deletedAt: null, ...dayFilter('dayKey') })
          .select('dayKey kind title organisationName url')
          .sort({ dayKey: -1 })
          .limit(limit)
          .lean(),
        Achievement.find({ userId, deletedAt: null, ...dayFilter('dayKey') })
          .select('dayKey title category visibility')
          .sort({ dayKey: -1 })
          .limit(limit)
          .lean(),
        Project.find({ userId, deletedAt: null })
          .select('name startedOn completedOn status')
          .sort({ startedOn: -1 })
          .limit(limit)
          .lean(),
        Skill.find({ userId, deletedAt: null })
          .select('name status statusHistory updatedAt')
          .limit(limit)
          .lean(),
        SkillMilestone.find({ userId, deletedAt: null, ...dayFilter('dayKey') })
          .select('dayKey title')
          .sort({ dayKey: -1 })
          .limit(limit)
          .lean(),
        LearningRecord.find({ userId, deletedAt: null })
          .select('topic status startedOn completedOn')
          .limit(limit)
          .lean(),
      ]);

    return {
      logs,
      entries,
      problems,
      contests,
      contributions,
      achievements,
      projects,
      skills,
      milestones,
      learning,
    };
  }
}

module.exports = new SearchRepository();
