# Shrine API

CommonJS Express service for Shrine. The server: the skeleton, authentication, the habit and journal spine, the platform registry, skills and learning, competitive programming and open source, projects, achievements and goals, the read layer (dashboard, analytics, search, timeline, exports) and the read-only public API.

## What runs today

### Auth

| Endpoint | Auth | What it does |
| --- | --- | --- |
| `GET /health` | none | Liveness: the process is up |
| `GET /ready` | none | Readiness: the database answers a ping |
| `GET /api/v1/auth/registration-status` | none | `{ open, reason }`, so the UI knows whether to offer registration at all |
| `POST /api/v1/auth/register` | none | Creates the single account. `403 REGISTRATION_CLOSED` once one exists |
| `POST /api/v1/auth/login` | none | Access token in the body, refresh token in an httpOnly cookie |
| `POST /api/v1/auth/refresh` | cookie | Rotates the refresh token, returns a new access token |
| `POST /api/v1/auth/logout` | bearer | Revokes the current session |
| `POST /api/v1/auth/logout-all` | bearer | Revokes every session |
| `GET /api/v1/auth/me` | bearer | The account, without the password hash |
| `PATCH /api/v1/auth/me` | bearer | Profile fields from a whitelist only |
| `POST /api/v1/auth/password` | bearer | Changes the password, revokes every session |
| `GET /api/v1/auth/sessions` | bearer | Active sessions, with the current one flagged |
| `DELETE /api/v1/auth/sessions/:id` | bearer | Signs one device out |

### Habits

| Endpoint | What it does |
| --- | --- |
| `GET /api/v1/habits?includeArchived=` | Habits with today's status for each |
| `POST /api/v1/habits` | Creates a habit; the slug is derived from the name and stays stable |
| `GET /api/v1/habits/:id` | One habit |
| `PATCH /api/v1/habits/:id` | Renames or reconfigures; history is untouched |
| `POST /api/v1/habits/:id/archive`, `/unarchive` | Hides from daily entry, keeps every entry |
| `DELETE /api/v1/habits/:id` | Only when it has no entries, otherwise `409 HAS_CHILDREN` |
| `PUT /api/v1/habits/:id/entries/:dayKey` | Idempotent completion: one row per habit per day |
| `DELETE /api/v1/habits/:id/entries/:dayKey` | Removes a wrong statement about a day |
| `GET /api/v1/habits/entries?from&to&habitIds` | Range read for the grid |
| `GET /api/v1/habits/stats?from&to` | Completion, misses and streaks, computed from entries |
| `GET /api/v1/habits/:id/streak` | Current and longest streak |

### Daily journal

| Endpoint | What it does |
| --- | --- |
| `GET /api/v1/daily-logs/:dayKey` | The day, or `{ exists: false }` without creating one |
| `PUT /api/v1/daily-logs/:dayKey` | Idempotent save from the editor |
| `PATCH /api/v1/daily-logs/:dayKey` | Partial update |
| `DELETE /api/v1/daily-logs/:dayKey` | Soft delete; the day can be written again |
| `GET /api/v1/daily-logs?from&to&tags&limit&cursor` | Newest first, cursor paged |
| `GET /api/v1/daily-logs/calendar?from&to` | Per day: has a log, mood, habits completed and scheduled |

### Platforms and activity

| Endpoint | What it does |
| --- | --- |
| `GET /api/v1/platforms?includeArchived=` | Platforms with an activity count and last active day for the window |
| `POST /api/v1/platforms` | Creates a platform with its field definitions; the slug is derived and stable |
| `GET /api/v1/platforms/:id` | One platform and its fields |
| `PATCH /api/v1/platforms/:id` | Name, kind, module, url, handle, description, order |
| `POST /api/v1/platforms/:id/archive`, `/unarchive` | Hides it from entry, keeps every activity |
| `DELETE /api/v1/platforms/:id` | Only when it has no activity, otherwise `409 HAS_CHILDREN` |
| `POST /api/v1/platforms/:id/activity-types` | Adds a custom field |
| `PATCH /api/v1/platforms/:id/activity-types/:key` | Renames a field or changes its unit, options or required flag |
| `POST /api/v1/platforms/:id/activity-types/:key/retire` | Stops new entries using the field, keeps old values readable |
| `POST /api/v1/platforms/:id/activities` | Records an activity, validated against the platform's fields |
| `GET /api/v1/platforms/activities?from&to&platformId` | Cross-platform activity list, cursor paged |
| `PATCH /api/v1/platforms/activities/:activityId` | Merges values by key rather than replacing them |
| `DELETE /api/v1/platforms/activities/:activityId` | Soft delete |

