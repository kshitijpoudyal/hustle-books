'use server'

import { cookies } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { DEMO_EMAIL, MIN_PASSWORD_LENGTH, RECOVERY_COOKIE } from '@/lib/utils/auth'

export type ResetPasswordState = {
  error: string | null
  fieldErrors: { password?: string; confirm?: string }
  done: boolean
}

export async function resetPassword(
  _prev: ResetPasswordState,
  formData: FormData,
): Promise<ResetPasswordState> {
  const password = String(formData.get('password') ?? '')
  const confirm = String(formData.get('confirm') ?? '')

  const fieldErrors: ResetPasswordState['fieldErrors'] = {}
  if (password.length < MIN_PASSWORD_LENGTH) {
    fieldErrors.password = `Use at least ${MIN_PASSWORD_LENGTH} characters.`
  }
  if (confirm !== password) fieldErrors.confirm = "Passwords don't match."
  if (fieldErrors.password || fieldErrors.confirm) return { error: null, fieldErrors, done: false }

  const cookieStore = await cookies()
  if (!cookieStore.get(RECOVERY_COOKIE)) {
    return { error: 'This reset link has expired. Request a new one from the sign-in page.', fieldErrors: {}, done: false }
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return { error: 'This reset link has expired. Request a new one from the sign-in page.', fieldErrors: {}, done: false }
  }
  if (user.email?.toLowerCase() === DEMO_EMAIL) {
    return { error: "The demo account's password can't be changed.", fieldErrors: {}, done: false }
  }

  const { error } = await supabase.auth.updateUser({ password })
  if (error) {
    if (error.code === 'same_password') {
      return { error: null, fieldErrors: { password: 'Choose a password different from your old one.' }, done: false }
    }
    if (error.code === 'weak_password') {
      return { error: null, fieldErrors: { password: error.message }, done: false }
    }
    return { error: error.message, fieldErrors: {}, done: false }
  }

  cookieStore.delete(RECOVERY_COOKIE)
  return { error: null, fieldErrors: {}, done: true }
}
