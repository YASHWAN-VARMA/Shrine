'use strict';

const { z } = require('zod');

const dayKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD.');
const id = z.string().regex(/^[a-f\d]{24}$/i, 'Not a valid id.');

const evidence = z
  .object({
    label: z.string().trim().min(1).max(120),
    url: z.string().trim().url().max(2000),
    kind: z.enum(['link', 'repo', 'certificate', 'document', 'other']).optional(),
  })
  .strict();

const CATEGORIES = ['competitive', 'opensource', 'project', 'learning', 'skill', 'award', 'other'];

const achievementBody = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().max(5000).nullable().optional(),
    dayKey,
    category: z.enum(CATEGORIES).optional(),
    platformId: id.nullable().optional(),
    projectId: id.nullable().optional(),
    contributionId: id.nullable().optional(),
    evidence: z.array(evidence).max(20).optional(),
    featured: z.boolean().optional(),
    notes: z.string().max(5000).nullable().optional(),
    visibility: z.enum(['private', 'unlisted', 'public']).optional(),
    shareSlug: z.string().trim().max(80).nullable().optional(),
  })
  .strict();

const achievementPatch = achievementBody.partial().strict();

const visibilityBody = z
  .object({
    visibility: z.enum(['private', 'unlisted', 'public']),
    shareSlug: z.string().trim().max(80).nullable().optional(),
  })
  .strict();

const suggestionBody = z
  .object({
    ruleKey: z.string().trim().min(1).max(120),
    description: z.string().max(5000).nullable().optional(),
    notes: z.string().max(5000).nullable().optional(),
    evidence: z.array(evidence).max(20).optional(),
  })
  .strict();

const listQuery = z
  .object({
    category: z.enum(CATEGORIES).optional(),
    visibility: z.enum(['private', 'unlisted', 'public']).optional(),
    from: dayKey.optional(),
    to: dayKey.optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
    cursor: dayKey.optional(),
  })
  .strict();

module.exports = {
  id,
  CATEGORIES,
  achievementBody,
  achievementPatch,
  visibilityBody,
  suggestionBody,
  listQuery,
};
