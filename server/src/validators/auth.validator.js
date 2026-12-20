'use strict';

const { z } = require('zod');

// Request shapes. zod is the API contract: it runs before the model, so a bad request
// gets field-level messages instead of a Mongoose stack trace.
const email = z.string().trim().toLowerCase().email('Must be a valid email address.').max(254);

const password = z.string().min(12, 'Must be at least 12 characters.').max(128);

const registerBody = z
  .object({
    email,
    password,
    displayName: z.string().trim().min(2).max(60),
  })
  .strict();

const loginBody = z
  .object({
    email,
    password: z.string().min(1, 'Password is required.').max(128),
  })
  .strict();

const updateMeBody = z
  .object({
    displayName: z.string().trim().min(2).max(60).optional(),
    timezone: z.string().trim().min(1).max(64).optional(),
    weekStartsOn: z.number().int().min(0).max(6).optional(),
    handle: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/, 'Use lowercase letters, numbers and dashes.')
      .optional(),
    publicHeadline: z.string().trim().max(160).nullable().optional(),
    publicBio: z.string().max(4000).nullable().optional(),
    publicLinks: z
      .array(
        z
          .object({
            label: z.string().trim().min(1).max(120),
            url: z.string().trim().url().max(2000),
            kind: z.enum(['link', 'repo', 'certificate', 'document', 'other']).optional(),
          })
          .strict()
      )
      .max(20)
      .optional(),
    preferences: z
      .object({
        theme: z.enum(['dark', 'light']).optional(),
        defaultRange: z.enum(['today', 'week', 'month', 'all']).optional(),
        habitReminderTime: z
          .string()
          .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM.')
          .nullable()
          .optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

const changePasswordBody = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: password,
  })
  .strict();

module.exports = {
  registerBody,
  loginBody,
  updateMeBody,
  changePasswordBody,
};
