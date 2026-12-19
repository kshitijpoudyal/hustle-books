import { cookies } from 'next/headers'
import Link from 'next/link'
import { BookOpen } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { RECOVERY_COOKIE } from '@/lib/utils/auth'
import ResetPasswordForm from './reset-password-form'

export const metadata = { title: 'Reset password · HustleBooks' }

export default async function ResetPasswordPage() {
  const cookieStore = await cookies()
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const canReset = Boolean(user && cookieStore.get(RECOVERY_COOKIE))

  return (
    <div className="min-h-screen bg-[var(--surface-container-lowest)] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center gap-2.5">
          <BookOpen className="w-5 h-5 text-[var(--secondary)]" strokeWidth={2} />
          <span className="font-semibold text-base text-[var(--on-surface)]">HustleBooks</span>
        </div>

        <div className="bg-[var(--surface)] rounded-2xl border border-[var(--border)] shadow-sm p-8">
          {canReset ? (
            <>
              <h1 className="text-lg font-semibold text-[var(--on-surface)] mb-1">Set a new password</h1>
              <p className="text-sm text-[var(--on-surface-variant)] mb-6">
                For {user?.email}
              </p>
              <ResetPasswordForm />
            </>
          ) : (
            <>
              <h1 className="text-lg font-semibold text-[var(--on-surface)] mb-2">Reset link expired</h1>
              <p className="text-sm text-[var(--on-surface-variant)] mb-6">
                Password reset links work once and expire after a short time. Request a new one and open it in this browser.
              </p>
              <Link
                href="/login?mode=forgot"
                className="w-full py-2.5 rounded-lg text-sm font-medium text-[var(--on-primary)] bg-[var(--primary)] hover:opacity-90 transition-opacity flex items-center justify-center"
              >
                Request a new link
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
