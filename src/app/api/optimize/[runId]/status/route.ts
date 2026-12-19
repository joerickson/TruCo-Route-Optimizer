import { hasSession, unauthorized } from '@/lib/auth';
import { NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: { runId: string } }) {
  if (!(await hasSession())) return unauthorized();
  const supabase = getServiceClient();
  const { data, error } = await supabase
    .from('optimization_runs')
    .select('id, status, started_at, completed_at, failure_reason, solver_runtime_seconds')
    .eq('id', params.runId)
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'not found' }, { status: 404 });
  return NextResponse.json(data);
}
