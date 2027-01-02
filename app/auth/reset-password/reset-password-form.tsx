'use client'

import { useActionState, useEffect } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { MIN_PASSWORD_LENGTH } from '@/lib/utils/auth'
import { resetPassword, type ResetPasswordState } from './actions'

const initialState: ResetPasswordState = { error: null, fieldErrors: {}, done: false }

const inputClass =
  'w-full bg-[var(--surface-container-highest)] border-none rounded-full px-5 py-3.5 text-base text-[var(--on-surface)] placeholder:text-[var(--on-surface-variant)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/20'

export default function ResetPasswordForm() {
  const [state, formAction, pending] = useActionState(resetPassword, initialState)

  useEffect(() => {
    if (state.done) {
      toast.success('Password updated')
      // Full load so the app's providers pick up the signed-in session
      window.location.assign('/')
    }
  }, [state.done])

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <div>
        <label htmlFor="password" className="block font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)] mb-2">
          New password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          aria-invalid={Boolean(state.fieldErrors.password)}
          aria-describedby="password-hint"
          className={inputClass}
        />
        <p id="password-hint" className={`text-xs mt-1.5 ${state.fieldErrors.password ? 'text-[var(--expense)]' : 'text-[var(--on-surface-variant)]'}`}>
          {state.fieldErrors.password ?? `At least ${MIN_PASSWORD_LENGTH} characters.`}
        </p>
      </div>

      <div>
        <label htmlFor="confirm" className="block font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)] mb-2">
          Confirm new password
        </label>
        <input
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          aria-invalid={Boolean(state.fieldErrors.confirm)}
          className={inputClass}
        />
        {state.fieldErrors.confirm && (
          <p className="text-xs mt-1.5 text-[var(--expense)]">{state.fieldErrors.confirm}</p>
        )}
      </div>

      {state.error && (
        <p role="alert" className="text-sm text-[var(--expense)] bg-[var(--expense)]/10 rounded-3xl px-5 py-3">
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending || state.done}
        className="w-full mt-2 min-h-12 rounded-full font-headline font-bold text-[var(--on-primary)] bg-[var(--primary)] hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity flex items-center justify-center gap-2"
      >
        {pending && <Loader2 className="w-4 h-4 animate-spin" />}
        Update password
      </button>
    </form>
  )
}
