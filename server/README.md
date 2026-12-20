# Shrine API

CommonJS Express service for Shrine. This is phase 3 of the build: the server skeleton, authentication, and the habit and journal spine. Platforms, skills, learning, competitive programming, open source, projects, achievements and goals are later phases.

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

46 tests, run against an in-memory MongoDB, covering: registration open then permanently closed, password policy and unknown-field rejection, login success and failure with identical answers for unknown email and wrong password, lockout after five failures, protected routes with missing and malformed tokens, profile updates limited to whitelisted fields, refresh rotation, refresh reuse revoking the whole token family, logout, password change revoking every session and every older access token, the 404 error shape, day-key arithmetic across timezones and a DST boundary, habit slug stability, one entry per habit per day however often it is submitted, a renamed habit keeping its old name in past entries, a habit with entries refusing deletion and archiving instead, occasional habits never counting as missed, completion and streaks computed from entries, another account's habit returning 404, journal idempotent saves, mood bounds, cursor paging, the calendar summary, and a soft-deleted day being writable again.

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

## Deliberately not here yet

Platforms and platform activity, skills, learning, competitive programming, open source, projects, achievements, goals, the dashboard aggregations, exports, and the public API. Those are phases 4 to 8, in that order, per `ARCHITECTURE.md`.
