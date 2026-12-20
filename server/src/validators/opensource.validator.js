'use strict';

const { z } = require('zod');

const dayKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD.');
const id = z.string().regex(/^[a-f\d]{24}$/i, 'Not a valid id.');

const PROGRAMME_STATUSES = ['exploring', 'preparing', 'applied', 'selected', 'rejected', 'withdrawn'];
const ORG_STATUSES = ['exploring', 'engaged', 'applied', 'shortlisted', 'selected', 'rejected', 'not-applying'];
const CONTRIBUTION_KINDS = [
  'issue-explored',
  'issue-worked',
  'pr-opened',
  'pr-merged',
  'pr-closed',
  'review',
  'mentor-interaction',
  'doc-improvement',
  'other',
];

const programmeBody = z
  .object({
    name: z.string().trim().min(1).max(120),
    url: z.string().trim().url().max(2000).nullable().optional(),
    cycle: z.string().trim().max(40).nullable().optional(),
    status: z.enum(PROGRAMME_STATUSES).optional(),
    applicationOpensOn: dayKey.nullable().optional(),
    applicationClosesOn: dayKey.nullable().optional(),
    notes: z.string().max(10000).nullable().optional(),
  })
  .strict();

const programmePatch = programmeBody.partial().strict();

const mentorContact = z
  .object({
    name: z.string().trim().min(1).max(120),
    handle: z.string().trim().max(120).nullable().optional(),
    channel: z.string().trim().max(60).nullable().optional(),
    note: z.string().max(1000).nullable().optional(),
    contactedOn: dayKey.nullable().optional(),
  })
  .strict();

const organisationBody = z
  .object({
    programmeId: id,
    name: z.string().trim().min(1).max(120),
    githubOrgUrl: z.string().trim().url().max(2000).nullable().optional(),
    repositoryUrls: z.array(z.string().trim().url().max(2000)).max(20).optional(),
    technologies: z.array(z.string().trim().min(1).max(40)).max(30).optional(),
    status: z.enum(ORG_STATUSES).optional(),
    appliedOn: dayKey.nullable().optional(),
    resultOn: dayKey.nullable().optional(),
    mentorContacts: z.array(mentorContact).max(20).optional(),
    docsExplored: z.array(z.string().trim().max(2000)).max(50).optional(),
    notes: z.string().max(10000).nullable().optional(),
  })
  .strict();

const organisationPatch = organisationBody.omit({ programmeId: true }).partial().strict();

const contributionBody = z
  .object({
    organisationId: id,
    kind: z.enum(CONTRIBUTION_KINDS),
    title: z.string().trim().min(1).max(200),
    url: z.string().trim().url().max(2000).nullable().optional(),
    repositoryUrl: z.string().trim().url().max(2000).nullable().optional(),
    dayKey,
    mergedOn: dayKey.nullable().optional(),
    linesAdded: z.number().int().min(0).nullable().optional(),
    linesRemoved: z.number().int().min(0).nullable().optional(),
    technologies: z.array(z.string().trim().min(1).max(40)).max(30).optional(),
    notes: z.string().max(5000).nullable().optional(),
    mentorName: z.string().trim().max(120).nullable().optional(),
    visibility: z.enum(['private', 'unlisted', 'public']).optional(),
    shareSlug: z.string().trim().max(80).nullable().optional(),
    dedupeKey: z.string().trim().max(160).nullable().optional(),
  })
  .strict();

const contributionPatch = contributionBody
  .omit({ organisationId: true })
  .partial()
  .strict();

const contributionQuery = z
  .object({
    from: dayKey.optional(),
    to: dayKey.optional(),
    organisationId: id.optional(),
    programmeId: id.optional(),
    kind: z.enum(CONTRIBUTION_KINDS).optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
    cursor: dayKey.optional(),
  })
  .strict();

const organisationQuery = z
  .object({
    programmeId: id.optional(),
    status: z.enum(ORG_STATUSES).optional(),
  })
  .strict();

const statsQuery = z.object({ from: dayKey.optional(), to: dayKey.optional() }).strict();

module.exports = {
  id,
  CONTRIBUTION_KINDS,
  programmeBody,
  programmePatch,
  organisationBody,
  organisationPatch,
  contributionBody,
  contributionPatch,
  contributionQuery,
  organisationQuery,
  statsQuery,
};
