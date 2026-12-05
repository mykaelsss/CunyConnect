import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

import { supabasePublishableKey, supabaseUrl } from '@/lib/env';

/** The pages a signed-out visitor may open. Everything else needs a session. */
const SIGNED_OUT_PATHS = ['/welcome', '/sign-up', '/sign-in', '/forgot-password', '/verify'];

/**
 * Runs before every page: refreshes the Student's session cookie so server-rendered pages see a valid session,
 * and sends a signed-out visitor to the Campus picker before any signed-in page starts loading.
 * Which signed-in page a Student may see (choosing a password, profile setup or the app) is decided in the
 * browser by StageGate, since that needs their Student record.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  let cacheHeaders: Record<string, string> = {};

  const supabase = createServerClient(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        cacheHeaders = headers;
        for (const [key, value] of Object.entries(headers)) {
          response.headers.set(key, value);
        }
      },
    },
  });

  // Checks the session and refreshes it when it has expired. Nothing may run between creating the client and this.
  const { data } = await supabase.auth.getClaims();
  const signedIn = data?.claims != null;

  const { pathname, search } = request.nextUrl;
  if (!signedIn && pathname === '/api/chat-token') {
    const unauthorized = NextResponse.json({ error: 'Sign in to chat.' }, { status: 401 });
    for (const cookie of response.cookies.getAll()) unauthorized.cookies.set(cookie);
    unauthorized.headers.set('Cache-Control', 'private, no-store');
    return unauthorized;
  }
  if (!signedIn && !SIGNED_OUT_PATHS.includes(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = '/welcome';
    url.search = pathname === '/' ? '' : `?next=${encodeURIComponent(pathname + search)}`;
    const redirect = NextResponse.redirect(url);
    // Keep any cookie changes, such as clearing a session that could not be refreshed, and the headers that stop
    // a CDN from caching them.
    for (const cookie of response.cookies.getAll()) {
      redirect.cookies.set(cookie);
    }
    for (const [key, value] of Object.entries(cacheHeaders)) {
      redirect.headers.set(key, value);
    }
    return redirect;
  }

  return response;
}

export const config = {
  // Skip Next's own files, images and the favicon.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'],
};
