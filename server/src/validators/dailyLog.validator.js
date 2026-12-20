'use strict';

const { z } = require('zod');

const dayKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD.');

const highlights = z.array(z.string().trim().min(1).max(280)).max(20);

const writeBody = z
  .object({
    title: z.string().trim().max(120).nullable().optional(),
    description: z.string().max(20000).nullable().optional(),
    highlights: highlights.optional(),
    challenges: highlights.optional(),
    notes: z.string().max(20000).nullable().optional(),
    mood: z.number().int().min(1).max(5).nullable().optional(),
    energy: z.number().int().min(1).max(5).nullable().optional(),
    tags: z
      .array(z.string().trim().toLowerCase().min(1).max(40))
      .max(20)
      .optional(),
  })
  .strict();

const listQuery = z
  .object({
    from: dayKey.optional(),
    to: dayKey.optional(),
    tags: z.string().optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
    cursor: dayKey.optional(),
  })
  .strict();

const rangeQuery = z.object({ from: dayKey, to: dayKey }).strict();

module.exports = { writeBody, listQuery, rangeQuery, dayKey };
