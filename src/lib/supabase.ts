import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

// The only Supabase client in the web app. Row-level security is enabled on
// every table with no policies, so the anon key can read and write nothing;
// all access goes through this service-role client, on the server, behind the
// session checks in src/lib/auth.ts. NEVER import this from a client component.
export function getServiceClient() {
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
