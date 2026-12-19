/** Shared public demo account. Its password and email must never change. */
export const DEMO_EMAIL = 'demo@hustlebooks.app'

/** Cookie set when a password-reset link is verified; gates /auth/reset-password. */
export const RECOVERY_COOKIE = 'hb_recovery'
export const RECOVERY_COOKIE_MAX_AGE = 15 * 60

export const MIN_PASSWORD_LENGTH = 8

/**
 * Returns a same-origin relative path, or the fallback. Blocks open redirects
 * like `//evil.com`, `/\evil.com` and absolute URLs.
 */
export function safeNextPath(next: string | null | undefined, fallback = '/'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback
  if (next.startsWith('/login') || next.startsWith('/auth')) return fallback
  return next
}

/** Maps Supabase link error codes to a short code the login page understands. */
export function linkErrorCode(code: string | null | undefined): string {
  if (code === 'otp_expired') return 'link_expired'
  return 'link_invalid'
}