### Skills

| Endpoint | What it does |
| --- | --- |
| `GET /api/v1/skills?category&status&visibility` | Skills, filtered |
| `POST /api/v1/skills` | Creates a skill; the first status entry is seeded |
| `GET /api/v1/skills/:id` | Skill with its milestones |
| `PATCH /api/v1/skills/:id` | Everything except status, which has its own endpoint |
| `POST /api/v1/skills/:id/status` | Appends a status change to the history |
| `GET /api/v1/skills/:id/timeline` | Status changes and milestones, in date order |
| `POST`, `PATCH`, `DELETE /api/v1/skills/:id/milestones` | Dated progress steps |
| `DELETE /api/v1/skills/:id` | Soft delete |

### Learning

| Endpoint | What it does |
| --- | --- |
| `GET /api/v1/learning?status&skillId` | Topics, filtered |
| `POST /api/v1/learning` | Creates a topic with its first status entry |
| `GET /api/v1/learning/:id` | One topic |
| `PATCH /api/v1/learning/:id` | Updates fields; a new `status` here is recorded as a change, not an overwrite |
| `POST /api/v1/learning/:id/status` | The dedicated status change |
| `POST`, `PATCH`, `DELETE /api/v1/learning/:id/milestones` | Dated milestones |
| `DELETE /api/v1/learning/:id` | Soft delete |

### Competitive programming

| Endpoint | What it does |
| --- | --- |
| `GET /api/v1/cp/problems?platformId&difficulty&topic&from&to` | Problems, cursor paged |
| `POST /api/v1/cp/problems` | Records a solved problem; `409 DUPLICATE` names the existing record |
| `GET`, `PATCH`, `DELETE /api/v1/cp/problems/:id` | One problem |
| `GET /api/v1/cp/contests?platformId&from&to` | Contests, cursor paged |
| `POST /api/v1/cp/contests` | Records a contest; the rating change is computed, never accepted |
| `GET`, `PATCH`, `DELETE /api/v1/cp/contests/:id` | One contest |
| `GET /api/v1/cp/stats?from&to` | Problems over time, by difficulty, by topic, rating series, platform activity, totals |

### Open source

| Endpoint | What it does |
| --- | --- |
| `GET`, `POST /api/v1/opensource/programmes` | Programmes, with organisation counts |
| `GET`, `PATCH`, `DELETE /api/v1/opensource/programmes/:id` | One programme; deletion refused while organisations exist |
| `GET`, `POST /api/v1/opensource/organisations` | Organisations, filtered by programme and status |
| `GET`, `PATCH`, `DELETE /api/v1/opensource/organisations/:id` | One organisation; deletion refused while contributions exist |
| `GET`, `POST /api/v1/opensource/contributions` | Contributions, filtered by organisation, programme, kind and dates |
| `GET`, `PATCH`, `DELETE /api/v1/opensource/contributions/:id` | One contribution |
| `GET /api/v1/opensource/stats?from&to` | Counts by kind, programme and organisation, and merged PRs per day |

### Projects

| Endpoint | What it does |
| --- | --- |
| `GET /api/v1/projects?status&technology&visibility` | Projects, filtered |
| `POST /api/v1/projects` | Creates a project with its first status entry |
| `GET /api/v1/projects/:id` | Project with its linked achievements |
| `PATCH /api/v1/projects/:id` | Fields, and a status change appended to the history |
| `DELETE /api/v1/projects/:id` | Soft delete |

### Achievements

| Endpoint | What it does |
| --- | --- |
| `GET /api/v1/achievements?category&visibility&from&to` | Achievements, cursor paged |
| `POST /api/v1/achievements` | Creates one; the same title on the same day is refused |
| `POST /api/v1/achievements/:id/visibility` | Private, unlisted or public; unlisted needs a share slug |
| `GET /api/v1/achievements/suggestions` | Milestones your records already earn, computed and not stored |
| `POST /api/v1/achievements/from-suggestion` | Accepts one, re-derived from the records at that moment |
| `GET`, `PATCH`, `DELETE /api/v1/achievements/:id` | One achievement |

