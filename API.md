# Shrine: REST API and Security

Status: phase 1 design, for review before any code is written.
Base URLs: private `https://<host>/api/v1`, public `https://<host>/api/public/v1`.
Companion documents: [ARCHITECTURE.md](ARCHITECTURE.md), [SCHEMA.md](SCHEMA.md).

---

## 1. Conventions

| Topic | Rule |
| --- | --- |
| Versioning | Path version (`/api/v1`). Breaking changes bump the path. |
| Format | JSON in, JSON out. `Content-Type: application/json`. UTF-8. |
| Auth | `Authorization: Bearer <accessToken>` on every private route except `POST /auth/register` (first run only), `POST /auth/login`, `POST /auth/refresh`. |
| Success shape | The resource, or `{ data, meta }` for lists. No wrapper object around a single resource. |
| Error shape | `{ error: { code, message, details?, requestId } }`, always. `details` is a field-level array for validation errors. |
| Dates | `dayKey` is `"YYYY-MM-DD"`. Instants are ISO 8601 UTC. Requests may send either a day key or an ISO instant where a day is meant; the server converts to the user's timezone. |
| Ids | Private routes accept and return Mongo ObjectId strings. Public routes return `slug` only. |
| Pagination | Cursor-based: `?limit=50&cursor=<opaque>`. Response `meta: { limit, nextCursor, hasMore }`. Default 50, max 200. |
| Sorting | `?sort=-dayStart` style, whitelisted per endpoint. Unknown sort fields are a 400, not a silent default. |
| Filtering | Explicit query params per endpoint (documented below). Unknown params are ignored, but unknown *values* of a known enum are a 400. |
| Idempotency | `PUT` on a day-keyed sub-resource upserts. `POST` on a resource with a `dedupeKey` returns `409` with the existing record when the key exists. `Idempotency-Key` header supported on `POST` for retry safety. |
| Rate limits | Global 300 requests/minute per user; login 5 attempts/15 minutes per IP+email; public API 60 requests/minute per IP. `429` with `Retry-After`. |
| CORS | Private API: only `CLIENT_ORIGIN`. Public API: `PUBLIC_API_ORIGINS` (comma list) plus `GET`/`OPTIONS` only. |
| Caching | Private API: `Cache-Control: no-store`. Public API: `public, max-age=300`, `ETag`. |
| Request id | `X-Request-Id` accepted or generated, echoed in the response and in the error body, logged with the error. |

### 1.1 Error codes

| HTTP | `error.code` | Meaning |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | zod rejected the body/query/params; `details` lists `{ path, message }` |
| 400 | `INVALID_DAY_KEY` | malformed or out-of-range date |
| 401 | `UNAUTHENTICATED` | missing, expired or malformed access token |
| 401 | `INVALID_CREDENTIALS` | login failed (same message for unknown email and wrong password) |
| 401 | `TOKEN_REUSED` | rotated refresh token replayed; session family revoked |
| 403 | `FORBIDDEN` | authenticated but not permitted |
| 403 | `REGISTRATION_CLOSED` | this instance already has its one account |
| 404 | `NOT_FOUND` | record does not exist **or is not yours** (never distinguished) |
| 409 | `DUPLICATE` | unique constraint hit; `details.existingId` when safe to reveal |
| 409 | `HAS_CHILDREN` | delete refused because child records exist; `details.count` |
| 422 | `UNPROCESSABLE` | structurally valid but rejected by a domain rule (e.g. status change to the same status) |
| 429 | `RATE_LIMITED` | includes `Retry-After` |
| 500 | `INTERNAL` | unexpected; generic message, full detail only in server logs |

## 2. Authentication flow

```
POST /auth/login { email, password }
  → verify argon2id hash
  → access token  (JWT, 15 min, HS256, claims: sub, sid, iat, exp)
  → refresh token (opaque 256-bit random, 30 days, httpOnly Secure SameSite=Strict cookie
                   scoped to /api/v1/auth, and also returned in the body for native clients)
  → Set-Cookie: shrine_rt=...; HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth
```

