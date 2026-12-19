import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import {
  RECOVERY_COOKIE,
  RECOVERY_COOKIE_MAX_AGE,
  linkErrorCode,
  safeNextPath,
} from '@/lib/utils/auth'

/**
 * PKCE landing route for links in Supabase emails (signup confirmation and
 * password reset). Exchanges the one-time code for a session cookie.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl
  const code = searchParams.get('code')
  const next = safeNextPath(searchParams.get('next'))

  const loginWithError = (error: string) =>
    NextResponse.redirect(new URL(`/login?error=${error}`, origin))

  // Supabase appends these when the link is expired or already used
  const errorCode = searchParams.get('error_code') ?? searchParams.get('error')
  if (!code) return loginWithError(errorCode ? linkErrorCode(errorCode) : 'link_invalid')

  const supabase = await createClient()
  const { data, error } = await supabase.auth.exchangeCodeForSession(code)

  if (error) {
    // The code verifier lives in the browser that requested the email. Opened
    // elsewhere, Supabase has still confirmed the email, but no session exists.
    if (error.code === 'pkce_code_verifier_not_found' || error.name === 'AuthPKCECodeVerifierMissingError') {
      return loginWithError('other_browser')
    }
    return loginWithError(linkErrorCode(error.code))
  }

  // auth-js returns redirectType at runtime but omits it from this method's type
  const { redirectType } = data as { redirectType?: string | null }
  if (redirectType === 'PASSWORD_RECOVERY') {
    const response = NextResponse.redirect(new URL('/auth/reset-password', origin))
    response.cookies.set(RECOVERY_COOKIE, '1', {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: RECOVERY_COOKIE_MAX_AGE,
      path: '/',
    })
    return response
  }

  return NextResponse.redirect(new URL(next, origin))
}