### Goals

| Endpoint | What it does |
| --- | --- |
| `GET /api/v1/goals?status&scope` | Goals with current value, remaining and percent |
| `POST /api/v1/goals` | Creates a goal |
| `PATCH /api/v1/goals/:id` | Fields and status |
| `POST /api/v1/goals/:id/progress` | Appends a progress entry; reaching the target closes the goal |
| `GET`, `DELETE /api/v1/goals/:id` | One goal |

### Dashboard and analytics

| Endpoint | What it does |
| --- | --- |
| `GET /api/v1/dashboard?range=today\|week\|month\|all&date` | The whole dashboard for the range, every field computed from records |
| `GET /api/v1/analytics/heatmap?from&to&metric=activity\|habits\|problems` | One row per day, zeros included, with a per-kind breakdown |
| `GET /api/v1/analytics/summary?from&to` | Totals per module for a window, without the per-item lists |

### Search and timeline

| Endpoint | What it does |
| --- | --- |
| `GET /api/v1/search?q&types&from&to&limit&cursor` | One merged result list across nine collections, cursor paged |
| `GET /api/v1/timeline?from&to&types&limit&cursor` | Everything that happened, newest first, assembled from the records |

### Export

| Endpoint | What it does |
| --- | --- |
| `GET /api/v1/export?format=json\|csv&types&from&to` | Streamed attachment: a JSON envelope per collection, or one collection flattened to CSV |

## Running it

```bash
cp .env.example .env      # then fill JWT_SECRET and IP_HASH_PEPPER
npm install
npm run dev               # or: npm start
```

Create the account on the server, once:

```bash
npm run create-user -- --email you@example.com --display-name "Yash"
# prompts for the password, or pass --password (not recommended: it lands in shell history)
```

## Tests

```bash
npm test
```

131 tests, run against an in-memory MongoDB. The read layer adds: an empty account returning zeros and empty lists rather than sample data, the dashboard counting a journal day, a habit completion, a problem and a merged PR from the rows that exist, the heatmap covering every day in the window with zeros for quiet ones, the metric choosing which measure counts, a backwards window refused with `400 INVALID_RANGE`, search finding a journal entry and a problem by substring, regex characters treated as literal text, an unknown search type refused, the timeline merging modules newest first and paging without repeating a row, a JSON export envelope with the requested collections only, a CSV export with its fixed column order in the headers, CSV refused for more than one collection, and an unknown collection refused.

## How it is put together

```
route → validate (zod) → requireAuth → controller → service → repository → model
```

- Controllers never build queries. Services never touch `req`. Repositories are the only place Mongoose is called, and every finder takes `userId` first.
- `requireAuth` is mounted on the module router, not per route, so a route added later is protected by default. The one exception is the cross-module read router, which is mounted at `/api/v1` itself: it carries `requireAuth` per route, because a blanket middleware there would answer `401` for an unknown path that should be a `404`.
- Errors leave through one middleware, in one shape: `{ error: { code, message, details?, requestId } }`.
- `config/env.js` validates every environment variable at boot and refuses to start if one is missing.

## Auth decisions

- **argon2id** at the OWASP baseline (19 MiB, 2 iterations, 1 lane). The hash is `select: false` and stripped in `toJSON`, so a response cannot carry it.
- **Access token**: JWT HS256, 15 minutes, `{ sub, sid }`. Verified signature, expiry, live session, and issued after the last password change.
- **Refresh token**: 256 random bits, stored as a SHA-256 hash, in an httpOnly + SameSite=Strict cookie scoped to `/api/v1/auth`. Rotated on every use. A replay of a rotated token revokes the whole family.
- **Lockout**: five consecutive failures lock the account for 15 minutes, and the lock is checked before the password so a correct password cannot slip through.
- **One account**: registration is open only while the user table is empty. After that, the closed state is reported (`registration-status`) instead of a form that fails on submit.
- **IP addresses** are stored only as a peppered hash.

## Habit and journal decisions

