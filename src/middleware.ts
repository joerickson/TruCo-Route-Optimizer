import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, authEnv, verifySessionToken } from '@/lib/session';

// First gate: no valid session cookie, no page. Server actions, route handlers
// and the root layout re-check (src/lib/auth.ts) so this is not the only one.
export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (pathname === '/login') return NextResponse.next();

  if (await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value, authEnv())) {
    return NextResponse.next();
  }

  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.search = '';
  if (pathname !== '/') url.searchParams.set('next', pathname + search);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
