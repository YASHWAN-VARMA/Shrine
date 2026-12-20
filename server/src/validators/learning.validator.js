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

const LEARNING_STATUSES = ['queued', 'learning', 'paused', 'completed', 'dropped'];

const createLearningBody = z
  .object({
    topic: z.string().trim().min(1).max(120),
    status: z.enum(LEARNING_STATUSES).optional(),
    skillIds: z.array(id).max(20).optional(),
    goal: z.string().trim().max(1000).nullable().optional(),
    startedOn: dayKey.nullable().optional(),
    targetOn: dayKey.nullable().optional(),
    completedOn: dayKey.nullable().optional(),
    resources: z.array(evidence).max(50).optional(),
    notes: z.string().max(20000).nullable().optional(),
    tags: z.array(z.string().trim().toLowerCase().min(1).max(40)).max(20).optional(),
    visibility: z.enum(['private', 'unlisted', 'public']).optional(),
    shareSlug: z.string().trim().max(80).nullable().optional(),
  })
  .strict();

// `status` is allowed here and treated as a status change, not an overwrite.
const updateLearningBody = createLearningBody
  .extend({ statusNote: z.string().trim().max(500).nullable().optional() })
  .partial()
  .strict();

const statusBody = z
  .object({
    status: z.enum(LEARNING_STATUSES),
    note: z.string().trim().max(500).nullable().optional(),
  })
  .strict();

const milestoneBody = z
  .object({
    title: z.string().trim().min(1).max(160),
    dayKey,
    note: z.string().trim().max(1000).nullable().optional(),
    evidenceUrl: z.string().trim().url().max(2000).nullable().optional(),
  })
  .strict();

const milestonePatch = milestoneBody.partial().strict();

const listQuery = z
  .object({
    status: z.enum(LEARNING_STATUSES).optional(),
    skillId: id.optional(),
  })
  .strict();

module.exports = {
  id,
  LEARNING_STATUSES,
  createLearningBody,
  updateLearningBody,
  statusBody,
  milestoneBody,
  milestonePatch,
  listQuery,
};
