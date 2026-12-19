-- Lock the database to the service role.
--
-- Until now RLS was disabled everywhere and the public anon key could read and
-- write every table directly through the Supabase REST API, regardless of what
-- the web app did. The web app now sits behind a shared-password login and
-- reads/writes only with the service-role key (server-side); the solver has
-- always used the service-role key. So: enable RLS on every table with NO
-- policies, and revoke table privileges from the anon and authenticated roles.
-- The service role bypasses RLS and is unaffected.
--
-- Supersedes 20260527000000_crew_recommendations_disable_rls.sql.
-- Run AFTER deploying the web build that no longer uses the anon key.

alter table public.branches             enable row level security;
alter table public.crews                enable row level security;
alter table public.properties           enable row level security;
alter table public.optimization_runs    enable row level security;
alter table public.import_runs          enable row level security;
alter table public.import_skipped_rows  enable row level security;
alter table public.crew_recommendations enable row level security;
alter table public.scenarios            enable row level security;
alter table public.snow_tier_rates      enable row level security;

revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated;

-- Tables created later should start locked too.
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
