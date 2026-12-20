'use strict';

// Seeds the platform registry with the sites named in the spec, each with the fields
// that belong to it. Definitions only: no activity, no counts, nothing that would look
// like a real record. Safe to run more than once; existing platforms are left alone.
const { connect, disconnect } = require('../config/db');
const logger = require('../config/logger');
const platformRepository = require('../repositories/platform.repository');
const platformService = require('../services/platform.service');

const CATALOG = [
  {
    name: 'LeetCode',
    slug: 'leetcode',
    kind: 'competitive',
    module: 'cp',
    url: 'https://leetcode.com',
    activityTypes: [
      { key: 'problems-solved', label: 'Problems solved', valueType: 'number', required: true },
      { key: 'problem-name', label: 'Problem name', valueType: 'text' },
      {
        key: 'difficulty',
        label: 'Difficulty',
        valueType: 'enum',
        options: ['easy', 'medium', 'hard'],
      },
      { key: 'topic', label: 'Topic', valueType: 'text' },
      { key: 'problem-url', label: 'Problem URL', valueType: 'url' },
    ],
  },
  {
    name: 'CodeChef',
    slug: 'codechef',
    kind: 'competitive',
    module: 'cp',
    url: 'https://www.codechef.com',
    activityTypes: [
      { key: 'contests-attended', label: 'Contests attended', valueType: 'number' },
      { key: 'contest-name', label: 'Contest name', valueType: 'text' },
      { key: 'contest-date', label: 'Contest date', valueType: 'date' },
      { key: 'rating-before', label: 'Rating before', valueType: 'number' },
      { key: 'rating-after', label: 'Rating after', valueType: 'number' },
      { key: 'performance', label: 'Performance', valueType: 'text' },
    ],
  },
  {
    name: 'Codeforces',
    slug: 'codeforces',
    kind: 'competitive',
    module: 'cp',
    url: 'https://codeforces.com',
    activityTypes: [
      { key: 'problems-solved', label: 'Problems solved', valueType: 'number' },
      { key: 'contests-attended', label: 'Contests attended', valueType: 'number' },
      { key: 'rating-changes', label: 'Rating changes', valueType: 'number' },
      { key: 'problem-links', label: 'Problem links', valueType: 'url' },
    ],
  },
  {
    name: 'GitHub',
    slug: 'github',
    kind: 'developer',
    module: 'github',
    url: 'https://github.com',
    activityTypes: [
      { key: 'repos-explored', label: 'Repositories explored', valueType: 'number' },
      { key: 'commits', label: 'Commits', valueType: 'number' },
      { key: 'prs-submitted', label: 'Pull requests submitted', valueType: 'number' },
      { key: 'prs-merged', label: 'Pull requests merged', valueType: 'number' },
      { key: 'issues-opened', label: 'Issues opened', valueType: 'number' },
      { key: 'issues-resolved', label: 'Issues resolved', valueType: 'number' },
      { key: 'repo-links', label: 'Repository links', valueType: 'url' },
    ],
  },
];

async function main() {
  const userId = process.argv[2];
  if (!userId) {
    console.error('Usage: node src/scripts/seed-catalog.js <userId>');
    process.exit(1);
  }

  await connect();
  let created = 0;

  for (const entry of CATALOG) {
    const existing = await platformRepository.findBySlug(userId, entry.slug);
    if (existing) {
      logger.info({ slug: entry.slug }, 'platform already present');
      continue;
    }
    await platformService.createPlatform(userId, entry);
    created += 1;
    logger.info({ slug: entry.slug }, 'platform created');
  }

  console.log('Seeded ' + created + ' platform(s); ' + (CATALOG.length - created) + ' already existed.');
  await disconnect();
}

main().catch(async (error) => {
  console.error(error.message);
  await disconnect().catch(() => {});
  process.exit(1);
});
