'use strict';

const { z } = require('zod');

const dayKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD.');

const frequency = z
  .object({
    type: z.enum(['daily', 'weekly', 'monthly', 'custom', 'occasional']).default('daily'),
    timesPerWeek: z.number().int().min(1).max(7).nullable().optional(),
    timesPerMonth: z.number().int().min(1).max(31).nullable().optional(),
    daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  })
  .strict();

const schedule = z
  .object({
    daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).optional(),
    timeOfDay: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM.')
      .nullable()
      .optional(),
    effectiveFrom: dayKey.nullable().optional(),
  })
  .strict();

const createHabitBody = z
  .object({
    name: z.string().trim().min(2).max(80),
    description: z.string().trim().max(1000).nullable().optional(),
    category: z.enum(['routine', 'health', 'learning', 'practice', 'competition', 'custom']).optional(),
    frequency: frequency.optional(),
    targetValue: z.number().min(0).nullable().optional(),
    unit: z.string().trim().max(24).nullable().optional(),
    schedule: schedule.optional(),
    allowMultiplePerDay: z.boolean().optional(),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
    icon: z.string().trim().max(40).nullable().optional(),
    sortOrder: z.number().int().min(0).max(1000).optional(),
  })
  .strict();

const updateHabitBody = createHabitBody.partial().strict();

const entryBody = z
  .object({
    status: z.enum(['completed', 'missed', 'skipped']).optional(),
    value: z.number().min(0).nullable().optional(),
    note: z.string().trim().max(1000).nullable().optional(),
  })
  .strict();

const rangeQuery = z
  .object({
    from: dayKey,
    to: dayKey,
    habitIds: z.string().optional(),
  })
  .strict();

const statsQuery = z
  .object({
    from: dayKey.optional(),
    to: dayKey.optional(),
  })
  .strict();

module.exports = { createHabitBody, updateHabitBody, entryBody, rangeQuery, statsQuery, dayKey };
