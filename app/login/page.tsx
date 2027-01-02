'use client'

import { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { BookOpen, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { DEMO_EMAIL, MIN_PASSWORD_LENGTH, safeNextPath } from '@/lib/utils/auth'

type Mode = 'login' | 'signup' | 'forgot'

const DEMO_PASSWORD = 'HustleDemo2024'

const LINK_ERRORS: Record<string, string> = {
  link_expired: 'That link has expired or was already used. Request a new one below.',
  link_invalid: "That link isn't valid. Request a new one below.",
  other_browser:
    'That link was opened in a different browser from the one you used. If you were confirming your email, it is confirmed, so sign in. If you were resetting your password, request a new link and open it in this browser.',
}

const inputClass =
  'w-full bg-[var(--surface-container-highest)] border-none rounded-full px-5 py-3.5 text-base text-[var(--on-surface)] placeholder:text-[var(--on-surface-variant)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/20'

function authRedirectUrl(next: string) {
  return `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  )
}

function LoginForm() {
  const searchParams = useSearchParams()
  const next = safeNextPath(searchParams.get('next'))
  const linkError = searchParams.get('error')

  const [mode, setMode] = useState<Mode>(searchParams.get('mode') === 'forgot' ? 'forgot' : 'login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(linkError ? LINK_ERRORS[linkError] ?? LINK_ERRORS.link_invalid : null)
  const [notice, setNotice] = useState<{ title: string; body: string } | null>(null)
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null)

  function switchMode(nextMode: Mode) {
    setMode(nextMode)
    setError(null)
    setNotice(null)
    setUnconfirmedEmail(null)
    setPassword('')
  }

  function fillDemo() {
    switchMode('login')
    setEmail(DEMO_EMAIL)
    setPassword(DEMO_PASSWORD)
  }

  async function resendConfirmation() {
    if (!unconfirmedEmail) return
    setLoading(true)
    const supabase = createClient()
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: unconfirmedEmail,
      options: { emailRedirectTo: authRedirectUrl('/') },
    })
    setLoading(false)
    if (error) {
      setError(error.message)
      return
    }
    setError(null)
    setUnconfirmedEmail(null)
    setNotice({ title: 'Check your inbox', body: `We sent a new confirmation link to ${unconfirmedEmail}.` })
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setNotice(null)
    setUnconfirmedEmail(null)

    const supabase = createClient()
    const cleanEmail = email.trim().toLowerCase()

    if (mode === 'login') {
      const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password })
      if (error) {
        if (error.code === 'email_not_confirmed') {
          setError('Please confirm your email before signing in.')
          setUnconfirmedEmail(cleanEmail)
        } else if (error.code === 'invalid_credentials') {
          setError('Incorrect email or password.')
        } else {
          setError(error.message)
        }
        setLoading(false)
        return
      }
      toast.success('Signed in successfully')
      // Full page load so the app's providers initialise with the new session
      // (first-time profile and default rate snapshot are created there).
      window.location.assign(next)
      return
    }

    if (mode === 'signup') {
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: { full_name: fullName.trim() },
          emailRedirectTo: authRedirectUrl('/'),
        },
      })
      if (error) {
        setError(error.message)
        setLoading(false)
        return
      }
      if (data.session) {
        // Email confirmation is off: the user is already signed in
        toast.success('Account created')
        window.location.assign('/')
        return
      }
      setMode('login')
      setPassword('')
      setFullName('')
      setNotice({
        title: 'Check your inbox',
        body: `We sent a confirmation link to ${cleanEmail}. Click it to activate your account. If you already have an account, sign in or reset your password instead.`,
      })
      setLoading(false)
      return
    }

    // forgot
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: authRedirectUrl('/auth/reset-password'),
    })
    setLoading(false)
    if (error) {
      setError(error.status === 429 || error.code === 'over_email_send_rate_limit' ? 'Too many requests. Please wait a minute and try again.' : error.message)
      return
    }
    setNotice({
      title: 'Check your inbox',
      body: `If an account exists for ${cleanEmail}, we sent a link to reset your password. Open it in this browser.`,
    })
  }

  const heading = mode === 'login' ? 'Welcome back' : mode === 'signup' ? 'Get started' : 'Forgot your password?'
  const subheading =
    mode === 'login'
      ? 'Track your income, expenses, and real profit — all in one place.'
      : mode === 'signup'
        ? 'Track every hustle. See true profit after fuel, fees, and taxes.'
        : "Enter your account email and we'll send you a link to set a new password."
  const cardTitle = mode === 'login' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Reset password'
  const submitLabel = mode === 'login' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Send reset link'

  return (
    <div className="min-h-screen bg-[var(--surface)] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-[960px] grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-16 items-center">

        {/* ── Brand ── */}
        <div className="space-y-6">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-[var(--secondary)]" strokeWidth={2} />
            <span className="font-semibold text-base text-[var(--on-surface)]">HustleBooks</span>
          </div>

          <div>
            <h1 className="font-headline text-4xl lg:text-5xl font-black text-[var(--primary)] leading-tight tracking-tight">
              {heading}
            </h1>
            <p className="text-base text-[var(--on-surface-variant)] mt-3 max-w-sm leading-relaxed">
              {subheading}
            </p>
          </div>
        </div>

        {/* ── Auth card ── */}
        <div className="bg-[var(--surface-container-low)] squircle p-6 sm:p-8 shadow-[0_12px_32px_rgba(30,58,95,0.06)]">
          <h2 className="font-headline text-xl font-bold text-[var(--primary)] mb-6">{cardTitle}</h2>

          {/* Success / pending banner */}
          {notice && (
            <div role="status" className="mb-6 rounded-3xl p-5" style={{ backgroundColor: 'rgba(0,106,104,0.08)' }}>
              <p className="font-label text-[11px] uppercase tracking-wider mb-1" style={{ color: 'var(--secondary)' }}>{notice.title}</p>
              <p className="text-sm text-[var(--on-surface)]">{notice.body}</p>
            </div>
          )}

          {/* Demo credentials banner */}
          {mode === 'login' && (
            <div className="mb-6 rounded-3xl p-5" style={{ backgroundColor: 'rgba(44,166,164,0.08)' }}>
              <p className="font-label text-[11px] uppercase tracking-wider mb-2" style={{ color: 'var(--secondary)' }}>Try the demo</p>
              <div className="space-y-0.5 mb-3">
                <p className="text-sm text-[var(--on-surface)]"><span className="text-[var(--on-surface-variant)] text-xs">Email</span> · {DEMO_EMAIL}</p>
                <p className="text-sm text-[var(--on-surface)]"><span className="text-[var(--on-surface-variant)] text-xs">Password</span> · {DEMO_PASSWORD}</p>
              </div>
              <button
                type="button"
                onClick={fillDemo}
                data-count="Filled in demo login"
                className="w-full min-h-11 rounded-full text-sm font-headline font-bold transition-opacity hover:opacity-80"
                style={{ backgroundColor: 'rgba(44,166,164,0.15)', color: 'var(--secondary)' }}
              >
                Use demo login
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label htmlFor="full-name" className="block font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)] mb-2">Full name</label>
                <input
                  id="full-name"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  placeholder="Jane Smith"
                  required
                  className={inputClass}
                />
              </div>
            )}

            <div>
              <label htmlFor="email" className="block font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)] mb-2">Email</label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                inputMode="email"
                autoCapitalize="none"
                spellCheck={false}
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
                className={inputClass}
              />
            </div>

            {mode !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="password" className="block font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)]">Password</label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs text-[var(--secondary)] hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <input
                  id="password"
                  type="password"
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  minLength={mode === 'signup' ? MIN_PASSWORD_LENGTH : undefined}
                  aria-describedby={mode === 'signup' ? 'password-hint' : undefined}
                  className={inputClass}
                />
                {mode === 'signup' && (
                  <p id="password-hint" className="text-xs mt-1.5 text-[var(--on-surface-variant)]">
                    At least {MIN_PASSWORD_LENGTH} characters.
                  </p>
                )}
              </div>
            )}

            {error && (
              <div role="alert" className="text-sm text-[var(--expense)] bg-[var(--expense)]/10 rounded-3xl px-5 py-3">
                <p>{error}</p>
                {unconfirmedEmail && (
                  <button
                    type="button"
                    onClick={resendConfirmation}
                    disabled={loading}
                    className="mt-1.5 font-medium underline disabled:opacity-50"
                  >
                    Resend confirmation email
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              data-count={mode === 'login' ? 'Pressed sign in' : mode === 'signup' ? 'Pressed create account' : undefined}
              disabled={loading}
              className="w-full mt-2 min-h-12 rounded-full font-headline font-bold text-[var(--on-primary)] bg-[var(--primary)] hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity flex items-center justify-center gap-2"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {submitLabel}
            </button>
          </form>

          <p className="text-sm text-center text-[var(--on-surface-variant)] mt-6">
            {mode === 'login' ? "Don't have an account?" : mode === 'signup' ? 'Already have an account?' : 'Remembered it?'}{' '}
            <button
              type="button"
              onClick={() => switchMode(mode === 'login' ? 'signup' : 'login')}
              data-count={mode === 'login' ? 'Opened sign-up' : undefined}
              className="text-[var(--secondary)] hover:underline font-medium"
            >
              {mode === 'login' ? 'Sign up' : 'Sign in'}
            </button>
          </p>

          <p className="mt-6 text-center text-xs" style={{ color: 'var(--on-surface-variant)' }}>
            Powered by{' '}
            <a
              href="https://www.kshitijstudio.com"
              data-count="Opened KshitijStudio link"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium hover:underline"
              style={{ color: 'var(--secondary)' }}
            >
              KshitijStudio
            </a>
          </p>
        </div>

      </div>
    </div>
  )
}
