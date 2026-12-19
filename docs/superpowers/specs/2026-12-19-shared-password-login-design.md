# Shared-password login — design

## Intent

The tool is reachable by anyone with the URL: no sign-in, no session check, and
the database accepts the public anon key for every read and write. It holds the
client property list, labor hours and bid analysis. Close it so nothing is
visible or changeable without the team password.

## Goals

- Every page, route handler and server action refuses a visitor who has not
  entered the shared password.
- The Supabase anon key alone can no longer read or write any table.
- The solver only accepts jobs from the web app.
- Changing the password signs everyone out.

## Non-goals

- Individual accounts, roles, audit of who did what, password reset flow.
- Public sign-up.

## Anti-goals

- A login page that leaves the data reachable another way (direct Supabase
  REST, a route handler, the solver URL).
- Failing open: if the password or secret env vars are missing, the app must
  deny access, not skip the check.

## Approaches

1. **Individual invite-only Supabase Auth accounts.** Per-person removal, RLS
   keyed to signed-in users. More setup; rejected by Jon in favour of (2).
2. **One shared password, signed session cookie (chosen).** A password in an
   env var, an HMAC-signed cookie, checked in middleware and again in server
   code. Removing someone means changing the password for everyone.
3. **HTTP basic auth at the Coolify proxy.** No code, but no sign-out, a
   browser-native prompt, and it does nothing for the database or solver.

## Design

**Env vars (web app):** `APP_PASSWORD`, `AUTH_SECRET` (random, 32+ bytes),
`SOLVER_SHARED_SECRET`. **Solver app:** `SOLVER_SHARED_SECRET`.

**Session** (`src/lib/session.ts`): cookie `truco_session` =
`<expiry-ms>.<hmac-sha256>`; signing key derived from `AUTH_SECRET` +
`APP_PASSWORD`, so a password change invalidates every cookie. HttpOnly,
Secure in production, SameSite=Lax, 30-day life. Web Crypto only, so the same
code runs in middleware. Missing env → never valid.

**Login** (`/login` + server action): constant-time password compare; in-memory
limit of 5 failed attempts per IP per 10 minutes (single long-running
container, so memory is sufficient); redirects to the originally requested
path (same-origin paths only). Sign-out button in the top nav.

**Enforcement, two layers:**
- `src/middleware.ts`: every path except `/login` and Next static assets.
  Pages redirect to `/login?next=…`; `/api/*` and other route handlers get 401.
- In server code: `requireSession()` at the top of every server action (11
  files) and route handler (8 files). The root layout renders the login form
  in place of `children` when there is no session, so no page renders even if
  middleware is skipped.
- Bump `next` and `eslint-config-next` 14.2.18 → 14.2.35. 14.2.18 has a known
  middleware-bypass flaw (CVE-2025-29927, fixed in 14.2.25).

**Database:** migration enabling row-level security on all nine tables with no
policies, which blocks the anon key entirely; the service role bypasses RLS.
Page reads move from `getServerClient()` (anon) to `getServiceClient()`;
`getServerClient` and `getBrowserClient` are deleted (nothing uses the browser
client). The solver already uses the service key. This replaces the CLAUDE.md
convention "client/RSC → anon client"; update CLAUDE.md.

**Solver:** `do_POST` requires `Authorization: Bearer <SOLVER_SHARED_SECRET>`,
constant-time compare, 401 otherwise, and refuses all jobs if the env var is
unset. The three web actions that call the solver send the header. The health
`GET` stops returning the service-key prefix.

**Tests:** vitest for sign/verify (valid, expired, tampered, wrong password,
missing env) and the `next` path sanitiser.

## Rollout order

1. Set the env vars on both Coolify apps.
2. Redeploy solver, then web.
3. Run the RLS migration (after the web deploy, since the old build reads with
   the anon key).

## Left to the builder

Login page styling (existing shadcn primitives), exact rate-limit bookkeeping,
middleware matcher pattern.
