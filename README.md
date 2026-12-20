# LifeOS

A private, long-lived record of one person's work: daily journals, habits, platform activity, skills, learning, competitive programming, open-source contributions, projects, achievements and goals. Built to be used every day for years, and later to feed a public portfolio through a read-only API.

Stack: React + TypeScript + Vite + Tailwind on the frontend, Node.js + Express (CommonJS) + MongoDB/Mongoose on the backend, Recharts for charts, Lucide for icons.

## Status

**Phase 1: design.** No application code yet, by design. The architecture, schema and API are written out for review before implementation starts.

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

Backend skeleton and auth, then the core data spine (habits, journal, platforms), then the remaining modules, then the read layer (dashboard, stats, search, exports), then the frontend shell and screens, then the public API and portfolio handoff. Details in [ARCHITECTURE.md](ARCHITECTURE.md#10-phase-plan).

## Running it (once code exists)

Not applicable yet. This phase ships design documents only.
