# CLAUDE.md

## Purpose

TruCo Route Optimizer — strategic routing analysis for a ~30-crew Utah-based landscape
maintenance portfolio. **Capacity planning + bid analysis tool**, single-purpose, internal
use. **Not** customer-facing. Not a full ops platform.

The two questions it answers:
1. Can the current 30 crews handle the workload at sustainable hours per week?
2. If we add crews, where should the new branch be located?

## Stack

- **Web**: Next.js 14 (App Router), TypeScript, Tailwind, shadcn/ui (hand-rolled primitives in `src/components/ui/`)
- **DB**: Supabase Postgres
- **Solver**: Python service on Coolify under `solver/` (a separate Coolify app rooted at the `solver/` directory of this repo). OR-Tools VRP. Web app calls it via `PYTHON_SOLVER_URL` env var.
- **Maps**: Mapbox GL JS (rendering), Google Maps API (geocoding)
- **Deploy**: Coolify — web app and solver are **separate Coolify apps** on this repo. **Both are redeployed manually in Coolify today** (a push to `origin/main` does not auto-deploy yet — see if a deploy webhook is wired). The solver runs as a long-running container (no serverless function timeout).

## Critical conventions

- **Login**: one shared team password (`APP_PASSWORD`), HMAC-signed session cookie (`src/lib/session.ts`). Enforced in `src/middleware.ts` **and** in server code (`src/lib/auth.ts`): every `page.tsx` and every exported server action starts with `await requireSession();`, every route handler with `if (!(await hasSession())) return unauthorized();`, and the root layout renders only the login form without a session. **New pages, actions and route handlers must add the same line** (a layout check does not stop a page from rendering) — middleware alone is not the gate. Missing `APP_PASSWORD`/`AUTH_SECRET` denies everyone.
- **DB access**: everything goes through the service-role client (`getServiceClient()`), server-side only. RLS is enabled on every table with no policies, so the anon key can do nothing — don't add an anon/browser client. New tables need `enable row level security` in their migration. Service key never ships to the browser.
- **Solver auth**: the solver refuses any POST without `Authorization: Bearer $SOLVER_SHARED_SECRET` (same value on both Coolify apps). Web calls build headers with `solverHeaders()` from `src/lib/solver-headers.ts`.
- **Python solver lives in a separate Coolify app**: rooted at `solver/` in this repo. Reason: Next.js's App Router claims the entire `/api/*` namespace at the routing layer when any `app/api/*` route exists, which would shadow top-level `/api/*.py` Python functions — so the solver can't share the web deployment. Two separate Coolify apps on the same repo (web + solver, distinguished by base/root directory) is the pattern. Web app calls solver via `PYTHON_SOLVER_URL` env var. The solver app needs Supabase env vars to write back results.
- **Migrations**: live in `supabase/migrations/`, run via `supabase db push` — **never auto-applied**. When adding a migration, **always include the paste-ready SQL in the response** so the user can run it before the next deploy.
- **Spreadsheets**: parse with `xlsx` (SheetJS). The Aspire export is xlsx; CSV path also exists in `src/lib/csv-import.ts` and shares field-mapping logic.
- **Env vars**: `.env.local` for dev, Coolify (per-app env) for prod. See `.env.example` for the canonical list.
- **ESLint**: pinned to `^8.57.0`. `eslint-config-next@14` is not compatible with ESLint 9 yet — don't bump.
- **Server actions returning `{ ok, error }`** can't be passed directly to `<form action={...}>` (React types it as void-returning). Wrap in a client component using `useTransition`. See `branches/branch-form.tsx` and `optimize/optimize-form.tsx` for the pattern.
- **Mapbox**: lazy-loaded via `next/dynamic({ ssr: false })` so the bundle only ships when `?view=map`. Don't statically import `mapbox-gl` from a server-rendered code path.

## Domain context

- **Property labor**: `est_labor_hours` is total **person-hours** per visit (not clock-hours).
- **Crew clock-hours** = labor-hours ÷ crew_size. Crews are 2 or 3 people. The solver uses a fleet-average crew size of 2.0 today — crew-size-aware solving is a future iteration.
- **Service types**: weekly (52 visits/yr), biweekly (26/yr), monthly (12/yr). For demand math: weekly = 1.0×, biweekly = 0.5×, monthly = ~0.23× of one weekly visit.
- **Seasonality**: most contracts run **Apr–Nov** (mowing season), some year-round. **Peak summer week is the binding capacity constraint** — that's what the optimizer targets.
- **Sustainable workload bands** (clock-hrs/crew/week): `<40` over-provisioned · `40–50` sustainable · `50–55` tight · `55–60` add 1–2 crews · `>60` unsustainable. Defined in `solver/api/solver.py::_classify_capacity` and mirrored in `src/app/capacity/page.tsx`.
- **Same-day-of-week service**: soft constraint. First run picks the day; subsequent runs honor `assigned_day_of_week` unless utilization is materially better by moving.
- **Travel time**: Haversine × 1.3 road factor, with **distance-tiered speed** (≤3 road-mi @ 25 mph, 3–12 @ 40 mph, >12 @ 65 mph, cumulative so time is monotonic in distance) — short in-neighborhood hops crawl, long hauls use freeway speed. Defined once in `solver/api/distance_matrix.py` and mirrored in `src/lib/distance.ts` (keep in sync). Sufficient for capacity planning; not for actual navigation.
- **Bi-weekly properties** are visited every week in the routing model (we optimize a representative week, not multi-week alternation).

## State of the codebase

**Done**: schema + seed (1 SLC branch, 30 crews), Aspire xlsx/csv import with skipped-row tracking and re-import dedup, batch geocoding, OR-Tools VRP per-weekday solver with multi-depot + soft same-day, capacity classifier, capacity dashboard, run-detail page with day tabs + per-crew utilization + CSV export, Mapbox property visualization with clustering and filters.

**Not yet done**:
- Routes map view (per-day route polylines on a Mapbox map for a completed run)
- "Suggest new branch location" sweep job (~50× solver runs — defer to v2)
- Crew-size-aware solving (each crew has its own `crew_size` rather than fleet-average)
- City-centroid fallback for ungeocoded properties on the map (currently excluded with a count badge)

**Out of scope** (don't add without explicit ask): real-time crew tracking, mobile crew app, customer-facing portal, time-window constraints, equipment routing, snow/winter ops, per-property pricing, two-way Aspire integration (currently export-only), weather-day rescheduling.
