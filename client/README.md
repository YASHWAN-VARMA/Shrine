# Shrine client

React + TypeScript + Vite + Tailwind + Recharts. Built so far: the shell, auth, the dashboard, and the two daily-use screens (Journal and Habits). Every other module has a route that says plainly it is not built yet.

## Running it

```bash
cp .env.example .env      # optional in development
npm install
npm run dev               # http://localhost:5173
```

`vite.config.ts` proxies `/api` to `http://localhost:5000`, so run the server (`cd ../server && npm run dev`) and the refresh cookie stays same-origin. Set `VITE_API_BASE_URL` only when the API lives on another host.

```bash
npm run typecheck
npm run build
```

## What is here

```
src/
├── api/          client.ts (fetch wrapper, token, refresh), endpoints.ts (one function per endpoint), types.ts (DTOs mirrored from API.md)
├── components/   ui.tsx (Button, Input, Field, Card, Badge, Metric, EmptyState, ErrorState), layout.tsx (AppShell, Sidebar, PageHeader), charts.tsx (BarCard, LineCard, Heatmap)
├── features/     auth/LoginPage, dashboard/DashboardPage, journal/JournalPage, habits/HabitsPage
├── hooks/        useToday.ts
├── lib/          dates.ts (day-key arithmetic, IST-safe formatting)
├── routes/       AppRoutes.tsx
├── store/        auth.tsx (session state)
└── styles/       index.css (tokens + tailwind layers)
```

## Decisions

- **The access token lives in memory only.** It is never written to `localStorage`, so an XSS cannot lift a long-lived credential. A reload re-establishes the session through the httpOnly refresh cookie, and concurrent 401s share one refresh, because four parallel refreshes would look like token reuse to the server and revoke the family.
- **The client never invents a day key.** "Today" comes from `GET /api/v1/dashboard?range=today`; the client only shifts a day key it was given, in UTC, so a timezone or a DST boundary cannot move a day.
- **Server state is TanStack Query's.** One query key per resource and filter (`['habits']`, `['habit-stats', from, to]`, `['journal', dayKey]`), so a habit completion invalidates the habit list, the stats and the dashboard in one place.
- **No fake numbers anywhere.** A screen renders what the API returned or an empty state. There is no placeholder statistic, no sample chart, and no seeded demo data in the client.
- **The design tokens are CSS variables** in `styles/index.css`, mapped into Tailwind. Dark by default, one accent, two data type sizes, a 4px spacing scale, and no animation beyond a 120ms transition.
- **Screens that do not exist yet say so.** The sidebar shows every module from the architecture, muted, and its route explains that the API exists and the screen lands next. A blank page that looks like a bug is worse than a sentence.
- **Chart colours are literals, not CSS variables.** An SVG presentation attribute does not reliably resolve `var(--token)`, and a bar painted black on a dark surface reads as a broken chart. The three values in `charts.tsx` mirror `styles/index.css`, and animation is off so a screenshot never catches a chart mid-draw.
- **The dashboard has no local arithmetic.** Every figure, the range boundaries and the heatmap come from `GET /api/v1/dashboard`; the screen formats and lays them out.
- **No database logic, and no data shaping that belongs on the server.** The client formats what it receives; streaks, rates, counts and ranges are all computed by the API.

## Next

The remaining screens (Platforms, Skills, Learning, Competitive, Open source, Projects, Achievements, Goals, Analytics, Settings), then the public portfolio pages.
