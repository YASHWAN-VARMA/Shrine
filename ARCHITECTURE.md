# LifeOS: Architecture

Status: phase 1 design, for review before any code is written.
Applies to: LifeOS v1 (single-user private deployment, with the option to become multi-user later).
Companion documents: [SCHEMA.md](SCHEMA.md) (models, fields, indexes, reference graph) and [API.md](API.md) (every endpoint, auth, security).

---

## 1. What this system is

LifeOS is a private, long-lived record of one person's work: daily journals, habits, platform activity, skills, learning, competitive programming, open-source work, projects, achievements and goals.

Two properties drive every decision below:

1. **Nothing is lost and nothing is silently rewritten.** A record written in March still reads the same in December, even if a habit was renamed, a skill's status moved on, or a platform's activity fields were redesigned.
2. **Every number on screen comes from a stored record.** There are no placeholder stats, no seeded "demo" values in the running product, and no counters that live only in the frontend.

The long-term goal is that a portfolio website reads a curated slice of this data through a read-only public API. That goal shapes the schema (visibility, slugs, stable public shapes) but never exposes the private interior of the app.

## 2. System shape

```
┌────────────────────────────┐        ┌──────────────────────────────────────┐
│  Browser                   │        │  Node.js process                     │
│  React + TS + Vite + TW    │  HTTPS │  Express (CommonJS)                  │
│                            │ ─────► │                                      │
│  No database code.         │  JSON  │  routes → middleware → controllers    │
│  Talks to /api/v1 only.    │ ◄───── │        → services → repositories      │
└────────────────────────────┘        │        → Mongoose models              │
                                      └───────────────┬──────────────────────┘
                                                      │ mongodb driver (pooled)
                                                      ▼
                                      ┌──────────────────────────────────────┐
                                      │  MongoDB                             │
                                      │  lifeos (app data)                   │
                                      │  lifeos_test (integration tests)     │
                                      └──────────────────────────────────────┘
```

One deployable backend serves two route trees:

| Tree | Base path | Auth | Audience |
| --- | --- | --- | --- |
| Private API | `/api/v1` | Required (JWT access token) except `/auth/*` | The app (me) |
| Public API | `/api/public/v1` | None, read-only, rate-limited, CORS allowlist | The future portfolio site |
| Ops | `/api/health`, `/api/ready` | None | Hosting / uptime check |

They are separate Express routers with separate middleware chains, separate serializers and separate rate limits. The public router can only read collections through dedicated projection functions; it has no access to the private router's services. That separation is the main defence for "never expose private logs through public endpoints": the public surface is a small list of explicit query functions, not a filter applied to the private one.

Frontend and backend deploy independently: static frontend on a CDN or static host, backend on a small Node host, MongoDB on Atlas (or self-hosted). The frontend knows only `VITE_API_BASE_URL`.

## 3. Layers and the direction data flows

Backend request path:

```
route definition
  → middleware: rate limit → auth (verify JWT, load user) → validate (zod) → handler
    → controller: translate HTTP to a service call, translate result to HTTP
      → service: business rules, aggregation, cross-model operations
        → repository: the only layer that touches Mongoose queries
          → model: schema, indexes, validation
```

Rules that keep this honest:

- **Controllers never build queries.** If a controller contains `Model.find`, it is a bug.
- **Services never read `req`.** They take plain arguments (userId, filters, payload). This is what makes them testable and reusable by the export, dashboard and public API paths.
- **Repositories always take `userId` as the first argument** and put it in the filter, not in a post-fetch check. Ownership cannot be forgotten, because there is no code path that fetches without it.
- **Errors are thrown, not returned.** A single error middleware turns `ApiError` instances into the documented JSON error shape. Unexpected errors become a generic 500 with a request id, logged server-side.

Frontend request path:

```
component (presentational)
  → feature hook (useHabits, useDailyLog, useDashboard)
    → feature api module (habits.api.ts) → shared fetch client (auth header, refresh, error mapping)
      → /api/v1/...
```

Rules:

- **No `fetch`/`axios` calls inside components.** Components receive data and callbacks as props, or call a feature hook.
- **No database-shaped logic in components.** Sorting, filtering and aggregation that matters lives in the backend so that the same number appears in the app, the export and the future portfolio.
- **Server state is owned by TanStack Query**, not by ad-hoc `useEffect` state. One query key per resource plus filters, so a habit completion invalidates `['habits']`, `['habit-entries']`, `['dashboard']` in one place.
- **URL is the state for navigation** (range, date, filters), so any view can be linked and refreshed.

