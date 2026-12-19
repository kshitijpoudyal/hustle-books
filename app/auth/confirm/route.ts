import { NextResponse, type NextRequest } from 'next/server'
import type { EmailOtpType } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import {
  RECOVERY_COOKIE,
  RECOVERY_COOKIE_MAX_AGE,
  linkErrorCode,
  safeNextPath,
} from '@/lib/utils/auth'

const OTP_TYPES: EmailOtpType[] = ['signup', 'invite', 'magiclink', 'recovery', 'email_change', 'email']

/**
 * Token-hash landing route for Supabase email templates of the form
 * `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery`.
 * Unlike the PKCE code flow, this works when the link is opened in a
 * different browser or device from the one that requested it.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl
  const tokenHash = searchParams.get('token_hash')
  const typeParam = searchParams.get('type')
  const next = safeNextPath(searchParams.get('next'))

  const type = OTP_TYPES.find(t => t === typeParam)
  if (!tokenHash || !type) {
    return NextResponse.redirect(new URL('/login?error=link_invalid', origin))
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash })

  if (error) {
    return NextResponse.redirect(new URL(`/login?error=${linkErrorCode(error.code)}`, origin))
  }

  if (type === 'recovery') {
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
