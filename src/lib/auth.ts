import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { NextResponse } from 'next/server';
import { SESSION_COOKIE, authEnv, verifySessionToken } from './session';

// Server-side session checks. Middleware is the first gate; these are the
// second, called inside every server action, route handler and the root
// layout so nothing depends on middleware alone having run.

export async function hasSession(): Promise<boolean> {
  return verifySessionToken(cookies().get(SESSION_COOKIE)?.value, authEnv());
}

/** For server actions: bounce to /login when there is no valid session. */
export async function requireSession(): Promise<void> {
  if (!(await hasSession())) redirect('/login');
}

/** For route handlers: `if (!(await hasSession())) return unauthorized();` */
export function unauthorized(): NextResponse {
  return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
}