## 4. Folder structure

### 4.1 Backend (`server/`)

```
server/
├── package.json
├── .env.example                 # documented names, no values that matter
├── src/
│   ├── server.js                # bootstrap: load env, connect db, listen, graceful shutdown
│   ├── app.js                   # express app: helmet, cors, parsers, routers, error handler
│   ├── config/
│   │   ├── env.js               # reads + validates process.env once, exports a frozen object
│   │   ├── db.js                # mongoose connection, retry, events
│   │   ├── logger.js            # pino, pretty in dev, json in prod
│   │   └── constants.js         # enums shared by validators and models
│   ├── models/                  # 1 file per collection + index.js barrel
│   │   ├── User.js  Session.js  DailyLog.js  Habit.js  HabitEntry.js
│   │   ├── Platform.js  PlatformActivity.js
│   │   ├── Skill.js  SkillMilestone.js  LearningRecord.js
│   │   ├── CompetitiveProgrammingRecord.js  ContestRecord.js
│   │   ├── OpenSourceProgramme.js  Organisation.js  Contribution.js
│   │   ├── Project.js  Achievement.js  Goal.js
│   │   ├── TimelineEvent.js     # derived read index (rebuildable)
│   │   └── index.js
│   ├── schemas/                 # reusable sub-schemas, not collections
│   │   ├── common.js            # visibility, evidence, snapshot, softDelete fields
│   │   ├── activityValue.js     # typed key/value pairs for platform activity
│   │   └── progressEntry.js
│   ├── repositories/            # ONLY place Mongoose is queried
│   │   ├── base.repository.js   # scoped find/findOne/create/update/softDelete helpers
│   │   ├── habit.repository.js  dailyLog.repository.js  ...
│   ├── services/
│   │   ├── auth.service.js  dailyLog.service.js  habit.service.js
│   │   ├── habitStats.service.js     # completion rates, streaks
│   │   ├── platform.service.js  skill.service.js  learning.service.js
│   │   ├── cp.service.js  cpStats.service.js
│   │   ├── opensource.service.js  project.service.js
│   │   ├── achievement.service.js  goal.service.js
│   │   ├── dashboard.service.js      # the only place dashboard numbers are computed
│   │   ├── search.service.js  timeline.service.js  export.service.js
│   │   └── timelineIndex.service.js  # write-through projection into TimelineEvent
│   ├── controllers/             # thin: parse → call service → respond
│   ├── validators/              # zod schemas per resource, one per file
│   ├── middleware/
│   │   ├── auth.js  requireAuth.js  optionalAuth.js
│   │   ├── validate.js          # body / query / params
│   │   ├── rateLimit.js  notFound.js  errorHandler.js  requestId.js
│   ├── routes/
│   │   ├── index.js             # mounts /api/v1/*
│   │   ├── auth.routes.js  ... one per module ...
│   │   └── public.routes.js     # mounts /api/public/v1/*
│   ├── serializers/             # response shapes, incl. public projections
│   │   ├── private/*.serializer.js
│   │   └── public/*.serializer.js   # field whitelists for the public API
│   ├── utils/
│   │   ├── ApiError.js  asyncHandler.js  pagination.js  slug.js
│   │   ├── dateKey.js           # day keys in the user's timezone
│   │   ├── csv.js  diff.js
│   └── scripts/
│       ├── create-user.js       # first-run account creation
│       ├── seed-catalog.js      # seeds platforms/skills/programmes (real defaults, not fake stats)
│       ├── rebuild-timeline.js
│       └── backup.js  restore.js
└── tests/
    ├── unit/                    # services with an in-memory repository stub
    └── integration/             # supertest against mongodb-memory-server
```

Why this shape: `services` hold the rules that must be identical everywhere (the dashboard, the export, the public feed), `repositories` hold every query so ownership scoping is enforced in one place, and `serializers` keep "what leaves the server" a reviewable list rather than whatever the model happens to contain.

### 4.2 Frontend (`client/`)

