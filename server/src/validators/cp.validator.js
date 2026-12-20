'use strict';

const { z } = require('zod');

const dayKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD.');
const id = z.string().regex(/^[a-f\d]{24}$/i, 'Not a valid id.');

const problemBody = z
  .object({
    platformId: id,
    problemName: z.string().trim().min(1).max(200),
    problemUrl: z.string().trim().url().max(2000).nullable().optional(),
    difficulty: z.string().trim().max(40).nullable().optional(),
    topics: z.array(z.string().trim().toLowerCase().min(1).max(40)).max(20).optional(),
    solvedOn: dayKey,
    solvedAt: z.string().datetime().nullable().optional(),
    attempts: z.number().int().min(0).nullable().optional(),
    timeMinutes: z.number().min(0).nullable().optional(),
    language: z.string().trim().max(40).nullable().optional(),
    solutionUrl: z.string().trim().url().max(2000).nullable().optional(),
    notes: z.string().max(5000).nullable().optional(),
    isRevisit: z.boolean().optional(),
  })
  .strict();

const problemPatch = problemBody.omit({ platformId: true }).partial().strict();

const contestBody = z
  .object({
    platformId: id,
    contestKey: z.string().trim().max(120).optional(),
    name: z.string().trim().min(1).max(200),
    contestUrl: z.string().trim().url().max(2000).nullable().optional(),
    dayKey,
    participated: z.boolean().optional(),
    rank: z.number().int().min(0).nullable().optional(),
    totalParticipants: z.number().int().min(0).nullable().optional(),
    problemsSolved: z.number().int().min(0).nullable().optional(),
    ratingBefore: z.number().nullable().optional(),
    ratingAfter: z.number().nullable().optional(),
    performance: z.record(z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
    division: z.string().trim().max(60).nullable().optional(),
    notes: z.string().max(5000).nullable().optional(),
    visibility: z.enum(['private', 'unlisted', 'public']).optional(),
    shareSlug: z.string().trim().max(80).nullable().optional(),
  })
  .strict();

const contestPatch = contestBody.omit({ platformId: true }).partial().strict();

const problemQuery = z
  .object({
    from: dayKey.optional(),
    to: dayKey.optional(),
    platformId: id.optional(),
    difficulty: z.string().trim().max(40).optional(),
    topic: z.string().trim().max(40).optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
    cursor: dayKey.optional(),
  })
  .strict();

const contestQuery = z
  .object({
    from: dayKey.optional(),
    to: dayKey.optional(),
    platformId: id.optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
    cursor: dayKey.optional(),
  })
  .strict();

const statsQuery = z.object({ from: dayKey.optional(), to: dayKey.optional() }).strict();

module.exports = {
  id,
  problemBody,
  problemPatch,
  contestBody,
  contestPatch,
  problemQuery,
  contestQuery,
  statsQuery,
};
