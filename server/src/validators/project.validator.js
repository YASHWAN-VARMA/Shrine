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

const PROJECT_STATUSES = ['ongoing', 'completed', 'paused', 'abandoned', 'archived'];

const projectBody = z
  .object({
    name: z.string().trim().min(1).max(120),
    summary: z.string().trim().min(1).max(200),
    description: z.string().max(20000).nullable().optional(),
    repoUrl: z.string().trim().url().max(2000).nullable().optional(),
    liveUrl: z.string().trim().url().max(2000).nullable().optional(),
    technologies: z.array(z.string().trim().min(1).max(40)).max(30).optional(),
    startedOn: dayKey.nullable().optional(),
    completedOn: dayKey.nullable().optional(),
    status: z.enum(PROJECT_STATUSES).optional(),
    statusNote: z.string().trim().max(500).nullable().optional(),
    features: z.array(z.string().trim().min(1).max(300)).max(50).optional(),
    challenges: z.array(z.string().trim().min(1).max(300)).max(50).optional(),
    lessons: z.array(z.string().trim().min(1).max(300)).max(50).optional(),
    media: z.array(evidence).max(20).optional(),
    role: z.string().trim().max(120).nullable().optional(),
    teamSize: z.number().int().min(1).max(500).optional(),
    visibility: z.enum(['private', 'unlisted', 'public']).optional(),
    shareSlug: z.string().trim().max(80).nullable().optional(),
  })
  .strict();

const projectPatch = projectBody.partial().strict();

const projectQuery = z
  .object({
    status: z.enum(PROJECT_STATUSES).optional(),
    technology: z.string().trim().max(40).optional(),
    visibility: z.enum(['private', 'unlisted', 'public']).optional(),
  })
  .strict();

module.exports = { id, PROJECT_STATUSES, projectBody, projectPatch, projectQuery };