- Access token lives in memory in the SPA (never `localStorage`, never a URL). A page reload calls `POST /auth/refresh` to get a new one.
- Refresh rotates on every use: the old row in `Session` is marked `replacedByTokenHash`, and a replay of a rotated token revokes the whole `familyId` and returns `TOKEN_REUSED`.
- `POST /auth/logout` revokes the current session. `POST /auth/logout-all` revokes every session for the user.
- A password change sets `User.passwordChangedAt`; the access-token guard rejects tokens issued before it, and all sessions are revoked.
- Registration is open only while `User` is empty. After that it returns `403 REGISTRATION_CLOSED`, and the account is created by `scripts/create-user.js` on the server. This instance holds exactly one account, so the closed state is made visible rather than silent: `GET /auth/registration-status` returns `{ open: false, reason: 'single-account-instance' }`, and the login screen renders "this instance has one account" instead of showing a registration form that would fail.

## 3. Endpoint index

Private routes (`/api/v1`), all authenticated unless marked *public*.

### 3.1 Auth

| Method | Path | Returns | Notes |
| --- | --- | --- | --- |
| POST | `/auth/register` | `{ user, accessToken }` + refresh cookie | first run only; `403 REGISTRATION_CLOSED` once an account exists |
| GET | `/auth/registration-status` | `{ open, reason }` | unauthenticated, tells the UI whether to offer registration at all |
| POST | `/auth/login` | `{ user, accessToken }` + refresh cookie | rate-limited, lockout after 5 failures |
| POST | `/auth/refresh` | `{ accessToken }` | rotates refresh token |
| POST | `/auth/logout` | `204` | revokes current session |
| POST | `/auth/logout-all` | `{ revoked: n }` | revokes all sessions |
| GET | `/auth/me` | `User` (private shape) | |
| PATCH | `/auth/me` | `User` | displayName, timezone, weekStartsOn, handle, public fields, preferences |
| POST | `/auth/password` | `204` | `{ currentPassword, newPassword }`, revokes all sessions |
| GET | `/auth/sessions` | `Session[]` (no hashes) | device list: userAgent, ipHash prefix, lastUsedAt, current flag |
| DELETE | `/auth/sessions/:id` | `204` | sign one device out |

### 3.2 Dashboard and analytics

| Method | Path | Returns |
| --- | --- | --- |
| GET | `/dashboard?range=today\|week\|month\|all&date=YYYY-MM-DD` | the full dashboard object, every field computed from records (see 4.1) |
| GET | `/analytics/heatmap?from&to&metric=activity\|habits\|problems` | `[{ dayKey, value, breakdown }]` |
| GET | `/analytics/summary?from&to` | totals per module for the window |
| GET | `/search?q&types&from&to&tags&limit&cursor` | unified results with `{ entityType, entityId, title, summary, dayKey, slug? }` |
| GET | `/timeline?from&to&types&limit&cursor` | `TimelineEvent[]` newest first |
| GET | `/export?format=json\|csv&types&from&to` | streamed file (`Content-Disposition: attachment`) |

### 3.3 Daily journal

| Method | Path | Returns | Notes |
| --- | --- | --- | --- |
| GET | `/daily-logs?from&to&tags&limit&cursor` | list, newest first | |
| POST | `/daily-logs` | created log | `409 DUPLICATE` if the day exists |
| GET | `/daily-logs/:dayKey` | log or `404` | |
| PUT | `/daily-logs/:dayKey` | upserted log | idempotent save from the editor |
| PATCH | `/daily-logs/:dayKey` | updated log | partial update |
| DELETE | `/daily-logs/:dayKey` | `204` | soft delete |
| GET | `/daily-logs/calendar?from&to` | per-day summary: `{ dayKey, hasLog, mood, habitsCompleted, habitsScheduled, problemsSolved, contests }` | powers the calendar view |

### 3.4 Habits

| Method | Path | Returns | Notes |
| --- | --- | --- | --- |
| GET | `/habits?includeArchived=false` | habits with `todayStatus` | |
| POST | `/habits` | created habit | slug from name, unique per user |
| GET | `/habits/:id` | habit + stats summary | |
| PATCH | `/habits/:id` | updated habit | rename allowed; history keeps snapshots |
| POST | `/habits/:id/archive` / `/unarchive` | habit | |
| DELETE | `/habits/:id` | `204` | `409 HAS_CHILDREN` when entries exist |
| GET | `/habits/:id/entries?from&to` | entries | |
| PUT | `/habits/:id/entries/:dayKey` | upserted entry | `{ status, value?, note? }`, idempotent |
| DELETE | `/habits/:id/entries/:dayKey` | `204` | hard delete (a wrong statement about a day), logged to timeline |
| GET | `/habit-entries?from&to&habitIds` | matrix for the grid view | |
| GET | `/habits/stats?from&to&granularity=day\|week\|month` | completion rates, per habit and overall | |
| GET | `/habits/:id/streak` | `{ current, longest, lastCompletedOn, unit }` | computed, never stored |

