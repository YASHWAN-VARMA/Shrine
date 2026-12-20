# Shrine

A private, long-lived record of one person's work: daily journals, habits, platform activity, skills, learning, competitive programming, open-source contributions, projects, achievements and goals. Built to be used every day for years, and later to feed a public portfolio through a read-only API.

Stack: React + TypeScript + Vite + Tailwind on the frontend, Node.js + Express (CommonJS) + MongoDB/Mongoose on the backend, Recharts for charts, Lucide for icons.

## Status

**Phase 8: the backend is complete.** Auth, habits and journal, platforms, skills and learning, competitive programming and open source, projects, achievements and goals, and the read layer: dashboard, analytics, search, timeline and exports. 127 tests pass against an in-memory MongoDB. The public API and the frontend are next.

The design documents came first and are still the contract:

| Document | What it covers |
| --- | --- |
| [ARCHITECTURE.md](ARCHITECTURE.md) | System shape, layers, folder structures, how history stays immutable, timezone handling, read paths, phase plan, decisions and rejected alternatives |
| [SCHEMA.md](SCHEMA.md) | Every collection, field by field, with types, indexes, unique and idempotency constraints, and the reference graph |
| [API.md](API.md) | Every endpoint (private and public), auth flow, error codes, response shapes, and the security and data-ownership rules |

## Principles

1. Nothing is lost and nothing is silently rewritten. A record written in March still reads the same in December, even after a habit is renamed, a skill's status moves on, or a platform's fields are redesigned.
2. Every number on screen comes from a stored record. No placeholder statistics, no demo data in the running app.
3. Private by default. A record becomes visible outside this app only when it is explicitly published, and the public API cannot reach anything else.

## Next phases

The frontend shell and screens, then the public read-only API and the portfolio handoff. Details in [ARCHITECTURE.md](ARCHITECTURE.md#10-phase-plan).

## Running it

```bash
cd server
cp .env.example .env      # then fill JWT_SECRET and IP_HASH_PEPPER
npm install
npm run dev
```

Create the single account once with `npm run create-user -- --email you@example.com --display-name "Yash"`; registration closes after that. `server/README.md` lists every endpoint.
