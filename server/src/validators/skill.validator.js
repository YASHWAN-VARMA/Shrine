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

const SKILL_STATUSES = ['interested', 'learning', 'practicing', 'familiar', 'proficient', 'advanced'];
const CATEGORIES = ['language', 'frontend', 'backend', 'database', 'ai-ml', 'cs-fundamentals', 'tooling', 'other'];

// `status` is intentionally absent: a status change must go through /status so the
// history cannot be bypassed.
const createSkillBody = z
  .object({
    name: z.string().trim().min(1).max(80),
    category: z.enum(CATEGORIES).optional(),
    proficiency: z.number().int().min(0).max(5).optional(),
    startedOn: dayKey.nullable().optional(),
    lastPracticedOn: dayKey.nullable().optional(),
    resources: z.array(evidence).max(50).optional(),
    notes: z.string().max(10000).nullable().optional(),
    relatedProjectIds: z.array(id).max(50).optional(),
    relatedContributionIds: z.array(id).max(50).optional(),
    relatedLearningIds: z.array(id).max(50).optional(),
    evidence: z.array(evidence).max(50).optional(),
    visibility: z.enum(['private', 'unlisted', 'public']).optional(),
    shareSlug: z.string().trim().max(80).nullable().optional(),
  })
  .strict();

const updateSkillBody = createSkillBody.partial().strict();

const statusBody = z
  .object({
    status: z.enum(SKILL_STATUSES),
    note: z.string().trim().max(500).nullable().optional(),
    evidenceUrl: z.string().trim().url().max(2000).nullable().optional(),
  })
  .strict();

const milestoneBody = z
  .object({
    title: z.string().trim().min(1).max(160),
    description: z.string().max(2000).nullable().optional(),
    dayKey,
    evidenceUrl: z.string().trim().url().max(2000).nullable().optional(),
    relatedProjectId: id.nullable().optional(),
  })
  .strict();

const milestonePatch = milestoneBody.partial().strict();

const listQuery = z
  .object({
    category: z.enum(CATEGORIES).optional(),
    status: z.enum(SKILL_STATUSES).optional(),
    visibility: z.enum(['private', 'unlisted', 'public']).optional(),
  })
  .strict();

module.exports = {
  id,
  dayKey,
  SKILL_STATUSES,
  CATEGORIES,
  createSkillBody,
  updateSkillBody,
  statusBody,
  milestoneBody,
  milestonePatch,
  listQuery,
};