### 3.5 Platforms and activity

| Method | Path | Returns | Notes |
| --- | --- | --- | --- |
| GET | `/platforms?includeArchived=false` | platforms + activity counts | |
| POST | `/platforms` | created platform | |
| GET | `/platforms/:id` | platform with `activityTypes` | |
| PATCH | `/platforms/:id` | updated platform | |
| POST | `/platforms/:id/archive` | platform | |
| DELETE | `/platforms/:id` | `204` | `409 HAS_CHILDREN` with count |
| POST | `/platforms/:id/activity-types` | updated platform | add a custom field |
| PATCH | `/platforms/:id/activity-types/:key` | updated platform | label/unit/options; key immutable |
| POST | `/platforms/:id/activity-types/:key/retire` | updated platform | hides from new entries, keeps old data labelled |
| GET | `/platforms/:id/activities?from&to&activityTypeKey&limit&cursor` | activities | |
| POST | `/platforms/:id/activities` | created activity | validated against `activityTypes`; `dedupeKey` supported |
| GET | `/platform-activities?from&to&platformId&activityTypeKey&limit&cursor` | cross-platform list | |
| GET | `/platform-activities/:id` | activity | |
| PATCH | `/platform-activities/:id` | activity | `values` merged by key, labels re-snapshotted on change |
| DELETE | `/platform-activities/:id` | `204` | soft delete |

### 3.6 Skills

| Method | Path | Returns | Notes |
| --- | --- | --- | --- |
| GET | `/skills?category&status&visibility&limit&cursor` | skills grouped by category | |
| POST | `/skills` | created skill | seeds `statusHistory[0]` |
| GET | `/skills/:id` | skill + milestones + linked records | |
| PATCH | `/skills/:id` | updated skill | **rejects `status`** (use `/status`) |
| POST | `/skills/:id/status` | updated skill | `{ status, note?, evidenceUrl? }` appends to `statusHistory` |
| DELETE | `/skills/:id` | `204` | soft delete |
| GET | `/skills/:id/timeline` | `[{ dayKey, kind, title, detail }]` | status changes + milestones merged |
| GET | `/skills/:id/milestones` | milestones | |
| POST | `/skills/:id/milestones` | created milestone | |
| PATCH | `/skills/:id/milestones/:milestoneId` | updated milestone | |
| DELETE | `/skills/:id/milestones/:milestoneId` | `204` | |

### 3.7 Learning

| Method | Path | Returns |
| --- | --- | --- |
| GET | `/learning?status&skillId&limit&cursor` | records |
| POST | `/learning` | created record |
| GET | `/learning/:id` | record |
| PATCH | `/learning/:id` | updated record (status changes append to `statusHistory`) |
| DELETE | `/learning/:id` | `204` |
| POST | `/learning/:id/milestones` | created milestone |
| PATCH | `/learning/:id/milestones/:milestoneId` | updated milestone |
| DELETE | `/learning/:id/milestones/:milestoneId` | `204` |

### 3.8 Competitive programming

| Method | Path | Returns | Notes |
| --- | --- | --- | --- |
| GET | `/cp/problems?platformId&difficulty&topic&from&to&limit&cursor` | problems | |
| POST | `/cp/problems` | created problem | `409 DUPLICATE` with existing id on the same problem |
| GET | `/cp/problems/:id` | problem | |
| PATCH | `/cp/problems/:id` | problem | |
| DELETE | `/cp/problems/:id` | `204` | |
| GET | `/cp/contests?platformId&from&to&limit&cursor` | contests | |
| POST | `/cp/contests` | created contest | `ratingDelta` computed server-side |
| GET | `/cp/contests/:id` | contest | |
| PATCH | `/cp/contests/:id` | contest | |
| DELETE | `/cp/contests/:id` | `204` | |
| GET | `/cp/stats?from&to&platformId` | `{ problemsOverTime, byDifficulty, byTopic, ratingSeries, platformActivity, totals }` | chart-ready |

### 3.9 Open source

