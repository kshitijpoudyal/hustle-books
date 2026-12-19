import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { safeNextPath } from '@/lib/utils/auth'

export async function proxy(request: NextRequest) {
  // Kshitij Studio API: authenticated by its own Studio token, not a user session
  if (request.nextUrl.pathname.startsWith('/api/studio/')) return NextResponse.next()

  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Refresh session — do not remove this
  const { data: { user } } = await supabase.auth.getUser()

  const { pathname, searchParams } = request.nextUrl

  // Keep any refreshed auth cookies when redirecting
  const redirectWithCookies = (url: URL) => {
    const response = NextResponse.redirect(url)
    supabaseResponse.cookies.getAll().forEach(cookie => response.cookies.set(cookie))
    return response
  }

  // Email links fall back to the Site URL (e.g. "/?code=…") when the
  // redirect URL isn't allow-listed in Supabase. Hand those to the callback.
  if (pathname === '/' || pathname === '/login') {
    const code = searchParams.get('code')
    const errorCode = searchParams.get('error_code')
    if (code || errorCode) {
      const url = request.nextUrl.clone()
      url.pathname = '/auth/callback'
      url.search = ''
      if (code) url.searchParams.set('code', code)
      if (errorCode) url.searchParams.set('error_code', errorCode)
      return redirectWithCookies(url)
    }
  }

  // Redirect unauthenticated users to /login, remembering where they were going
  if (!user && !pathname.startsWith('/login') && !pathname.startsWith('/auth')) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.search = ''
    if (pathname !== '/') url.searchParams.set('next', pathname + request.nextUrl.search)
    return redirectWithCookies(url)
  }

  // Redirect authenticated users away from /login
  if (user && pathname === '/login') {
    return redirectWithCookies(new URL(safeNextPath(searchParams.get('next')), request.url))
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|sw\\.js|manifest\\.json|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
