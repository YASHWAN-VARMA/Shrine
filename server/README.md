# Shrine API

CommonJS Express service for Shrine. This is phase 4 of the build: the server skeleton, authentication, the habit and journal spine, and the platform registry with generic activity. Skills, learning, competitive programming, open source, projects, achievements and goals are later phases.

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

58 tests, run against an in-memory MongoDB, covering: registration open then permanently closed, password policy and unknown-field rejection, login success and failure with identical answers for unknown email and wrong password, lockout after five failures, protected routes with missing and malformed tokens, profile updates limited to whitelisted fields, refresh rotation, refresh reuse revoking the whole token family, logout, password change revoking every session and every older access token, the 404 error shape, day-key arithmetic across timezones and a DST boundary, habit slug stability, one entry per habit per day however often it is submitted, a renamed habit keeping its old name in past entries, a habit with entries refusing deletion and archiving instead, occasional habits never counting as missed, completion and streaks computed from entries, another account's habit returning 404, journal idempotent saves, mood bounds, cursor paging, the calendar summary, a soft-deleted day being writable again, platform field keys derived from labels with duplicates refused, activity values validated for required, unknown, wrong-type and out-of-range enum values, a renamed field keeping its old label on past records, a retired field refusing new entries while old values stay readable, duplicate dedupe keys refused with the existing id, partial updates merging values, and a platform with activity refusing deletion.

## How it is put together

```
route → validate (zod) → requireAuth → controller → service → repository → model
```

- Controllers never build queries. Services never touch `req`. Repositories are the only place Mongoose is called, and every finder takes `userId` first.
- `requireAuth` is mounted on the router, not per route, so a route added later is protected by default.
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
- **Misses are computed, never stored.** A day counts as missed only if the habit was scheduled on it and the day is in the past. `occasional` habits, which is what contests are, are never scheduled, so a quiet day is neutral rather than a failure.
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

## Deliberately not here yet

Skills, learning, competitive programming, open source, projects, achievements, goals, the dashboard aggregations, exports, and the public API. Those are phases 5 to 8, in that order, per `ARCHITECTURE.md`.