| Method | Path | Returns |
| --- | --- | --- |
| GET | `/opensource/programmes` | programmes with org and contribution counts |
| POST | `/opensource/programmes` | created programme |
| PATCH | `/opensource/programmes/:id` | updated programme |
| DELETE | `/opensource/programmes/:id` | `204` or `409 HAS_CHILDREN` |
| GET | `/opensource/programmes/:id/organisations` | organisations |
| POST | `/opensource/organisations` | created organisation (`programmeId` required) |
| GET | `/opensource/organisations/:id` | organisation + contributions |
| PATCH | `/opensource/organisations/:id` | updated organisation |
| DELETE | `/opensource/organisations/:id` | `204` or `409 HAS_CHILDREN` |
| GET | `/opensource/contributions?organisationId&programmeId&kind&from&to&limit&cursor` | contributions |
| POST | `/opensource/contributions` | created contribution |
| PATCH | `/opensource/contributions/:id` | updated contribution |
| DELETE | `/opensource/contributions/:id` | `204` |
| GET | `/opensource/stats?from&to` | counts by kind, by programme, by organisation, merged PR timeline |

### 3.10 Projects, achievements, goals

| Method | Path | Returns | Notes |
| --- | --- | --- | --- |
| GET | `/projects?status&technology&visibility&limit&cursor` | projects | |
| POST | `/projects` | created project | |
| GET | `/projects/:id` | project + achievements + linked skills | |
| PATCH | `/projects/:id` | project | status changes append to `statusHistory` |
| DELETE | `/projects/:id` | `204` | soft delete |
| GET | `/achievements?category&visibility&from&to&limit&cursor` | achievements | |
| POST | `/achievements` | created achievement | `dedupeKey` derived if absent |
| GET | `/achievements/:id` | achievement | |
| PATCH | `/achievements/:id` | achievement | |
| DELETE | `/achievements/:id` | `204` | |
| GET | `/achievements/suggestions` | candidate achievements derived from records, **not stored** | `{ ruleKey, title, reason, evidenceRefs }` |
| POST | `/achievements/from-suggestion` | created achievement | `{ ruleKey, accepted: true }`, `409` if already created |
| POST | `/achievements/:id/visibility` | achievement | `{ visibility, shareSlug? }` |
| GET | `/goals?status&scope` | goals with current progress | |
| POST | `/goals` | created goal | |
| PATCH | `/goals/:id` | goal | |
| POST | `/goals/:id/progress` | goal | `{ dayKey, value, note }` appended |
| DELETE | `/goals/:id` | `204` | |

## 4. Response shapes that matter

### 4.1 `GET /dashboard`

Every field is computed from stored records for the requested range. No field is stored, none is defaulted to a demo value, and an empty account returns zeros with empty arrays, not sample data.

```json
{
  "range": "week",
  "from": "2026-12-14",
  "to": "2026-12-20",
  "today": { "dayKey": "2026-12-20", "hasLog": true, "mood": 4, "energy": 3 },
  "habits": {
    "scheduled": 42, "completed": 31, "missed": 6, "skipped": 5,
    "completionRate": 0.738,
    "byHabit": [{ "habitId": "...", "name": "Gym", "scheduled": 7, "completed": 6, "streak": 4 }]
  },
  "problems": { "solved": 12, "byDifficulty": { "easy": 5, "medium": 6, "hard": 1 }, "byPlatform": [{ "platform": "LeetCode", "count": 9 }] },
  "contests": [{ "contestId": "...", "name": "Starters 210", "platform": "CodeChef", "dayKey": "2026-12-17", "ratingDelta": 24 }],
  "openSource": { "prsOpened": 3, "prsMerged": 2, "issuesOpened": 1, "contributions": 6 },
  "learning": { "activeTopics": 2, "milestonesCompleted": 3, "byTopic": [] },
  "achievements": [{ "id": "...", "title": "Solved 300 LeetCode problems", "dayKey": "2026-12-19" }],
  "goals": [{ "id": "...", "title": "500 problems by June", "current": 312, "target": 500, "dueOn": "2027-06-30" }],
  "journalDays": 5,
  "heatmap": [{ "dayKey": "2026-12-14", "value": 4 }]
}
```

### 4.2 `GET /cp/stats`

