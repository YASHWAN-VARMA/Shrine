# Shrine

A private, long-lived record of one person's work: daily journals, habits, platform activity, skills, learning, competitive programming, open-source contributions, projects, achievements and goals. Built to be used every day for years, and later to feed a public portfolio through a read-only API.

Stack: React + TypeScript + Vite + Tailwind on the frontend, Node.js + Express (CommonJS) + MongoDB/Mongoose on the backend, Recharts for charts, Lucide for icons.

## Quickstart

```bash
git clone https://github.com/YASHWAN-VARMA/Shrine.git && cd Shrine
npm install --prefix server && npm install --prefix client
bash start.sh
```

`start.sh` checks Node and MongoDB, writes `server/.env` with generated secrets if it is missing, starts the database, creates the one account, then starts the API and the client and prints the URL and the password it made. Press Ctrl+C to stop everything.

## Status

**The backend is complete and the client shell is up.** Auth, habits and journal, platforms, skills and learning, competitive programming and open source, projects, achievements and goals, and the read layer: dashboard, analytics, search, timeline and exports. 127 tests pass against an in-memory MongoDB. The client has the app shell, sign-in, and the two daily-use screens, Journal and Habits; the remaining screens and the public API are next.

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

The remaining screens (Platforms, Skills, Learning, Competitive, Open source, Projects, Achievements, Goals, Analytics, Settings) and the dashboard, then the public read-only API and the portfolio handoff. Details in [ARCHITECTURE.md](ARCHITECTURE.md#10-phase-plan).

## Running it

```bash
cd server
cp .env.example .env      # then fill JWT_SECRET and IP_HASH_PEPPER
npm install
npm run dev
```

Create the single account once with `npm run create-user -- --email you@example.com --display-name "Yash"`; registration closes after that. `server/README.md` lists every endpoint.

```bash
cd client
npm install
npm run dev               # http://localhost:5173, proxying /api to the server
```

The client is dark by default, keeps its access token in memory, and shows an honest placeholder for screens that are not built yet.
