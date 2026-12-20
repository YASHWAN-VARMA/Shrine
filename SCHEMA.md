# LifeOS: Database Schema

Status: phase 1 design, for review before any code is written.
Database: MongoDB 7, via Mongoose 8. One database per environment (`lifeos`, `lifeos_test`).
Companion documents: [ARCHITECTURE.md](ARCHITECTURE.md) and [API.md](API.md).

Notation: `→` means a reference (ObjectId to another collection). Every collection also has `_id`, `createdAt`, `updatedAt` (Mongoose `timestamps: true`). Every collection except `Session` and `TimelineEvent` has `userId → User` as the first field and first index segment.

---

## 1. Conventions

| Convention | Rule |
| --- | --- |
| Ownership | `userId` (ObjectId, required, indexed) on every document. Queries always include it. |
| Days | `dayKey` (`"YYYY-MM-DD"` string, the user's timezone) plus `dayStart` (`Date`, that day's 00:00 in the user's timezone as a UTC instant). |
| Instants | `createdAt`, `updatedAt`, `changedAt`, `occurredAt` are UTC `Date`s. |
| Soft delete | `deletedAt: Date \| null` (default `null`). Default reads filter `deletedAt: null`. |
| Visibility | `visibility: 'private' \| 'unlisted' \| 'public'` (default `private`), plus `shareSlug: string \| null` (unique sparse, required when `unlisted`). |
| Slugs | `slug` is lowercase kebab, unique per user per collection, stable once created (it is the public identifier). |
| Snapshot fields | Prefix-free but documented: a field copied from a definition at write time is named for what it held (`habitName`, `platformName`), never a live join. |
| Enums | Declared once in `src/config/constants.js`, reused by models and zod validators. Unknown values are rejected, not silently stored. |
| Free-form data | Only `PlatformActivity.values[]` and `*.metrics` accept arbitrary keys, and both are validated against a per-platform field definition before write. |
| No unbounded arrays | Arrays that grow with time (history, entries, progress) are either capped (status history) or are separate collections (habit entries, contributions). |

### 1.1 Shared sub-schemas (`src/schemas/`)

```
Evidence        { label: String, url: String, kind: 'link'|'repo'|'certificate'|'document'|'other' }
TagList         [String]  lowercase, trimmed, max 20 tags, each max 40 chars
Visibility      visibility: enum, shareSlug: String|null
ActivityValue   { key, label, type: 'number'|'text'|'boolean'|'date'|'url'|'enum',
                  value: Mixed, unit: String|null, optionSet: [String]|null }
StatusChange    { from: String, to: String, changedAt: Date, note: String|null }
ProgressEntry   { dayKey: String, dayStart: Date, value: Number, note: String|null, createdAt: Date }
```

## 2. Collections

### 2.1 `User`

The account, its preferences and its public identity. One document in v1.

| Field | Type | Req | Default | Notes / index |
| --- | --- | --- | --- | --- |
| `email` | String | yes | | lowercase, trimmed, `unique`, `match` email regex |
| `passwordHash` | String | yes | | argon2id hash. `select: false` so it never leaves the DB layer by accident |
| `displayName` | String | yes | | 2 to 60 chars |
| `timezone` | String | yes | `'Asia/Kolkata'` | IANA name, validated against `Intl.supportedValuesOf('timeZone')` |
| `weekStartsOn` | Number | yes | `1` | 0 = Sunday, 1 = Monday |
| `handle` | String | no | | unique sparse, lowercase; public identity for the portfolio |
| `publicHeadline` | String | no | | one line, shown on the portfolio |
| `publicBio` | String | no | | markdown, public |
| `publicLinks` | `[Evidence]` | no | `[]` | GitHub, LinkedIn, LeetCode, site |
| `preferences` | Object | yes | `{}` | `{ theme, defaultRange, weekStartsOn, habitReminderTime }` |
| `lastLoginAt` | Date | no | | set on successful login |
| `failedLoginCount` | Number | yes | `0` | reset on success, drives temporary lockout |
| `lockedUntil` | Date | no | | set after 5 consecutive failures |
| `passwordChangedAt` | Date | yes | | access tokens issued before this are rejected |

Indexes: `{ email: 1 }` unique, `{ handle: 1 }` unique sparse.
Rules: the first user is created by `scripts/create-user.js` or by `POST /auth/register` **only while the collection is empty**; after that, registration is closed. Password minimum 12 characters, checked against a small deny list of common passwords. No password is ever logged or returned.

### 2.2 `Session`

One row per refresh-token family, so logout and "sign out everywhere" actually revoke.

| Field | Type | Req | Default | Notes / index |
| --- | --- | --- | --- | --- |
| `userId` | → User | yes | | indexed |
| `tokenHash` | String | yes | | SHA-256 of the refresh token, never the token itself; `unique` |
| `familyId` | String | yes | | uuid, shared by rotations of one login; indexed |
| `userAgent` | String | no | | truncated to 255 |
| `ipHash` | String | no | | SHA-256 of IP plus a server pepper |
| `expiresAt` | Date | yes | | 30 days; TTL index `expireAfterSeconds: 0` |
| `revokedAt` | Date | no | `null` | set on logout, rotation reuse, or password change |
| `replacedByTokenHash` | String | no | | rotation chain; a reuse of a rotated token revokes the whole family |

Indexes: `{ tokenHash: 1 }` unique, `{ userId: 1, revokedAt: 1 }`, `{ familyId: 1 }`, TTL on `expiresAt`.

### 2.3 `DailyLog`

One journal entry per day. The day's anchor record.

| Field | Type | Req | Default | Notes / index |
| --- | --- | --- | --- | --- |
| `userId` | → User | yes | | |
| `dayKey` | String | yes | | `"2026-12-20"` |
| `dayStart` | Date | yes | | derived from `dayKey` + user timezone |
| `title` | String | no | | max 120 |
| `description` | String | no | | general account of the day, max 20k |
| `highlights` | `[String]` | no | `[]` | accomplishments |
| `challenges` | `[String]` | no | `[]` | difficulties |
| `notes` | String | no | | personal notes, max 20k |
| `mood` | Number | no | | 1 to 5, integer |
| `energy` | Number | no | | 1 to 5, integer |
| `tags` | `[String]` | no | `[]` | lowercase, indexed |
| `deletedAt` | Date | no | `null` | |

Indexes: `{ userId: 1, dayKey: 1 }` **unique** (one entry per day, idempotent upsert by day), `{ userId: 1, dayStart: -1 }`, `{ userId: 1, tags: 1 }`, text index on `title, description, highlights, notes`.

### 2.4 `Habit`

The reusable definition. Changing it must never touch history.

| Field | Type | Req | Default | Notes / index |
| --- | --- | --- | --- | --- |
| `userId` | → User | yes | | |
| `name` | String | yes | | max 80; mutable (history keeps old names via snapshots) |
| `slug` | String | yes | | from name; unique per user; not changed on rename |
| `description` | String | no | | |
| `category` | String | yes | `'routine'` | `'routine' \| 'health' \| 'learning' \| 'practice' \| 'competition' \| 'custom'` |
| `frequency` | Object | yes | `{ type: 'daily' }` | see below |
| `targetValue` | Number | no | | e.g. 1 session, 300 minutes; `null` = boolean habit |
| `unit` | String | no | | `'session' \| 'minutes' \| 'pages' \| ...` |
| `schedule` | Object | no | | `{ daysOfWeek: [0-6], timeOfDay: '05:00', effectiveFrom: dayKey }` |
| `allowMultiplePerDay` | Boolean | yes | `false` | false keeps the one-entry-per-day uniqueness rule |
| `color` | String | no | | hex, for the UI only |
| `icon` | String | no | | Lucide icon name, validated against a fixed list |
| `sortOrder` | Number | yes | `0` | |
| `archivedAt` | Date | no | `null` | archived habits keep all entries and disappear from daily entry |
| `deletedAt` | Date | no | `null` | only allowed when the habit has no entries |

`frequency` shape: `{ type: 'daily' | 'weekly' | 'monthly' | 'custom' | 'occasional', timesPerWeek: Number|null, timesPerMonth: Number|null, daysOfWeek: [Number]|null }`. `'occasional'` is what contests use: it is scheduled on no day, and never counts as missed.

Indexes: `{ userId: 1, slug: 1 }` unique, `{ userId: 1, archivedAt: 1, sortOrder: 1 }`, `{ userId: 1, deletedAt: 1 }`.

### 2.5 `HabitEntry`

The fact "habit X was done (or missed) on day D", with the definition snapshotted.

| Field | Type | Req | Default | Notes / index |
| --- | --- | --- | --- | --- |
| `userId` | → User | yes | | |
| `habitId` | → Habit | yes | | indexed |
| `dayKey` | String | yes | | |
| `dayStart` | Date | yes | | range queries and charts |
| `status` | String | yes | `'completed'` | `'completed' \| 'missed' \| 'skipped'` (`skipped` = deliberately not applicable, not a miss) |
| `value` | Number | no | | for measured habits (minutes, pages) |
| `note` | String | no | | max 1000 |
| `habitName` | String | yes | | **snapshot** of the habit name at write time |
| `habitCategory` | String | yes | | **snapshot** |
| `targetValue` | Number | no | | **snapshot** of the target at write time |
| `unit` | String | no | | **snapshot** |
| `frequencySnapshot` | Object | yes | | **snapshot** of `Habit.frequency` |
| `source` | String | yes | `'manual'` | `'manual' \| 'auto'` (auto = derived from a linked record, e.g. a contest) |
| `deletedAt` | Date | no | `null` | |

Indexes: `{ userId: 1, habitId: 1, dayKey: 1 }` **unique** when `allowMultiplePerDay` is false (partial index on `deletedAt: null`), `{ userId: 1, dayKey: 1 }`, `{ userId: 1, dayStart: -1 }`, `{ userId: 1, habitId: 1, dayStart: -1 }`.

Idempotency: `PUT /habits/:id/entries/:dayKey` is an upsert on the unique key, so a double submit or a retried request writes one row, not two.

### 2.6 `Platform`

A configurable registry of external sites plus the activity vocabulary for each.

| Field | Type | Req | Default | Notes / index |
| --- | --- | --- | --- | --- |
| `userId` | → User | yes | | |
| `name` | String | yes | | "LeetCode" |
| `slug` | String | yes | | `leetcode`, unique per user, used by the public API |
| `kind` | String | yes | `'custom'` | `'competitive' \| 'developer' \| 'opensource' \| 'learning' \| 'custom'` |
| `module` | String | yes | `'activity'` | `'cp' \| 'github' \| 'opensource' \| 'activity'`: which typed module owns this platform's data |
| `url` | String | no | | profile URL |
| `handle` | String | no | | my username on that platform |
| `description` | String | no | | |
| `activityTypes` | `[ActivityType]` | yes | `[]` | see below |
| `archivedAt` | Date | no | `null` | |
| `deletedAt` | Date | no | `null` | only when it has no activities |
| `sortOrder` | Number | yes | `0` | |

`ActivityType` sub-document: `{ key: String (slug, stable), label: String, unit: String|null, valueType: 'number'|'text'|'boolean'|'date'|'url'|'enum', options: [String], required: Boolean, multiple: Boolean, retiredAt: Date|null }`.

The `key` is the contract. Renaming a label is safe; changing a key is a migration, not an edit. Retiring a field sets `retiredAt` so historical values still render.

Indexes: `{ userId: 1, slug: 1 }` unique, `{ userId: 1, module: 1 }`, `{ userId: 1, archivedAt: 1 }`.

### 2.7 `PlatformActivity`

A dated activity record for platforms that have no typed module, plus anything custom.

| Field | Type | Req | Default | Notes / index |
| --- | --- | --- | --- | --- |
| `userId` | → User | yes | | |
| `platformId` | → Platform | yes | | |
| `activityTypeKey` | String | yes | | matches `Platform.activityTypes[].key` |
| `title` | String | yes | | short human summary |
| `dayKey` / `dayStart` | String / Date | yes | | |
| `values` | `[ActivityValue]` | yes | `[]` | `{ key, label, type, value, unit }` with labels snapshotted |
| `description` | String | no | | |
| `link` | String | no | | |
| `linkedRecord` | Object | no | | `{ type: 'ContestRecord'\|'CompetitiveProgrammingRecord'\|'Contribution'\|'Project', id }` when this activity mirrors a typed record |
| `tags` | `[String]` | no | `[]` | |
| `dedupeKey` | String | no | `null` | unique sparse per user, e.g. `leetcode:two-sum:2026-12-20` |
| `platformName` | String | yes | | **snapshot** |
| `deletedAt` | Date | no | `null` | |

Indexes: `{ userId: 1, platformId: 1, dayStart: -1 }`, `{ userId: 1, activityTypeKey: 1, dayStart: -1 }`, `{ userId: 1, dedupeKey: 1 }` unique sparse, `{ userId: 1, tags: 1 }`, text on `title, description`.

### 2.8 `Skill`

A technical skill with an append-only progression.

| Field | Type | Req | Default | Notes / index |
| --- | --- | --- | --- | --- |
| `userId` | → User | yes | | |
| `name` | String | yes | | "TypeScript" |
| `slug` | String | yes | | unique per user |
| `category` | String | yes | | `'language' \| 'frontend' \| 'backend' \| 'database' \| 'ai-ml' \| 'cs-fundamentals' \| 'tooling' \| 'other'` |
| `status` | String | yes | `'interested'` | `'interested' \| 'learning' \| 'practicing' \| 'familiar' \| 'proficient' \| 'advanced'` |
| `proficiency` | Number | yes | `0` | 0 to 5, an explicit self-rating, never derived from time |
| `startedOn` | String | no | | `dayKey` |
| `lastPracticedOn` | String | no | | `dayKey`, updated by explicit practice logging only |
| `resources` | `[Evidence]` | no | `[]` | docs, tutorials |
| `notes` | String | no | | max 10k |
| `relatedProjectIds` | `[→ Project]` | no | `[]` | |
| `relatedContributionIds` | `[→ Contribution]` | no | `[]` | |
| `relatedLearningIds` | `[→ LearningRecord]` | no | `[]` | |
| `evidence` | `[Evidence]` | no | `[]` | |
| `statusHistory` | `[StatusChange]` | yes | seed entry | append-only; first entry is the creation |
| `visibility` | String | yes | `'private'` | |
| `shareSlug` | String | no | `null` | unique sparse, set when `unlisted` |
| `deletedAt` | Date | no | `null` | |

Indexes: `{ userId: 1, slug: 1 }` unique, `{ userId: 1, category: 1, status: 1 }`, `{ userId: 1, visibility: 1 }`, text on `name, notes`.

Rule: `status` may only change through `POST /skills/:id/status`, which appends to `statusHistory` and updates `status` in the same write. A direct `PATCH` that includes `status` is rejected by the validator. That is how "progression timeline" stays complete.

### 2.9 `SkillMilestone`

A dated step inside a skill's development. Separate from `Achievement` because milestones are internal progress notes, while achievements are publishable facts.

| Field | Type | Req | Default | Notes / index |
| --- | --- | --- | --- | --- |
| `userId` | → User | yes | | |
| `skillId` | → Skill | yes | | indexed |
| `title` | String | yes | | "Wrote a custom hook library" |
| `description` | String | no | | |
| `dayKey` / `dayStart` | String / Date | yes | | |
| `evidenceUrl` | String | no | | |
| `relatedProjectId` | → Project | no | | |
| `deletedAt` | Date | no | `null` | |

Indexes: `{ userId: 1, skillId: 1, dayStart: -1 }`, `{ userId: 1, dayStart: -1 }`.

### 2.10 `LearningRecord`

A topic being learned, with a history of its own.

| Field | Type | Req | Default | Notes / index |
| --- | --- | --- | --- | --- |
| `userId` | → User | yes | | |
| `topic` | String | yes | | "Kubernetes" |
| `slug` | String | yes | | unique per user |
| `status` | String | yes | `'learning'` | `'queued' \| 'learning' \| 'paused' \| 'completed' \| 'dropped'` |
| `skillIds` | `[→ Skill]` | no | `[]` | languages/skills this topic builds |
| `goal` | String | no | | what "done" means |
| `startedOn` / `targetOn` / `completedOn` | String | no | | `dayKey`s |
| `resources` | `[Evidence]` | no | `[]` | docs, tutorials, courses |
| `notes` | String | no | | max 20k |
| `milestones` | `[LearningMilestone]` | no | `[]` | `{ title, dayKey, dayStart, note, evidenceUrl }`, capped in practice by being few per topic |
| `statusHistory` | `[StatusChange]` | yes | seed entry | append-only |
| `tags` | `[String]` | no | `[]` | |
| `visibility` | String | yes | `'private'` | |
| `shareSlug` | String | no | `null` | |
| `deletedAt` | Date | no | `null` | |

Indexes: `{ userId: 1, slug: 1 }` unique, `{ userId: 1, status: 1, startedOn: -1 }`, `{ userId: 1, skillIds: 1 }`, text on `topic, notes, goal`.

### 2.11 `CompetitiveProgrammingRecord`

One solved problem. The single source of truth for "problems solved", so nothing is counted twice.

| Field | Type | Req | Default | Notes / index |
| --- | --- | --- | --- | --- |
| `userId` | → User | yes | | |
| `platformId` | → Platform | yes | | |
| `problemKey` | String | yes | | normalised identity: `leetcode:two-sum`, `codeforces:1920a`; computed on write |
| `problemName` | String | yes | | |
| `problemUrl` | String | no | | |
| `difficulty` | String | no | | `'easy' \| 'medium' \| 'hard' \| 'unrated' \| '1'..'10'` (platform-specific, stored as string plus `difficultyRank` 1-10 for charts) |
| `difficultyRank` | Number | no | | normalised for charting across platforms |
| `topics` | `[String]` | no | `[]` | normalised lowercase tags |
| `solvedOn` | String | yes | | `dayKey` |
| `dayStart` | Date | yes | | |
| `solvedAt` | Date | no | | instant, when known |
| `attempts` | Number | no | | |
| `timeMinutes` | Number | no | | |
| `language` | String | no | | |
| `solutionUrl` | String | no | | |
| `notes` | String | no | | |
| `isRevisit` | Boolean | yes | `false` | re-solving an old problem is a new record only when flagged as a revisit; otherwise the unique key blocks it |
| `platformName` | String | yes | | **snapshot** |
| `deletedAt` | Date | no | `null` | |

Indexes: `{ userId: 1, platformId: 1, problemKey: 1 }` **unique**, `{ userId: 1, dayStart: -1 }`, `{ userId: 1, difficultyRank: 1 }`, `{ userId: 1, topics: 1 }`, `{ userId: 1, solvedOn: 1 }`.

Duplicate prevention: the unique key makes a second entry of the same problem on the same platform fail with a 409 that names the existing record. `isRevisit: true` writes `problemKey` suffixed with the day key, so a deliberate re-solve is stored and counted separately.

### 2.12 `ContestRecord`

One contest, with rating movement.

| Field | Type | Req | Default | Notes / index |
| --- | --- | --- | --- | --- |
| `userId` | → User | yes | | |
| `platformId` | → Platform | yes | | |
| `contestKey` | String | yes | | `codechef:start123`, `codeforces:1900`; computed or entered |
| `name` | String | yes | | |
| `contestUrl` | String | no | | |
| `dayKey` / `dayStart` | String / Date | yes | | |
| `participated` | Boolean | yes | `true` | false = registered but did not attend |
| `rank` | Number | no | | |
| `totalParticipants` | Number | no | | |
| `problemsSolved` | Number | no | | |
| `ratingBefore` / `ratingAfter` | Number | no | | |
| `ratingDelta` | Number | no | | computed on write from before/after |
| `performance` | Object | no | `{}` | free-form per-platform metrics (`{ percentile, penalty, ... }`) |
| `division` | String | no | | |
| `notes` | String | no | | |
| `platformName` | String | yes | | **snapshot** |
| `visibility` | String | yes | `'private'` | a milestone contest can be published |
| `shareSlug` | String | no | `null` | |
| `deletedAt` | Date | no | `null` | |

Indexes: `{ userId: 1, platformId: 1, contestKey: 1 }` **unique**, `{ userId: 1, dayStart: -1 }`, `{ userId: 1, platformId: 1, dayStart: 1 }` (rating progression), `{ userId: 1, visibility: 1 }`.

Rating progression for a platform is `ContestRecord.find({platformId}).sort({dayStart:1})`, taking `ratingAfter` where present. No separate rating table.

### 2.13 `OpenSourceProgramme`

A programme: GSoC, LFX, OSPP, Summer of Bitcoin, ESoC, plus any added later.

| Field | Type | Req | Default | Notes / index |
| --- | --- | --- | --- | --- |
| `userId` | → User | yes | | |
| `name` | String | yes | | |
| `slug` | String | yes | | unique per user |
| `url` | String | no | | |
| `cycle` | String | no | | "2027" or "2026 winter"; grouping key for applications |
| `status` | String | yes | `'exploring'` | `'exploring' \| 'preparing' \| 'applied' \| 'selected' \| 'rejected' \| 'withdrawn'` |
| `applicationOpensOn` / `applicationClosesOn` | String | no | | `dayKey`s, used for reminders and the timeline |
| `notes` | String | no | | |
| `deletedAt` | Date | no | `null` | |

Indexes: `{ userId: 1, slug: 1 }` unique, `{ userId: 1, status: 1 }`, `{ userId: 1, cycle: 1 }`.

### 2.14 `Organisation`

A participating organisation, inside one programme. Application status lives here because it is per organisation per programme.

| Field | Type | Req | Default | Notes / index |
| --- | --- | --- | --- | --- |
| `userId` | → User | yes | | |
| `programmeId` | → OpenSourceProgramme | yes | | |
| `name` | String | yes | | "Rocket.Chat" |
| `slug` | String | yes | | unique per user per programme |
| `githubOrgUrl` | String | no | | |
| `repositoryUrls` | `[String]` | no | `[]` | |
| `technologies` | `[String]` | no | `[]` | |
| `status` | String | yes | `'exploring'` | `'exploring' \| 'engaged' \| 'applied' \| 'shortlisted' \| 'selected' \| 'rejected' \| 'not-applying'` |
| `appliedOn` | String | no | | `dayKey` |
| `resultOn` | String | no | | `dayKey` |
| `mentorContacts` | `[MentorContact]` | no | `[]` | `{ name, handle, channel, note, contactedOn }`, capped at 20 |
| `docsExplored` | `[String]` | no | `[]` | doc links read |
| `notes` | String | no | | |
| `deletedAt` | Date | no | `null` | |

Indexes: `{ userId: 1, programmeId: 1, slug: 1 }` unique, `{ userId: 1, status: 1 }`, `{ userId: 1, technologies: 1 }`.

Decision: one organisation belongs to exactly one programme. If CNCF is explored under both LFX and OSPP, that is two organisation records, because application status, mentors and result genuinely differ. The alternative (a many-to-many join) would need a fourth collection for per-programme application state and buys nothing at this scale.

### 2.15 `Contribution`

A single open-source act: an issue explored, an issue worked on, a PR opened, a PR merged, a mentor interaction.

| Field | Type | Req | Default | Notes / index |
| --- | --- | --- | --- | --- |
| `userId` | → User | yes | | |
| `organisationId` | → Organisation | yes | | |
| `kind` | String | yes | | `'issue-explored' \| 'issue-worked' \| 'pr-opened' \| 'pr-merged' \| 'pr-closed' \| 'review' \| 'mentor-interaction' \| 'doc-improvement' \| 'other'` |
| `title` | String | yes | | |
| `url` | String | no | | PR or issue URL |
| `repositoryUrl` | String | no | | **snapshot** |
| `organisationName` | String | yes | | **snapshot** |
| `programmeName` | String | yes | | **snapshot** |
| `dayKey` / `dayStart` | String / Date | yes | | |
| `mergedOn` | String | no | | `dayKey`, when merged |
| `linesAdded` / `linesRemoved` | Number | no | | |
| `technologies` | `[String]` | no | `[]` | |
| `notes` | String | no | | |
| `mentorName` | String | no | | for mentor interactions |
| `visibility` | String | yes | `'private'` | |
| `shareSlug` | String | no | `null` | |
| `dedupeKey` | String | no | `null` | e.g. `pr:owner/repo#412`; unique sparse |
| `deletedAt` | Date | no | `null` | |

Indexes: `{ userId: 1, organisationId: 1, dayStart: -1 }`, `{ userId: 1, kind: 1, dayStart: -1 }`, `{ userId: 1, dedupeKey: 1 }` unique sparse, `{ userId: 1, visibility: 1 }`, text on `title, notes`.

### 2.16 `Project`

| Field | Type | Req | Default | Notes / index |
| --- | --- | --- | --- | --- |
| `userId` | → User | yes | | |
| `name` | String | yes | | |
| `slug` | String | yes | | unique per user, public identifier |
| `summary` | String | yes | | one line, max 200 |
| `description` | String | no | | markdown |
| `repoUrl` / `liveUrl` | String | no | | |
| `technologies` | `[String]` | no | `[]` | normalised; also linkable to `Skill` via slug match |
| `startedOn` / `completedOn` | String | no | | `dayKey`s |
| `status` | String | yes | `'ongoing'` | `'ongoing' \| 'completed' \| 'paused' \| 'abandoned' \| 'archived'` |
| `statusHistory` | `[StatusChange]` | yes | seed entry | append-only |
| `features` | `[String]` | no | `[]` | |
| `challenges` | `[String]` | no | `[]` | |
| `lessons` | `[String]` | no | `[]` | |
| `media` | `[Evidence]` | no | `[]` | screenshots and documents (URL + label) |
| `role` | String | no | | "solo", "backend lead" |
| `teamSize` | Number | no | `1` | |
| `visibility` | String | yes | `'private'` | |
| `shareSlug` | String | no | `null` | |
| `deletedAt` | Date | no | `null` | |

Indexes: `{ userId: 1, slug: 1 }` unique, `{ userId: 1, status: 1, startedOn: -1 }`, `{ userId: 1, technologies: 1 }`, `{ userId: 1, visibility: 1 }`, text on `name, summary, description`.

### 2.17 `Achievement`

| Field | Type | Req | Default | Notes / index |
| --- | --- | --- | --- | --- |
| `userId` | → User | yes | | |
| `title` | String | yes | | "Solved 300 LeetCode problems" |
| `slug` | String | yes | | unique per user |
| `description` | String | no | | |
| `dayKey` / `dayStart` | String / Date | yes | | date achieved |
| `category` | String | yes | | `'competitive' \| 'opensource' \| 'project' \| 'learning' \| 'skill' \| 'award' \| 'other'` |
| `platformId` | → Platform | no | | |
| `projectId` | → Project | no | | |
| `contributionId` | → Contribution | no | | |
| `evidence` | `[Evidence]` | no | `[]` | supporting URLs, certificate documents |
| `visibility` | String | yes | `'private'` | per spec |
| `shareSlug` | String | no | `null` | |
| `source` | Object | yes | `{ kind: 'manual' }` | `{ kind: 'manual' \| 'milestone', ruleKey, ruleVersion, recordType, recordId }` |
| `dedupeKey` | String | yes | | see below; unique per user |
| `featured` | Boolean | yes | `false` | shows first on the portfolio |
| `notes` | String | no | | |
| `deletedAt` | Date | no | `null` | |

Indexes: `{ userId: 1, dedupeKey: 1 }` **unique**, `{ userId: 1, slug: 1 }` unique, `{ userId: 1, dayStart: -1 }`, `{ userId: 1, category: 1 }`, `{ userId: 1, visibility: 1, featured: -1 }`.

Duplicate prevention: manual achievements get `dedupeKey = manual:<sha1(normalised title + dayKey)>`. Generated ones get `rule:<ruleKey>` (e.g. `rule:leetcode.problems-300`), which means the same milestone can never be created twice no matter how often the generator runs. The generator produces **suggestions** from stored records (problems count, contest rating, merged PRs, completed projects) and writes only after an explicit accept, so nothing is auto-published.

### 2.18 `Goal`

| Field | Type | Req | Default | Notes / index |
| --- | --- | --- | --- | --- |
| `userId` | → User | yes | | |
| `title` | String | yes | | |
| `slug` | String | yes | | unique per user |
| `description` | String | no | | |
| `scope` | String | yes | `'personal'` | `'personal' \| 'skill' \| 'cp' \| 'opensource' \| 'project' \| 'learning'` |
| `targetValue` | Number | no | | e.g. 500 problems |
| `unit` | String | no | | |
| `startedOn` / `dueOn` | String | no | | `dayKey`s |
| `status` | String | yes | `'active'` | `'active' \| 'paused' \| 'achieved' \| 'missed' \| 'abandoned'` |
| `progress` | `[ProgressEntry]` | no | `[]` | append-only log; current value = last entry |
| `linkedSkillIds` / `linkedProjectIds` | `[ObjectId]` | no | `[]` | |
| `completedOn` | String | no | | |
| `deletedAt` | Date | no | `null` | |

Indexes: `{ userId: 1, slug: 1 }` unique, `{ userId: 1, status: 1, dueOn: 1 }`, `{ userId: 1, scope: 1 }`.

Progress is never a bare overwritten number: each update appends `{ dayKey, value, note }`, so the goal's history is visible and a wrong entry can be corrected by appending, not by erasing.

### 2.19 `TimelineEvent` (derived, rebuildable)

One row per thing that happened, for the timeline, universal search and the public feed. Written by `timelineIndex.service.js`; reconstructed by `scripts/rebuild-timeline.js`.

| Field | Type | Req | Notes / index |
| --- | --- | --- | --- |
| `userId` | → User | yes | |
| `entityType` | String | yes | `'dailyLog' \| 'habitEntry' \| 'platformActivity' \| 'skill' \| 'skillMilestone' \| 'learning' \| 'cpProblem' \| 'contest' \| 'contribution' \| 'project' \| 'achievement' \| 'goal' \| 'organisation'` |
| `entityId` | ObjectId | yes | source document |
| `dayKey` / `dayStart` | String / Date | yes | event day |
| `kind` | String | yes | `'created' \| 'updated' \| 'status-changed' \| 'completed' \| 'merged' \| 'achieved' \| 'removed'` |
| `title` | String | yes | pre-rendered short label |
| `summary` | String | no | one line, already stripped of private notes |
| `tags` | `[String]` | no | |
| `visibility` | String | yes | inherited from the source record (`private` for anything without a visibility field) |
| `sourceRevision` | Date | yes | source `updatedAt`; used to detect staleness |
| `deletedAt` | Date | no | mirrors source soft delete |

Indexes: `{ userId: 1, dayStart: -1 }`, `{ userId: 1, entityType: 1, dayStart: -1 }`, `{ userId: 1, dayKey: 1 }`, `{ userId: 1, visibility: 1, dayStart: -1 }`, text on `title, summary, tags`.

## 3. Reference graph

```mermaid
graph TD
  User --> Session
  User --> DailyLog
  User --> Habit --> HabitEntry
  User --> Platform
  Platform --> PlatformActivity
  Platform --> CompetitiveProgrammingRecord
  Platform --> ContestRecord
  Skill --> SkillMilestone
  Skill -. related .-> Project
  Skill -. related .-> Contribution
  Skill -. related .-> LearningRecord
  User --> LearningRecord
  OpenSourceProgramme --> Organisation --> Contribution
  User --> Project
  User --> Achievement
  Achievement -. optional .-> Platform
  Achievement -. optional .-> Project
  Achievement -. optional .-> Contribution
  User --> Goal
  Goal -. links .-> Skill
  Goal -. links .-> Project
  PlatformActivity -. linkedRecord .-> ContestRecord
  PlatformActivity -. linkedRecord .-> Contribution
  PlatformActivity -. linkedRecord .-> Project
```

Plain-language reading of the graph:

- **User owns everything.** Every arrow starts at `User`; nothing is shared between accounts.
- **A habit is a definition; a habit entry is a fact.** `HabitEntry` points at `Habit` for live renaming, and carries its own copy of the name, category and target so the fact survives the definition changing.
- **A platform is a definition too.** `PlatformActivity` points at `Platform` and carries `activityTypeKey` plus labelled values. `CompetitiveProgrammingRecord` and `ContestRecord` point at `Platform` and carry `platformName` snapshots.
- **Open source is a three-level chain.** Programme contains organisations; organisations contain contributions. Each contribution carries the names of both parents at the time it was written.
- **Skills reach sideways.** A skill links to projects, contributions and learning records through ID arrays. Those links are curated by me, not inferred, so a wrong link is my mistake, not a silent heuristic.
- **Achievements point outward, optionally.** An achievement can reference a platform, a project or a contribution. It never owns them, so deleting an achievement does not touch the work it celebrates.
- **Timeline events point at everything and own nothing.** They can all be thrown away and rebuilt.

## 4. Index summary and why each exists

| Collection | Index | Serves |
| --- | --- | --- |
| DailyLog | `(userId, dayKey)` unique | one journal per day, upsert by day |
| DailyLog | `(userId, dayStart desc)` | calendar and range reads |
| HabitEntry | `(userId, habitId, dayKey)` unique | idempotent completion, streak scans |
| HabitEntry | `(userId, dayStart desc)` | daily and heatmap aggregation |
| PlatformActivity | `(userId, platformId, dayStart desc)` | platform activity list |
| PlatformActivity | `(userId, dedupeKey)` unique sparse | no duplicate activity records |
| CompetitiveProgrammingRecord | `(userId, platformId, problemKey)` unique | "do not count a problem twice" |
| CompetitiveProgrammingRecord | `(userId, difficultyRank)` | problems-by-difficulty chart |
| CompetitiveProgrammingRecord | `(userId, topics)` | problems-by-topic chart |
| ContestRecord | `(userId, platformId, contestKey)` unique | no duplicate contests |
| ContestRecord | `(userId, platformId, dayStart asc)` | rating progression |
| Skill | `(userId, slug)` unique | stable identity, public API |
| Skill | `(userId, category, status)` | skills screen grouping |
| Organisation | `(userId, programmeId, slug)` unique | no duplicate org inside a programme |
| Contribution | `(userId, dedupeKey)` unique sparse | no duplicate PR/issue records |
| Achievement | `(userId, dedupeKey)` unique | duplicate prevention, manual and generated |
| Achievement | `(userId, visibility, featured desc)` | public feed ordering |
| TimelineEvent | `(userId, dayStart desc)` | timeline page 1 |
| TimelineEvent | `(userId, entityType, dayStart desc)` | filtered timeline |
| Session | `tokenHash` unique, TTL `expiresAt` | refresh rotation, automatic cleanup |

Every index above is created by Mongoose `schema.index()` so `syncIndexes()` in a migration script can reconcile them; no index is created by hand in production.

## 5. What the schema refuses to do

- **No counter fields.** No `totalProblems` on `User`, no `streakCount` on `Habit`. They are computed from records, so they cannot drift.
- **No `$set` of a status without history.** Status changes go through service methods that append history in the same write.
- **No cross-user reads.** Repository methods take `userId` first; there is no unscoped finder.
- **No unbounded embedded arrays.** Journal highlights are capped at 20 items, habit notes at 1000 characters, mentor contacts at 20, and anything date-indexed lives in its own collection.
- **No deletion of a parent with children.** A platform with activities cannot be deleted (archive instead), a programme with organisations cannot be deleted, a habit with entries cannot be deleted (archive instead). The API returns 409 with the blocking count.