```json
{
  "totals": { "problems": 312, "contests": 24, "activeDays": 96 },
  "problemsOverTime": [{ "dayKey": "2026-12-01", "count": 3, "cumulative": 298 }],
  "byDifficulty": [{ "difficulty": "easy", "count": 120 }, { "difficulty": "medium", "count": 160 }, { "difficulty": "hard", "count": 32 }],
  "byTopic": [{ "topic": "graphs", "count": 41 }],
  "ratingSeries": [{ "platform": "CodeChef", "points": [{ "dayKey": "2026-11-02", "rating": 1580, "contest": "Starters 198" }] }],
  "platformActivity": [{ "platform": "LeetCode", "problems": 210, "contests": 6 }]
}
```

### 4.3 Public API

| Method | Path | Returns |
| --- | --- | --- |
| GET | `/public/v1/profile` | `{ handle, displayName, headline, bio, links, counts }` |
| GET | `/public/v1/skills` | public skills: `{ name, category, status, proficiency, startedOn, lastPracticedOn, evidence }` |
| GET | `/public/v1/projects` | public projects: `{ slug, name, summary, description, technologies, repoUrl, liveUrl, startedOn, completedOn, status, role }` |
| GET | `/public/v1/projects/:slug` | one project |
| GET | `/public/v1/achievements` | public achievements: `{ slug, title, description, dayKey, category, evidence, featured }` |
| GET | `/public/v1/contributions` | public contributions: `{ programme, organisation, kind, title, url, dayKey, mergedOn }` |
| GET | `/public/v1/milestones` | selected competitive milestones: `{ platform, title, dayKey, ratingAfter?, rank?, url? }` |
| GET | `/public/v1/feed` | combined newest-first public items for a portfolio landing page |
| GET | `/public/v1/share/:slug` | one unlisted item (`Cache-Control: no-store`, `X-Robots-Tag: noindex`) |

Public API rules, enforced in code rather than by convention:

- Only `GET`. A non-GET on the public router returns `405`.
- Only records with `visibility: 'public'` (or the matching `shareSlug`). No `?includePrivate` exists.
- Only whitelisted fields, built by `serializers/public/*.serializer.js`. `_id`, `userId`, `email`, `notes`, `description` of private records, habit data, journal data, session data and every internal metric are absent by construction.
- Slugs only, never internal ids. `404` for anything not public, with no hint that a private record exists.
- Rate limited, ETagged, cached for 5 minutes, CORS restricted to `PUBLIC_API_ORIGINS`.
- No aggregate endpoint reveals counts of private records.

## 5. Security and data ownership

### 5.1 Passwords and tokens

- **Hashing:** argon2id (`memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`, the OWASP baseline), with a per-hash salt. `bcrypt` (cost 12) is an acceptable fallback if argon2 native builds are a problem on the host; the decision is made once, in `auth.service.js`, not per call.
- **Never returned:** `passwordHash` has `select: false`; a serializer that includes it is a test failure.
- **Access tokens:** JWT HS256, 15 minutes, `SECRET` at least 32 random bytes from env, claims `{ sub, sid }`. Verified signature, `exp`, `iat`, and `sub` exists, and `iat` is after `passwordChangedAt`.
- **Refresh tokens:** 256-bit random, stored as SHA-256 only, httpOnly + Secure + SameSite=Strict cookie, path-scoped to `/api/v1/auth`, rotated on every use, replay revokes the family.
- **Lockout:** 5 failed logins per email+IP sets `lockedUntil` for 15 minutes. The response is identical for unknown email and wrong password.

### 5.2 Route protection and ownership

- `requireAuth` is mounted on the `/api/v1` router itself, not per route, so a new route is protected by default. The three public auth routes are mounted before it explicitly.
- Every repository method takes `userId` and puts it in the filter. There is no `findById` without a scope.
- A record that belongs to someone else returns `404`, never `403`. The existence of another user's record is not disclosed.
- Ownership is also enforced on writes: `updateOne({ _id, userId }, ...)` reports `matchedCount: 0` when the record is not yours, which the service turns into `404`.

### 5.3 Input validation

