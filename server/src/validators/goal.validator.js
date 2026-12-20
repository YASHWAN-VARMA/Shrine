'use strict';

const { z } = require('zod');

const dayKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD.');
const id = z.string().regex(/^[a-f\d]{24}$/i, 'Not a valid id.');

const SCOPES = ['personal', 'skill', 'cp', 'opensource', 'project', 'learning'];
const STATUSES = ['active', 'paused', 'achieved', 'missed', 'abandoned'];

const goalBody = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().max(5000).nullable().optional(),
    scope: z.enum(SCOPES).optional(),
    targetValue: z.number().min(0).nullable().optional(),
    unit: z.string().trim().max(24).nullable().optional(),
    startedOn: dayKey.nullable().optional(),
    dueOn: dayKey.nullable().optional(),
    status: z.enum(STATUSES).optional(),
    linkedSkillIds: z.array(id).max(20).optional(),
    linkedProjectIds: z.array(id).max(20).optional(),
    completedOn: dayKey.nullable().optional(),
  })
  .strict();

const goalPatch = goalBody.partial().strict();

const progressBody = z
  .object({
    dayKey,
    value: z.number(),
    note: z.string().trim().max(500).nullable().optional(),
  })
  .strict();

const listQuery = z
  .object({
    status: z.enum(STATUSES).optional(),
    scope: z.enum(SCOPES).optional(),
  })
  .strict();

module.exports = { id, goalBody, goalPatch, progressBody, listQuery };
