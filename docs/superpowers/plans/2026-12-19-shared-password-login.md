# Shared-Password Login Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nothing in the web app, database or solver is reachable without the shared team password.

**Architecture:** An HMAC-signed session cookie issued by a `/login` server action. Checked in middleware and again in every server action, route handler and the root layout. RLS on with no policies blocks the anon key; all server reads use the service-role client. The solver requires a bearer secret.

**Tech Stack:** Next.js 14 App Router, Web Crypto (`crypto.subtle`), vitest, Supabase Postgres, Python stdlib `http.server`.

**Spec:** `docs/superpowers/specs/2026-12-19-shared-password-login-design.md`

## Global Constraints

- Fail closed: missing `APP_PASSWORD` or `AUTH_SECRET` → no session is ever valid; missing `SOLVER_SHARED_SECRET` → solver refuses every POST.
- Cookie `truco_session`, value `<expiry-ms>.<hex hmac-sha256>`, HttpOnly, Secure in production, SameSite=Lax, 30 days.
- Signing key = HMAC-SHA256(`AUTH_SECRET`, `APP_PASSWORD`), so a password change invalidates all cookies.
- `src/lib/session.ts` imports nothing from `next/*` (runs in middleware and vitest).
- `next` and `eslint-config-next` → `14.2.35`. ESLint stays `^8.57.0`.
- Migration is not auto-applied; paste-ready SQL goes in the final response.

## Review Focus

- `?next=//evil.com` or `?next=https://evil.com` on login → redirect to `/`, never off-site. (Task 1 test)
- Cookie with a valid signature but past expiry → rejected. (Task 1 test)
- Env vars unset → login refuses with a configuration message, nothing is reachable. (Task 1 test + Task 6 browser check)
- Server action called while signed out (stale tab) → no write happens. (Task 6 curl check)
- Solver POST without the header → 401 and no run row touched. (Task 5 check)

---

### Task 1: Session signing

**Files:** Create `src/lib/session.ts`, `src/lib/session.test.ts`

**Interfaces — produces:**
- `SESSION_COOKIE = 'truco_session'`, `SESSION_MAX_AGE_S = 2592000`
- `type AuthEnv = { password?: string; secret?: string }`
- `createSessionToken(env: AuthEnv, now?: number): Promise<string | null>` (null when env incomplete)
- `verifySessionToken(token: string | undefined | null, env: AuthEnv, now?: number): Promise<boolean>`
- `passwordMatches(candidate: string, env: AuthEnv): Promise<boolean>` (compares HMAC digests; false when env incomplete)
- `safeNextPath(next: string | null | undefined): string` (returns `/` unless `next` starts with a single `/` and contains no `\`)
- `authEnv(): AuthEnv` (reads `process.env`)

- [ ] Tests: round-trip valid; expired rejected; tampered expiry rejected; token signed under a different password rejected; missing env → `createSessionToken` null and `verifySessionToken` false; garbage strings rejected; `passwordMatches` true/false/missing-env; `safeNextPath` for `/runs/1?x=1`, `//evil.com`, `https://evil.com`, `/\evil.com`, `null`.
- [ ] Run `npx vitest run src/lib/session.test.ts` → fails, implement, → passes. Commit.

### Task 2: Login, sign-out, middleware, layout gate

**Files:** Create `src/lib/auth.ts`, `src/lib/login-rate-limit.ts` (+ test), `src/app/login/page.tsx`, `src/app/login/login-form.tsx`, `src/app/login/actions.ts`, `src/middleware.ts`. Modify `src/app/layout.tsx`, `src/components/top-nav.tsx`.

**Interfaces — produces:**
- `auth.ts`: `hasSession(): Promise<boolean>`; `requireSession(): Promise<void>` (calls `redirect('/login')`); `unauthorized(): NextResponse` (401 JSON `{ error: 'unauthorized' }`).
- `login-rate-limit.ts`: `isLockedOut(ip: string, now?: number): boolean`, `recordFailure(ip, now?)`, `clearFailures(ip)`; 5 failures per 10 minutes.
- `login/actions.ts`: `login(formData): Promise<{ ok: false; error: string }>` (redirects on success), `logout(): Promise<void>`.

- [ ] Rate-limit tests: 5th failure locks; lock clears after 10 min; `clearFailures` resets.
- [ ] Middleware matcher excludes `_next/static`, `_next/image`, `favicon.ico`. `/login` passes. Signed-out: paths under `/api/` → 401 JSON; everything else → redirect `/login?next=<path+search>`.
- [ ] Root layout: when `!hasSession()`, render `<LoginForm />` inside the shell with no nav, no scenario query and no `children`.
- [ ] `/login` page redirects to `/` when already signed in. Form uses the `useTransition` wrapper pattern from `branches/branch-form.tsx`.
- [ ] Sign-out button at the right of the top nav.
- [ ] Typecheck, commit.

### Task 3: Guard every action and route handler

**Files:** the 11 `'use server'` files and 8 `route.ts` files under `src/app`.

- [ ] First statement of every exported async function in the action files: `await requireSession();`
- [ ] First statement of every route handler: `if (!(await hasSession())) return unauthorized();`
- [ ] Check: count of exported async functions in action files equals count of `requireSession()` calls; every `route.ts` contains `hasSession`. Typecheck, commit.

### Task 4: Database lock

**Files:** Create `supabase/migrations/20261219000000_enable_rls.sql`. Modify `src/lib/supabase.ts` and every caller of `getServerClient`.

- [ ] Replace all `getServerClient()` with `getServiceClient()`; delete `getServerClient`, `getBrowserClient` and their imports.
- [ ] Migration: `alter table public.<t> enable row level security;` for `branches, crews, properties, optimization_runs, import_runs, import_skipped_rows, crew_recommendations, scenarios, snow_tier_rates`, plus `revoke all on all tables in schema public from anon, authenticated;`. No policies.
- [ ] `grep -r getServerClient src` → nothing. Typecheck, commit.

### Task 5: Solver secret

**Files:** Modify `solver/api/index.py`, `src/app/{optimize,recommend,compare}/actions.ts`. Create `src/lib/solver-headers.ts`.

- [ ] `solverHeaders(): Record<string, string>` → content-type plus `authorization: Bearer ${SOLVER_SHARED_SECRET}`; throws if unset. Used by the three fetches.
- [ ] `do_POST` first step: `hmac.compare_digest` on the bearer token; 401 JSON otherwise, 401 if env unset, before reading the body.
- [ ] Health `GET` drops `supabase_key_prefix` and `supabase_key_len`.
- [ ] Check: run `server.py` locally, POST without header → 401; with header → gets past auth. Commit.

### Task 6: Upgrade, docs, end-to-end check

**Files:** `package.json`, `package-lock.json`, `.env.example`, `CLAUDE.md`, `README.md` if it lists env vars.

- [ ] `npm i next@14.2.35 eslint-config-next@14.2.35 --save-exact`.
- [ ] `.env.example` gains the three vars; CLAUDE.md DB-access convention and env notes updated.
- [ ] `npm run typecheck && npm run lint && npm test && npm run build`.
- [ ] Browser: signed out → every nav path lands on `/login`; wrong password rejected; right password lands on requested page; sign-out returns to login. `curl` signed out: `/api/optimize/x/status` → 401; POST with a `Next-Action` header → no data; request with `x-middleware-subrequest` header → still no page content.
- [ ] Commit.