- **zod** schemas for body, query and params on every mutating route, and for query on every list route. Unknown keys are stripped (`.strict()` where a typo should fail loudly, e.g. auth payloads).
- **Mongoose validators** as a second line: enums, string lengths, numeric ranges, `dayKey` regex plus a real calendar check.
- **NoSQL injection:** query values are coerced to expected primitive types, and `mongoose.set('sanitizeFilter', true)` is on, so `{ "$gt": "" }` arriving as a value cannot become an operator. Objects where a string is expected are rejected by zod before Mongoose sees them.
- **No mass assignment:** update services build an explicit whitelist of assignable fields per model. `userId`, `slug`, `createdAt` and history arrays are not assignable from a request body.
- **Body size limit:** `express.json({ limit: '1mb' })`; exports are the only large payloads, and they are responses.
- **Prototype pollution:** `req.body` is validated by zod and merged with `Object.create(null)`-safe helpers; `__proto__` and `constructor` keys are rejected.

### 5.4 Transport and headers

- `helmet` with a strict CSP for the API host (the SPA is served separately), `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, HSTS in production.
- CORS allowlist only, `credentials: true` for the private origin (refresh cookie), never `*` with credentials.
- CSRF: refresh and logout are the only cookie-authenticated routes, both `POST`, both `SameSite=Strict`, both additionally requiring a custom `X-Requested-With: shrine` header that a cross-site form cannot set. The private API itself is bearer-token only, so it is not CSRF-able.
- TLS terminated at the host; `trust proxy` set so rate limits see the real IP.

### 5.5 Environment and secrets

- `.env` is gitignored; only `.env.example` with names and placeholder values is committed.
- `config/env.js` validates required variables at boot and refuses to start if any is missing or malformed (fail closed, not "undefined works for now").
- No secret is ever sent to the browser. The frontend gets `VITE_API_BASE_URL` and nothing else.
- MongoDB credentials live only in `MONGODB_URI` on the server. Logs redact the URI, cookies, tokens and password fields through a pino redaction list.
- `NODE_ENV=production` disables stack traces in responses and enables secure cookies only.

### 5.6 Data ownership and portability

- The data is Yash's: every record is exportable as JSON, and every table-shaped collection as CSV.
- Backup: `scripts/backup.js` runs `mongodump` to a timestamped archive; `scripts/restore.js` restores it. A documented cron line and a monthly off-site copy is the strategy; no in-app scheduler.
- Deletion: soft by default, so a mistake is recoverable. A documented `purge` script hard-deletes only records soft-deleted more than 30 days ago, and it is never exposed over HTTP.
- The public API can be turned off entirely with `PUBLIC_API_ENABLED=false`, which unmounts the router.

### 5.7 What the public API must never expose

| Never public | Why |
| --- | --- |
| Journal entries, highlights, challenges, personal notes | The most private content in the app |
| Habit definitions, completions, streaks | Health and routine data |
| Mood and energy ratings | Personal wellbeing |
| Email, password hash, sessions, IP hashes, user agent | Account security |
| Any record with `visibility: 'private'` | The whole point of the control |
| Internal `_id`, `userId`, `dedupeKey`, `sourceRevision` | Identifiers that let someone enumerate or probe |
| Aggregates that reveal private volume (e.g. "1,204 journal entries") | Leaks behaviour even without content |
| Export endpoints | Bulk data, private by definition |

## 6. `.env.example` (the committed shape)

```
# server
NODE_ENV=development
PORT=5000
CLIENT_ORIGIN=http://localhost:5173

# database
MONGODB_URI=mongodb://127.0.0.1:27017/shrine

# auth
JWT_SECRET=change-me-32-bytes-minimum
JWT_EXPIRES_IN=15m
REFRESH_TOKEN_DAYS=30
COOKIE_DOMAIN=
IP_HASH_PEPPER=change-me

# public api
PUBLIC_API_ENABLED=true
PUBLIC_API_ORIGINS=http://localhost:3000

# logging
LOG_LEVEL=info
```

```
# client/.env.example
VITE_API_BASE_URL=http://localhost:5000/api/v1
```

## 7. Settled with Yash

All three questions this design opened are answered. Nothing here is waiting on a decision.

1. **Name.** The product and the repository are both **Shrine**. An earlier draft of these documents used a different working name; that name is gone.
2. **One account.** Only his. Registration is open while the user table is empty and closes permanently after the first account, with the closed state reported explicitly (see section 2), not left to fail on submit.
3. **Competitive programming is authoritative.** Problems live in `CompetitiveProgrammingRecord`, contests in `ContestRecord`, and both are counted only there. `Platform` is a registry of sites plus the field definitions for each one, and `PlatformActivity` covers the platforms and custom activities that have no typed model. The same problem cannot be counted twice, because only one collection holds problems.
