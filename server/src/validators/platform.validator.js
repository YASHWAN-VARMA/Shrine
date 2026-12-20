'use strict';

const { z } = require('zod');

const dayKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD.');
const id = z.string().regex(/^[a-f\d]{24}$/i, 'Not a valid id.');

const activityType = z
  .object({
    key: z.string().trim().max(40).optional(),
    label: z.string().trim().min(1).max(80),
    unit: z.string().trim().max(24).nullable().optional(),
    valueType: z.enum(['number', 'text', 'boolean', 'date', 'url', 'enum']).optional(),
    options: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
    required: z.boolean().optional(),
    multiple: z.boolean().optional(),
  })
  .strict();

const createPlatformBody = z
  .object({
    name: z.string().trim().min(2).max(80),
    kind: z.enum(['competitive', 'developer', 'opensource', 'learning', 'custom']).optional(),
    module: z.enum(['activity', 'cp', 'github', 'opensource']).optional(),
    url: z.string().trim().url().max(2000).nullable().optional(),
    handle: z.string().trim().max(80).nullable().optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    activityTypes: z.array(activityType).max(40).optional(),
    sortOrder: z.number().int().min(0).max(1000).optional(),
  })
  .strict();

const updatePlatformBody = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    kind: z.enum(['competitive', 'developer', 'opensource', 'learning', 'custom']).optional(),
    module: z.enum(['activity', 'cp', 'github', 'opensource']).optional(),
    url: z.string().trim().url().max(2000).nullable().optional(),
    handle: z.string().trim().max(80).nullable().optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    sortOrder: z.number().int().min(0).max(1000).optional(),
  })
  .strict();

const updateActivityTypeBody = z
  .object({
    label: z.string().trim().min(1).max(80).optional(),
    unit: z.string().trim().max(24).nullable().optional(),
    options: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
    required: z.boolean().optional(),
    multiple: z.boolean().optional(),
    valueType: z.enum(['number', 'text', 'boolean', 'date', 'url', 'enum']).optional(),
  })
  .strict();

const valueEntry = z
  .object({
    key: z.string().trim().min(1).max(40),
    value: z.union([z.string(), z.number(), z.boolean(), z.null()]),
  })
  .strict();

const createActivityBody = z
  .object({
    activityTypeKey: z.string().trim().min(1).max(40),
    title: z.string().trim().min(1).max(160),
    dayKey,
    values: z.array(valueEntry).max(40).optional(),
    description: z.string().max(5000).nullable().optional(),
    link: z.string().trim().url().max(2000).nullable().optional(),
    tags: z.array(z.string().trim().toLowerCase().min(1).max(40)).max(20).optional(),
    dedupeKey: z.string().trim().max(160).nullable().optional(),
  })
  .strict();

const updateActivityBody = createActivityBody.partial().omit({ activityTypeKey: true }).strict();

const listQuery = z
  .object({
    from: dayKey.optional(),
    to: dayKey.optional(),
    platformId: id.optional(),
    activityTypeKey: z.string().trim().max(40).optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
    cursor: dayKey.optional(),
  })
  .strict();

const listPlatformsQuery = z
  .object({ includeArchived: z.enum(['true', 'false']).optional() })
  .strict();

module.exports = {
  id,
  createPlatformBody,
  updatePlatformBody,
  updateActivityTypeBody,
  createActivityBody,
  updateActivityBody,
  listQuery,
  listPlatformsQuery,
  activityType,
};
