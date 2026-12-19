'use server';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { clearFailures, isLockedOut, recordFailure } from '@/lib/login-rate-limit';
import {
  SESSION_COOKIE,
  SESSION_MAX_AGE_S,
  authEnv,
  createSessionToken,
  passwordMatches,
  safeNextPath,
} from '@/lib/session';

export type LoginResult = { ok: false; error: string };

function clientIp(): string {
  const h = headers();
  return h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'unknown';
}

export async function login(formData: FormData): Promise<LoginResult> {
  const env = authEnv();
  if (!env.password || !env.secret) {
    return { ok: false, error: 'Login is not configured. Set APP_PASSWORD and AUTH_SECRET on the server.' };
  }

  const ip = clientIp();
  if (isLockedOut(ip)) {
    return { ok: false, error: 'Too many wrong attempts. Try again in 10 minutes.' };
  }

  // Count the attempt BEFORE the async compare. The lockout check above and
  // this write run in the same synchronous turn, so parallel guesses from one
  // IP cannot all slip past the limit; a correct password clears the count.
  recordFailure(ip);

  const password = String(formData.get('password') ?? '');
  if (!(await passwordMatches(password, env))) {
    return { ok: false, error: 'Wrong password.' };
  }
  clearFailures(ip);

  const token = await createSessionToken(env);
  if (!token) return { ok: false, error: 'Login is not configured.' };
  cookies().set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_S,
  });
  redirect(safeNextPath(String(formData.get('next') ?? '')));
}

export async function logout(): Promise<void> {
  cookies().delete(SESSION_COOKIE);
  redirect('/login');
}