```
client/
├── index.html
├── vite.config.ts
├── tailwind.config.ts           # design tokens: colours, spacing, type scale
├── tsconfig.json
├── .env.example                 # VITE_API_BASE_URL
└── src/
    ├── main.tsx  App.tsx
    ├── routes/
    │   ├── AppRoutes.tsx        # route table, lazy-loaded features
    │   └── ProtectedRoute.tsx   # redirects to /login when unauthenticated
    ├── api/
    │   ├── client.ts            # fetch wrapper: base url, auth header, 401 refresh, error normalising
    │   ├── endpoints/           # one typed module per resource (habits.ts, skills.ts, ...)
    │   └── types.ts             # shared DTO types mirroring API.md
    ├── components/
    │   ├── ui/                  # Button, Input, Select, Modal, Drawer, Table, Badge, Tabs, Toast, EmptyState
    │   ├── layout/              # AppShell, Sidebar, Topbar, PageHeader, RangeSwitcher
    │   ├── charts/              # Recharts wrappers: LineChartCard, BarChartCard, Heatmap, DonutCard
    │   ├── forms/               # FormField, DateField, TagInput, KeyValueEditor (for platform fields)
    │   └── data/                # StatCard, DataTable, Pagination, LoadingSkeleton, ErrorState
    ├── features/
    │   ├── dashboard/           # DashboardPage, hooks/useDashboard.ts, api.ts, types.ts
    │   ├── journal/  habits/  platforms/  skills/  learning/
    │   ├── competitive/  opensource/  projects/  achievements/  goals/
    │   ├── analytics/  settings/  auth/
    │   └── (each: <Feature>Page.tsx, components/, hooks/, api.ts, types.ts)
    ├── hooks/                   # cross-feature: useRange, useDebounce, useMediaQuery, useTags
    ├── lib/
    │   ├── queryClient.ts       # TanStack Query defaults
    │   ├── dates.ts             # day keys, ranges, IST-safe formatting
    │   ├── format.ts            # numbers, percentages, durations
    │   └── constants.ts         # nav items, enums mirrored from the API
    ├── store/
    │   └── auth.ts              # access token in memory, user profile, login/logout
    ├── styles/
    │   ├── index.css            # tailwind layers
    │   └── tokens.css           # CSS variables used by tailwind config
    └── types/
```

Design system rules: dark by default (`bg-[#0b0d10]`-class neutrals, one accent), 4px spacing scale, two font sizes for data and one for prose, cards only where a card holds a distinct object, Recharts themed through a single `chartTheme.ts` so every chart matches, Lucide icons at a fixed size per context. No animation beyond 120ms opacity/transform on modals and toasts.

## 5. Modules and the collections behind them

| Module (nav) | Reads from | Writes to |
| --- | --- | --- |
| Dashboard | aggregations over everything below | nothing |
| Daily Journal | DailyLog | DailyLog |
| Habits | Habit, HabitEntry | Habit, HabitEntry |
| Platforms | Platform, PlatformActivity | Platform, PlatformActivity |
| Skills | Skill, SkillMilestone | Skill, SkillMilestone |
| Learning | LearningRecord | LearningRecord |
| Competitive Programming | CompetitiveProgrammingRecord, ContestRecord | same |
| Open Source | OpenSourceProgramme, Organisation, Contribution | same |
| Projects | Project | Project |
| Achievements | Achievement | Achievement |
| Goals | Goal | Goal |
| Analytics | derived from all of the above | nothing |
| Settings | User, Session | User, Session |

`Platform` is a **registry plus a field definition**, not a data store for typed modules. This is the one place where the spec overlaps itself and it needs a decision (see section 10, ambiguity 3): LeetCode problems and CodeChef contests have typed home collections, so their data is written there and counted there. `PlatformActivity` exists for platforms and activity that have no typed model, including any custom platform I add later.

## 6. How history stays intact

This is the core of the design. Four mechanisms, each solving a different failure.

**1. Snapshots at write time.** Any record that references a mutable definition stores a copy of what that definition said when the record was written.

- `HabitEntry.habitName` (plus `targetValue`, `frequencySnapshot`) is copied from the habit on write. Renaming "Gym" to "Strength training" changes the habit card today; the March entry still reads "Gym", because that is what was done in March.
- `PlatformActivity.values[]` stores `{ key, label, type, value, unit }` per field. If the platform's field config is later renamed or a field removed, old activity still renders its own labels and values.
- `Contribution.organisationName`, `programmeName`, `repositoryUrl` are copied, so an organisation can be renamed or an application withdrawn without rewriting the contribution history.

Live views show the current definition (join by `_id`); historical views (journal day, timeline, exports) show the snapshot. Both are available; neither is a lie.

**2. Append-only state changes.** Anything that is a progression is stored as a sequence, not an overwritten field.

- `Skill.status` is the current value, and `Skill.statusHistory[]` is append-only: each entry has `from`, `to`, `changedAt`, optional `note` and `evidenceUrl`. The progression timeline is that array plus `SkillMilestone` records. A status change is never an edit; it is a new event.
- `Goal.progress[]` is a log of progress entries with `dayKey`, `value`, `note`. Current progress is derived from the last entry, not typed over.
- `Project.status` changes append to `Project.statusHistory[]`.

