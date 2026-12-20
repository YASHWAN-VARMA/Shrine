'use strict';

const { z } = require('zod');

const dayKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD.');

const dashboardQuery = z
  .object({
    range: z.enum(['today', 'week', 'month', 'all']).optional(),
    date: dayKey.optional(),
  })
  .strict();

const heatmapQuery = z
  .object({
    from: dayKey.optional(),
    to: dayKey.optional(),
    metric: z.enum(['activity', 'habits', 'problems']).optional(),
  })
  .strict();

const summaryQuery = z.object({ from: dayKey.optional(), to: dayKey.optional() }).strict();

const searchQuery = z
  .object({
    q: z.string().trim().min(1, 'Search needs a term.').max(100),
    types: z.string().max(200).optional(),
    from: dayKey.optional(),
    to: dayKey.optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    cursor: z.string().max(300).optional(),
  })
  .strict();

const timelineQuery = z
  .object({
    from: dayKey.optional(),
    to: dayKey.optional(),
    types: z.string().max(200).optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
    cursor: z.string().max(400).optional(),
  })
  .strict();

const exportQuery = z
  .object({
    format: z.enum(['json', 'csv']).optional(),
    types: z.string().max(200).optional(),
    from: dayKey.optional(),
    to: dayKey.optional(),
  })
  .strict();

module.exports = {
  dayKey,
  dashboardQuery,
  heatmapQuery,
  summaryQuery,
  searchQuery,
  timelineQuery,
  exportQuery,
};
