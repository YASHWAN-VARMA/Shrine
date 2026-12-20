# Shrine API

CommonJS Express service for Shrine. This is phase 2 of the build: the server skeleton and authentication. No feature modules yet.

## What runs today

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

20 tests, run against an in-memory MongoDB, covering: registration open then permanently closed, password policy and unknown-field rejection, login success and failure with identical answers for unknown email and wrong password, lockout after five failures, protected routes with missing and malformed tokens, profile updates limited to whitelisted fields, refresh rotation, refresh reuse revoking the whole token family, logout, password change revoking every session and every older access token, and the 404 error shape.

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

## Deliberately not here yet

Feature models (habits, journal, platforms, skills, and the rest), the dashboard aggregations, exports, and the public API. Those are phases 3 to 8, in that order, per `ARCHITECTURE.md`.