**3. Definitions are versioned, not mutated in place where it matters.** `Platform.activityTypes[]` is a versioned sub-document set keyed by a stable `key` (e.g. `problemsSolved`). Adding a field is a new key. Removing a field means setting `retiredAt` on it rather than deleting it, so the UI can still label old data. `Habit` has `archivedAt` instead of deletion, and `Habit.schedule` changes apply from `effectiveFrom` forward.

**4. Soft delete everywhere history matters.** Journal entries, habit entries, activities, contributions, achievements, skills and projects are soft deleted (`deletedAt`). Default queries exclude them; explicit `?includeDeleted=true` shows them; a purge script exists but is not exposed over the API. The only hard deletes are for genuinely disposable things: an unread session, a saved filter, an empty draft.

There is one deliberate exception: `HabitEntry` for a day that was marked by mistake may be deleted hard, because a habit entry is a statement about a single day and a wrong statement is not history. Deleting it is logged as a `TimelineEvent` of kind `habit.entry.removed` so the change is still visible.

**Derived index, not a second source of truth.** `TimelineEvent` is a projection written by `timelineIndex.service.js` after each successful write, used for the universal timeline, universal search and the public feed. It is disposable: `scripts/rebuild-timeline.js` reconstructs it entirely from source collections. Any read that must be exact (a record's own page, an export) reads the source collection. If the index ever lags, the timeline is stale, not wrong.

## 7. Time, days and timezones

The user is in IST (UTC+05:30) and the app is for one person, so day handling is explicit rather than delegated to the browser.

- Every date-bearing record stores `dayKey: "YYYY-MM-DD"` **and** `dayStart: Date` (that day's 00:00:00 in the user's timezone, stored as UTC instant).
- `dayKey` is the unique constraint target (one journal per day, one habit entry per habit per day). `dayStart` is what range queries and aggregations use, so indexes work and month boundaries are correct.
- The user's timezone lives on `User.timezone` (default `Asia/Kolkata`). All day keys are computed server-side with that timezone via a single helper, `utils/dateKey.js`. The frontend never invents a day key from `new Date()`; it asks the API for "today" or uses the day key the API returned.
- Timestamps (`createdAt`, `updatedAt`, `changedAt`) stay UTC instants. Only *days* are timezone-aware.
- Contest dates and achievement dates are day keys too, with an optional `occurredAt` instant when the time of day is known.

## 8. Read paths that need care

**Dashboard.** One endpoint, one service, one set of aggregations per requested range (`today | week | month | all`), all against `dayStart` ranges with indexed filters. The response is a single object assembled from parallel aggregation calls (`Promise.all`), then cached for 30 seconds per user and range in memory. Nothing is stored, so the dashboard can never disagree with the records.

**Heatmap.** Aggregation over `TimelineEvent` (already has `dayKey`) plus `HabitEntry` completion counts, grouped by `dayKey`. One year of data is 365 rows; no precomputed counters needed at this scale.

**Habit statistics and streaks.** Computed in `habitStats.service.js` from `HabitEntry` rows for the requested window plus a lookback to the last miss, so a streak is never stored and never drifts. Missed days are explicit rows (`status: 'missed'`) or absences, depending on the habit's frequency; the service treats a scheduled day with no entry as missed and an unscheduled day as neutral.

**Search.** Two tiers. Exact-ish search over `TimelineEvent` (text index on title/summary/tags, plus `dayKey` range and `entityType` filters) for the cross-cutting list; each result links to its record. Deep search inside a record's body (journal text, notes) goes through the owning collection's text index. Pagination is cursor-based on `(dayKey, _id)`.

**Exports.** Streamed, never buffered into memory. JSON is a stable envelope per collection; CSV flattens one collection at a time with a fixed column order documented in the export response headers. Large exports run through a streaming transform and are chunked by date range.

## 9. Public API and the portfolio

- Base path `/api/public/v1`, no auth, GET only, `Cache-Control: public, max-age=300`, `ETag` support, 60 requests/minute/IP.
- Reads only records whose `visibility` is `public` (or whose `shareSlug` matches, for unlisted). Visibility lives on the record (`Achievement`, `Skill`, `Project`, `Contribution`, `ContestRecord`) as `private | unlisted | public`, per the spec.
- Responses are built by dedicated serializers with field whitelists. A new private field added to a model cannot leak, because it must be added to a public serializer to appear.
- IDs are replaced by `slug` (stable, human-readable, unique per user). No Mongo `_id`, no `userId`, no email, no notes, no habit data, no journal data, ever.
- `GET /api/public/v1/share/:slug` serves one unlisted item and is `noindex` and uncached by default.
- A public item can be unpublished instantly by flipping `visibility`, so a mistake is one request from undone.

## 10. Phase plan

| Phase | Scope | Why in this order |
| --- | --- | --- |
| 1 (this) | Architecture, schema, API, security design. Repo scaffold. | He asked for the design to be reviewed before code. |
| 2 | Backend skeleton: env, db, error handling, auth (register/login/refresh/logout), User + Session, health checks, tests for auth. | Everything else sits behind auth; auth done badly cannot be retrofitted. |
| 3 | Core data spine: Habit, HabitEntry, DailyLog, Platform, PlatformActivity, catalog seed script, CRUD + validation + tests. | These are the daily-use records; the rest references them. |
| 4 | Skills, Learning, CP, Open Source, Projects, Achievements, Goals: models, CRUD, list/filter endpoints. | Straightforward CRUD once the spine exists. |
| 5 | Read layer: dashboard aggregations, habit stats and streaks, CP/OS stats, heatmap, search, timeline, exports. | Requires real data shapes to be settled. |
| 6 | Frontend shell: tokens, layout, sidebar, routing, auth screens, API client, then Journal and Habits screens (first daily-use screens). | Get one usable loop early, not thirteen half-screens. |
| 7 | Remaining screens: Platforms, Skills, Learning, CP, Open Source, Projects, Achievements, Goals, Analytics, Settings. | Each follows the patterns set in phase 6. |
| 8 | Public API, publication controls, portfolio handoff documentation, backup/restore scripts. | Last, because it publishes data and must read settled shapes. |

Each phase ends with: what was built, why structured that way, files created, decisions, tests run, errors fixed. No phase ships with known failures.

## 11. Decisions and the alternatives rejected

**D1. MongoDB with referenced collections, not one document per day.**
A "day document" holding habits, problems, contests and notes would be simpler to read but impossible to evolve: one activity type change would rewrite every day. References plus snapshots keep history immutable and let one query serve many views. Rejected: embedded everything.

**D2. `userId` on every document even though there is one user.**
Costs one indexed field. Buys: an ownership filter that is always present and testable, and a path to multi-user without a migration. Rejected: global singleton documents.

**D3. Soft delete with explicit purge.**
A personal archive is worth more than a clean database. Rejected: hard delete with a confirmation dialog.

**D4. Day keys as strings plus `dayStart` instants.**
Storing only a `Date` at midnight local makes uniqueness and month boundaries drift with DST and timezone changes. Storing only a string makes range aggregation awkward. Both, with one helper, is the smallest correct design. Rejected: naive `Date` fields.

**D5. No curated "publication" collection in v1.**
An extra curation layer would let me reorder and feature items for the portfolio, but it also splits "is this public" into two places. Visibility on the record is one place, one flip, easier to audit. If curation and ordering become necessary, a thin `Publication` collection can reference these records later without touching them. Rejected for now: separate publish table.

**D6. Derived `TimelineEvent` index, not a second database.**
Cross-collection search and a single timeline otherwise mean a five-way union on every page load. The index is rebuildable, so a bug in it is recoverable, and it never becomes authoritative. Rejected: live unions; rejected also: keeping the index as the only store.

**D7. CommonJS backend, TypeScript frontend, exactly as specified.**
No shared package in v1; API types are mirrored by hand in `client/src/api/types.ts` and will be generated from an OpenAPI document in a later phase. Rejected for now: a monorepo with a shared types package, which adds build complexity before there is a second consumer.

**D8. TanStack Query for server state.**
Caching, invalidation and background refetch are the whole problem in a dashboard app. Rejected: hand-rolled `useEffect` fetching, Redux for server data.

**D9. Zod validation on the server, shared shape rules in `validators/`.**
Mongoose validators run too, but only as a second line of defence; the API rejects bad input before it reaches the model, with field-level error messages the UI can show. Rejected: trusting Mongoose errors as the API contract.

## 12. Non-goals for v1

- Multi-user accounts, teams, sharing between people.
- Mobile app. The layout is responsive; that is the extent of it.
- Importing from LeetCode/CodeChef/GitHub APIs. Data entry is manual in v1 (idempotent keys make a future importer safe).
- Real-time collaboration or websockets.
- Two-factor authentication (schema leaves room for `User.mfa` later).
- Automatic background jobs. Backups are a script plus a documented cron line, not an in-app scheduler.
