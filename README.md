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

**The backend and the client are both complete.** Auth, habits and journal, platforms, skills and learning, competitive programming and open source, projects, achievements and goals, the read layer (dashboard, analytics, search, timeline, streamed JSON and CSV export) and the read-only public API. Every screen in the client is built against those endpoints. 140 tests pass against an in-memory MongoDB.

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

## Public API

The portfolio reads from a read-only surface at `/public/v1`, off by default. Turn it on in `server/.env`:

```
PUBLIC_API_ENABLED=true
PUBLIC_API_ORIGINS=https://your-portfolio.example
```

Only records marked `public` are reachable, plus single items shared by an unlisted link at `/public/v1/share/<slug>`. Everything is `GET`; anything else gets `405` with `Allow: GET`. Every response field is named by hand in `server/src/serializers/public/`, so internal ids, user ids, notes and private records are absent by construction. Responses are cached for five minutes with an ETag, rate limited to 60 requests a minute per address, and CORS answers only the origins you list. A record that is not published answers `404`, exactly like one that does not exist.

## Deploying it

Live at **https://shrine-yinf.onrender.com** on Render's free tier, with the data in MongoDB Atlas.

The app deploys as **one** web service plus a database, both on free tiers:

- **MongoDB Atlas M0** holds the data. It is the part that persists: the web service can sleep or redeploy and every record is still there.
- **The web service** (see `render.yaml`) runs `server/src/server.js`, which in production also serves the built client from `client/dist`. One origin means no CORS preflight and a first-party session cookie, which is why the client is not split onto a second host.

Environment for the deployed instance: `NODE_ENV=production`, `MONGODB_URI` from Atlas, generated `JWT_SECRET` and `IP_HASH_PEPPER`, `CLIENT_ORIGIN` set to the service's own URL (the hostname Render actually assigned, not the name in `render.yaml`), and `PUBLIC_API_ENABLED=false` so the public API stays closed until it is deliberately opened. The API also accepts the origin of whichever host is serving it, so a stale `CLIENT_ORIGIN` cannot break a same-origin deployment.

The first account is created on the live site: while the instance holds no account, the sign-in screen offers to create one, and the server closes registration the moment it exists. That is why the form is driven by `GET /auth/registration-status` rather than by a build-time flag.

Two consequences of a free tier worth knowing: the web service sleeps after about fifteen minutes idle, so the first load after a pause takes 30-60 seconds to wake, and the build needs the client's dev dependencies, which is why `client/.npmrc` sets `include=dev`.

## Next phases

The portfolio front end that consumes the public API, and a first real backup story. Details in [ARCHITECTURE.md](ARCHITECTURE.md#10-phase-plan).

## Running it

`bash start.sh` does all of this. To run the pieces yourself:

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

The client is dark by default and keeps its access token in memory only; the refresh token is an httpOnly cookie the JavaScript never sees.
