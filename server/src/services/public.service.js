'use strict';

const { User, Skill, Project, Achievement, Contribution, ContestRecord } = require('../models');
const ApiError = require('../utils/ApiError');
const {
  publicProfile,
  publicSkill,
  publicProject,
  publicAchievement,
  publicContribution,
  publicMilestone,
} = require('../serializers/public');

// This instance has exactly one account, so the public surface is that account's
// published records. There is no user parameter to pass and no way to ask for someone
// else's: the scope is decided here, not by the request.
const PUBLISHED = { visibility: 'public', deletedAt: null };

async function owner() {
  const user = await User.findOne().sort({ createdAt: 1 }).lean();
  if (!user) throw ApiError.notFound('Nothing is published here yet.');
  return user;
}

async function profile() {
  const user = await owner();
  const userId = user._id;
  const [skills, projects, achievements, contributions, milestones] = await Promise.all([
    Skill.countDocuments({ userId, ...PUBLISHED }),
    Project.countDocuments({ userId, ...PUBLISHED }),
    Achievement.countDocuments({ userId, ...PUBLISHED }),
    Contribution.countDocuments({ userId, ...PUBLISHED }),
    ContestRecord.countDocuments({ userId, ...PUBLISHED }),
  ]);
  return publicProfile(user, { skills, projects, achievements, contributions, milestones });
}

async function skills() {
  const user = await owner();
  const docs = await Skill.find({ userId: user._id, ...PUBLISHED })
    .sort({ proficiency: -1, name: 1 })
    .lean();
  return docs.map(publicSkill);
}

async function projects() {
  const user = await owner();
  const docs = await Project.find({ userId: user._id, ...PUBLISHED })
    .sort({ startedOn: -1, name: 1 })
    .lean();
  return docs.map(publicProject);
}

async function project(slug) {
  const user = await owner();
  const doc = await Project.findOne({ userId: user._id, slug, ...PUBLISHED }).lean();
  if (!doc) throw ApiError.notFound('No published project with that slug.');
  return publicProject(doc);
}

async function achievements() {
  const user = await owner();
  const docs = await Achievement.find({ userId: user._id, ...PUBLISHED })
    .sort({ featured: -1, dayKey: -1 })
    .lean();
  return docs.map(publicAchievement);
}

async function contributions() {
  const user = await owner();
  const docs = await Contribution.find({ userId: user._id, ...PUBLISHED })
    .sort({ dayKey: -1 })
    .lean();
  return docs.map(publicContribution);
}

async function milestones() {
  const user = await owner();
  const docs = await ContestRecord.find({ userId: user._id, ...PUBLISHED, participated: true })
    .sort({ dayKey: -1 })
    .limit(50)
    .lean();
  return docs.map(publicMilestone);
}

// The landing page asks one question: what happened recently. The feed answers it from
// the same published records, each item carrying only the fields a card needs.
async function feed(limit) {
  const [projectItems, achievementItems, contributionItems, milestoneItems] = await Promise.all([
    projects(),
    achievements(),
    contributions(),
    milestones(),
  ]);

  const items = [
    ...projectItems.map((item) => ({
      type: 'project',
      slug: item.slug,
      title: item.name,
      summary: item.summary,
      dayKey: item.completedOn || item.startedOn || null,
      url: item.liveUrl || item.repoUrl || null,
    })),
    ...achievementItems.map((item) => ({
      type: 'achievement',
      slug: item.slug,
      title: item.title,
      summary: item.description || null,
      dayKey: item.dayKey,
      url: (item.evidence[0] && item.evidence[0].url) || null,
    })),
    ...contributionItems.map((item) => ({
      type: 'contribution',
      slug: null,
      title: item.title,
      summary: item.programme + ' - ' + item.organisation,
      dayKey: item.dayKey,
      url: item.url,
    })),
    ...milestoneItems.map((item) => ({
      type: 'milestone',
      slug: null,
      title: item.title,
      summary: item.platform,
      dayKey: item.dayKey,
      url: item.url,
    })),
  ];

  return items
    .filter((item) => Boolean(item.dayKey))
    .sort((a, b) => (a.dayKey < b.dayKey ? 1 : a.dayKey > b.dayKey ? -1 : 0))
    .slice(0, limit);
}

// One unlisted item, reached by its share slug only. It is deliberately not part of any
// list, is not cached, and is marked noindex: whoever holds the link can read it, and a
// search engine that finds the link will not index it.
async function shared(slug) {
  const user = await owner();
  const scope = { userId: user._id, shareSlug: slug, deletedAt: null };

  const projectDoc = await Project.findOne(scope).lean();
  if (projectDoc) return { type: 'project', item: publicProject(projectDoc) };

  const achievementDoc = await Achievement.findOne(scope).lean();
  if (achievementDoc) return { type: 'achievement', item: publicAchievement(achievementDoc) };

  const skillDoc = await Skill.findOne(scope).lean();
  if (skillDoc) return { type: 'skill', item: publicSkill(skillDoc) };

  const contributionDoc = await Contribution.findOne(scope).lean();
  if (contributionDoc) return { type: 'contribution', item: publicContribution(contributionDoc) };

  throw ApiError.notFound('No shared item with that slug.');
}

module.exports = { profile, skills, projects, project, achievements, contributions, milestones, feed, shared };