- **Snapshots, not joins.** A `HabitEntry` copies `habitName`, `habitCategory`, `targetValue`, `unit` and the frequency it was scheduled under at the moment it is written. Renaming "Gym" to "Strength training" changes today's list and leaves March reading "Gym".
- **The slug is the identity.** A rename keeps the slug, so links and exports do not move; two habits with the same name get `reading` and `reading-2`.
- **Misses are computed, never stored.** A day counts as missed only if the habit was scheduled on it, the day is in the past, and the habit existed then: a habit created today reports zero misses for the last month, not thirty. An entry on an earlier day (a backfill) moves the start of the window back to that day. `occasional` habits, which is what contests are, are never scheduled, so a quiet day is neutral rather than a failure.
- **Streaks are computed on read** from the entries, so they cannot drift. Today never breaks a streak, because today may still be completed.
- **One row per habit per day**, enforced by a partial unique index, so a double submit or a retried request is one entry. Habits that allow several entries a day are exempt, keyed on a snapshot field rather than a join.
- **Journal days are unique too**, and the unique index is partial on live rows, so a deleted day can be written again.
- **Days are timezone-aware.** `dayKey` (`2026-12-20`) carries identity, `dayStart` carries the UTC instant of that day's midnight in the user's timezone (18:30 UTC the day before for IST). All range queries use `dayStart`; nothing computes a day from the browser clock.

## Platform decisions

- **A platform is a registry plus field definitions, not a data store.** Its `module` says which typed module owns its data: `cp` for LeetCode, CodeChef and Codeforces, `github`, `opensource`, or `activity` for everything else. This phase implements `activity`, the generic path.
- **Field keys are the contract.** A key is derived from the label once, then frozen: labels can be renamed, keys cannot. `PATCH` on a field never touches `key`.
- **Retire, do not delete.** A retired field stops appearing in new entries and every old value stays readable, with its original label.
- **Values carry their own labels.** The client sends `{ key, value }`; the server resolves label, type and unit from the definition and copies them onto the record. Renaming "Problems solved" to "Tasks completed" leaves old records reading "Problems solved".
- **Validation is per field**: unknown keys, missing required values, wrong types, non-http URLs and values outside an enum's options are all rejected in one pass, so the UI can show every problem at once.
- **A partial update merges.** Sending one field updates that field and leaves the rest, which is what makes an edit form safe.
- **Dedupe keys are optional but unique per account**, so an importer can be written later without inventing a second identity for the same act.
- **`npm run seed-catalog <userId>`** creates the four platforms from the spec with their fields. Definitions only, no records, no counts.

## Skill and learning decisions

- **Status is append-only.** `Skill.status` is the current value and `statusHistory` is the record. `PATCH` rejects `status` outright, so the only way to move a skill is `POST /:id/status`, which writes both in one document update. A learning topic accepts `status` in a `PATCH` but records it as a history entry, not an overwrite.
- **Proficiency is a self-rating, never derived.** Zero to five, set by hand. Nothing infers mastery from time spent, which is what the spec asked for.
- **Milestones are separate records for skills**, because a skill's timeline is the point and it grows; they are embedded for a learning topic, where there are only ever a few.
- **The timeline is assembled on read** from status changes plus milestones, sorted by day, so it cannot drift from the records behind it.
- **A same-status change is refused** with `422 SAME_STATUS` rather than silently adding a duplicate entry to the history.

## Competitive programming and open source decisions

- **One home for problems and contests.** `CompetitiveProgrammingRecord` and `ContestRecord` are the only collections where these are counted, which is what the spec asked for and what stops double counting across platform fields and the dashboard.
- **Identity is a computed key.** A problem is `platform:problem-slug`, a contest is `platform:contest-slug`, both unique per account. A deliberate re-solve sets `isRevisit`, which folds the day into the key so it is a new record rather than a duplicate.
- **The rating change is derived**, recomputed from before and after on every write, and rejected if a client sends it.
- **Difficulty has two forms**: the platform's own label, and a 1 to 10 rank so one chart can compare LeetCode and CodeChef.
- **The rating series is the contest collection**, sorted by day. There is no separate rating table to drift.
- **Open source is three levels**: programme, organisation, contribution. An organisation belongs to one programme, because application status, mentors and result are per programme per organisation.
- **Contributions snapshot the organisation and programme names**, so renaming an organisation never rewrites what was contributed to at the time.

## Two bugs worth recording

