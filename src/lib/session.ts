// Shared-password session tokens. Pure Web Crypto with no next/* imports, so
// the same code runs in middleware (edge runtime), server code and vitest.
//
// Token: `<expiry-ms>.<hex hmac-sha256(expiry)>`. The signing key is derived
// from AUTH_SECRET *and* APP_PASSWORD, so changing the password invalidates
// every cookie already issued. Everything fails closed when env is incomplete.

export const SESSION_COOKIE = 'truco_session';
export const SESSION_MAX_AGE_S = 60 * 60 * 24 * 30;

export type AuthEnv = { password?: string; secret?: string };

export function authEnv(): AuthEnv {
  return { password: process.env.APP_PASSWORD, secret: process.env.AUTH_SECRET };
}

const enc = new TextEncoder();

async function hmac(key: string | Uint8Array, message: string): Promise<Uint8Array> {
  const raw = typeof key === 'string' ? enc.encode(key) : key;
  const k = await crypto.subtle.importKey('raw', raw as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(message)));
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function complete(env: AuthEnv): env is { password: string; secret: string } {
  return Boolean(env.password) && Boolean(env.secret);
}

async function signingKey(env: { password: string; secret: string }): Promise<Uint8Array> {
  return hmac(env.secret, `session-key:${env.password}`);
}

export async function createSessionToken(env: AuthEnv, now: number = Date.now()): Promise<string | null> {
  if (!complete(env)) return null;
  const expiry = String(now + SESSION_MAX_AGE_S * 1000);
  return `${expiry}.${toHex(await hmac(await signingKey(env), expiry))}`;
}

export async function verifySessionToken(
  token: string | undefined | null,
  env: AuthEnv,
  now: number = Date.now()
): Promise<boolean> {
  if (!complete(env) || !token) return false;
  const match = /^(\d{1,16})\.([0-9a-f]{64})$/.exec(token);
  if (!match) return false;
  const [, expiry, sig] = match;
  if (Number(expiry) <= now) return false;
  const expected = toHex(await hmac(await signingKey(env), expiry));
  return equalBytes(enc.encode(sig), enc.encode(expected));
}

/** Compares HMAC digests of both values so timing doesn't leak length or prefix. */
export async function passwordMatches(candidate: string, env: AuthEnv): Promise<boolean> {
  if (!complete(env)) return false;
  const [a, b] = await Promise.all([hmac(env.secret, `pw:${candidate}`), hmac(env.secret, `pw:${env.password}`)]);
  return equalBytes(a, b);
}

/** Where to send someone after login. Only same-site paths; never back to /login. */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return '/';
  // URL parsers strip tab/CR/LF, so "/\t/evil.com" would collapse to "//evil.com".
  // Refuse any control character or whitespace outright.
  if (/[\u0000-\u0020\u007f-\u009f\u2028\u2029]/.test(next)) return '/';
  if (next === '/login' || next.startsWith('/login?') || next.startsWith('/login/')) return '/';
  return next;
}