0. Running the server by hand (not the suite) found the worst bug so far. `mongoose.set('sanitizeFilter', true)` wraps every plain-object filter value in `$eq` to block operator injection, which also turned every legitimate `{ $gte: dayKey }` range into `{ $eq: { $gte: dayKey } }`: every authenticated request failed with a 400 CastError. The suite never saw it, because tests connected to Mongo directly and never loaded the server's Mongoose globals. The setting is now off, with the reason written next to it, and the globals live in `config/mongooseSettings.js`, applied by both the server and `tests/setup.js`. `tests/runtime.test.js` asserts the globals and makes one authenticated request, which is the call that broke.


1. A Mongo text index treats a field named `language` as its language override, so every problem write failed with `found language override field in document with non-string type`. The index now sets `language_override: 'textLanguage'`.
2. A compound sparse unique index still indexes documents where only one of its fields exists, so a second contribution with no `dedupeKey` collided on `(userId, null)`. Both dedupe indexes are now partial on the key actually being a string.

## Project, achievement and goal decisions

- **Status histories are append-only** for projects, so "paused, then finished" stays in the record.
- **Achievements are deduplicated by a key, not by eyeballing.** A manual one gets `manual:<hash of title and day>`; a generated one gets `rule:<ruleKey>`, which makes the same milestone impossible to create twice no matter how often the generator runs.
- **Suggestions are computed, never stored.** `GET /achievements/suggestions` reads the problem, contest, merged-PR and completed-project records and returns what those records already earn. Accepting one re-derives the list at that moment, so a rule that no longer holds is refused instead of creating a false achievement.
- **Visibility lives on the record**, and an unlisted achievement must carry a share slug, because otherwise "unlisted" would be a dead end.
- **Goal progress is a log.** The current value is the last entry, so a wrong number is corrected by appending a right one, and the mistake stays visible.

## Read layer decisions

- **Nothing on the dashboard is stored.** Every number is an aggregation over the records for the requested range, run in parallel, so a corrected record corrects the dashboard on the next read. An empty account returns zeros and empty arrays, never sample data.
- **The dashboard is cached for 30 seconds per user and range**, in memory. The cache is off under `NODE_ENV=test`, where a read has to see a row written a millisecond earlier.
- **The heatmap has no event collection behind it.** `ARCHITECTURE.md` sketched a `TimelineEvent` collection; the timeline and the heatmap are instead assembled on read from the records themselves, so there is no second copy of the truth to drift. At one person's scale that is cheaper than maintaining an index, and it cannot disagree with the data it shows.
- **The heatmap window is capped at 400 days**, so `range=all` does not ship 9,000 empty days. `/analytics/heatmap` takes explicit dates for anything older.
- **Search is a literal substring match per collection**, escaped so a user's `.*` stays three characters. Each collection is queried with the same pattern, bounded by the day range and capped, then the results are merged into one ordered list.
- **One result shape across nine collections**: `{ entityType, entityId, title, summary, dayKey, link? }`, so a client renders a mixed list without knowing which collection a row came from.
- **Paging is a cursor over `(dayKey, entityType, entityId)`**, not an offset, so a row inserted between two requests cannot duplicate or skip a result.
- **Exports stream.** JSON is one envelope written document by document from a Mongoose cursor; CSV is one collection at a time with its column order sent in `X-Export-Columns`, because a spreadsheet import should not have to guess.
- **CSV is one collection per file.** Merging collections into one sheet would mean inventing a superset of columns; the JSON envelope is the multi-collection format.
- **Skills and goals export in full** rather than by date, because neither has a single day that represents it.

## Deliberately not here yet

## Public API

Mounted at `/public/v1` before `requireAuth`, so no request carries a user. Off unless `PUBLIC_API_ENABLED=true`.

| Method | Path | Returns |
| --- | --- | --- |
| GET | `/public/v1/profile` | handle, display name, headline, bio, links and counts of published records |
| GET | `/public/v1/skills` | published skills |
| GET | `/public/v1/projects` | published projects |
| GET | `/public/v1/projects/:slug` | one published project |
| GET | `/public/v1/achievements` | published achievements |
| GET | `/public/v1/contributions` | published open-source contributions |
| GET | `/public/v1/milestones` | published contest results |
| GET | `/public/v1/feed` | published items newest first, for a landing page |
| GET | `/public/v1/share/:slug` | one unlisted item, `no-store` and `noindex` |

The gate in `middleware/publicApi.js` answers `404` while the flag is off, `405` with `Allow: GET` for any other method, and sets the cache and CORS headers. `serializers/public/` names every published field by hand.
