'use client'

import { useState, useMemo, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { toast } from 'sonner'
import { Loader2, ArrowRight, TriangleAlert, History } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useHustles } from '@/lib/hooks/use-hustles'
import { useIncome } from '@/lib/hooks/use-income'
import { useExpenses } from '@/lib/hooks/use-expenses'
import { ImageAttachment } from '@/components/image-attachment'
import { useRates } from '@/lib/hooks/use-rates'
import { resolveSnapshot } from '@/lib/utils/rate-resolver'
import { calcFuelCost, calcDepreciationCost, calcNetMargin, calcMileagePreviewTotal, getIrsRateForDate } from '@/lib/utils/calculations'
import { formatCentsPerMile, formatCurrency, formatGasPrice, formatMpg } from '@/lib/utils/formatters'
import { EXPENSE_CATEGORIES, EXPENSE_PRESETS } from '@/lib/utils/constants'
import { useFeatureFlags } from '@/lib/context/feature-flags-context'
import FieldError from '@/components/shared/field-error'
import { focusFirstInvalid } from '@/lib/utils/focus-invalid'
import CalculatorButton from '@/components/calculator/calculator-button'
import type { ExpenseEntry, IncomeEntry } from '@/lib/types'

const CalculatorModal = dynamic(() => import('@/components/calculator/calculator-modal'), { ssr: false })

type Tab = 'income' | 'expense'
type FormErrors = { hustle?: string; amount?: string; date?: string }

function todayStr(): string {
  return new Date().toISOString().split('T')[0]
}

function yesterdayStr(): string {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  return d.toISOString().split('T')[0]
}

function ChevronDown() {
  return (
    <svg width="14" height="9" viewBox="0 0 14 9" fill="none" className="pointer-events-none flex-shrink-0">
      <path d="M1 1l6 6 6-6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export default function LogPage() {
  const router = useRouter()
  const { hustles, loading: hustlesLoading } = useHustles()
  const { createIncome } = useIncome()
  const { createExpense } = useExpenses()
  const { snapshots, loading: ratesLoading } = useRates()
  const { flag } = useFeatureFlags()
  const dateShortcutsEnabled = flag('DATE_SHORTCUTS')
  const logAgainEnabled = flag('LOG_AGAIN')
  const mileagePresetsEnabled = flag('MILEAGE_PRESETS')
  const ratesNudgeEnabled = flag('RATES_NUDGE')
  const expensePresetsEnabled = flag('EXPENSE_PRESETS')

  const [tab, setTab] = useState<Tab>('income')
  const [submitting, setSubmitting] = useState(false)

  const [errors, setErrors] = useState<FormErrors>({})
  const [showMore, setShowMore] = useState(false)
  const [showCalculator, setShowCalculator] = useState(false)

  // Income state. A null hustle means not chosen yet, so the last one used is preselected.
  const [chosenHustleId, setChosenHustleId] = useState<string | null>(null)
  const [incomeAmount, setIncomeAmount] = useState('')
  const [incomeCogs, setIncomeCogs] = useState('')
  const [incomeDesc, setIncomeDesc] = useState('')
  const [incomeMileage, setIncomeMileage] = useState('')
  const [incomeDate, setIncomeDate] = useState(todayStr())

  const [incomeTaxable, setIncomeTaxable] = useState(true)
  const [incomeReceiptUrl, setIncomeReceiptUrl] = useState<string | null>(null)

  // Expense state
  const [expenseHustleId, setExpenseHustleId] = useState('')
  const [expenseAmount, setExpenseAmount] = useState('')
  const [expenseCategory, setExpenseCategory] = useState<ExpenseEntry['category']>('fuel')
  const [expenseDesc, setExpenseDesc] = useState('')
  const [expenseRecurring, setExpenseRecurring] = useState(false)
  const [expenseDate, setExpenseDate] = useState(todayStr())
  const [expenseReceiptUrl, setExpenseReceiptUrl] = useState<string | null>(null)
  const [hasMileageOnDate, setHasMileageOnDate] = useState(false)
  const [lastEntry, setLastEntry] = useState<IncomeEntry | null>(null)

  const activeHustles = hustles.filter(h => h.is_active)
  const defaultHustleId = activeHustles.find(h => h.id === lastEntry?.hustle_id)?.id
    ?? (activeHustles.length === 1 ? activeHustles[0].id : '')
  const incomeHustleId = chosenHustleId ?? defaultHustleId

  // Check if any income entry on the same date already has mileage tracked
  useEffect(() => {
    if (expenseCategory !== 'fuel' || !expenseDate) {
      setHasMileageOnDate(false)
      return
    }
    let cancelled = false
    const supabase = createClient()
    supabase
      .from('income')
      .select('id')
      .eq('date', expenseDate)
      .gt('mileage', 0)
      .limit(1)
      .then(({ data }: { data: { id: string }[] | null }) => {
        if (!cancelled) setHasMileageOnDate((data?.length ?? 0) > 0)
      })
    return () => { cancelled = true }
  }, [expenseCategory, expenseDate])

  useEffect(() => {
    const supabase = createClient()
    let cancelled = false
    supabase
      .from('income')
      .select('*, hustle:hustles(id, name, color, icon, category, is_active, user_id, created_at)')
      .order('created_at', { ascending: false })
      .limit(1)
      .then(({ data }: { data: IncomeEntry[] | null }) => {
        if (!cancelled && data?.[0]) setLastEntry(data[0])
      })
    return () => { cancelled = true }
  }, [])

  const ratePreview = useMemo(() => {
    const miles = parseFloat(incomeMileage)
    if (!miles || miles <= 0 || ratesLoading) return null
    const snapshot = resolveSnapshot(snapshots, new Date(incomeDate + 'T00:00:00'))
    if (!snapshot) return null
    return {
      snapshot,
      fuelCost: calcFuelCost(miles, snapshot),
      deprCost: calcDepreciationCost(miles, snapshot),
    }
  }, [incomeMileage, incomeDate, snapshots, ratesLoading])

  function resetIncomeForm() {
    setChosenHustleId(null); setIncomeAmount(''); setIncomeCogs(''); setIncomeDesc('')
    setIncomeMileage(''); setIncomeDate(todayStr()); setIncomeTaxable(true); setIncomeReceiptUrl(null)
  }
  function fillFromLastEntry() {
    if (!lastEntry) return
    setChosenHustleId(lastEntry.hustle_id)
    setIncomeMileage(lastEntry.mileage != null ? String(lastEntry.mileage) : '')
    setIncomeDesc(lastEntry.description ?? '')
  }

  function resetExpenseForm() {
    setExpenseHustleId(''); setExpenseAmount(''); setExpenseCategory('fuel')
    setExpenseDesc(''); setExpenseRecurring(false); setExpenseDate(todayStr()); setExpenseReceiptUrl(null)
  }

  function validate(found: FormErrors) {
    setErrors(found)
    const ok = !Object.values(found).some(Boolean)
    if (!ok) focusFirstInvalid()
    return ok
  }
  function changeTab(next: Tab) { setTab(next); setErrors({}) }

  async function doSubmitIncome() {
    const amount = parseFloat(incomeAmount)
    if (!validate({
      hustle: incomeHustleId ? undefined : 'Choose a hustle',
      amount: amount > 0 ? undefined : 'Enter an amount above $0',
      date: incomeDate ? undefined : 'Choose a date',
    })) return
    setSubmitting(true)
    const miles = parseFloat(incomeMileage) || undefined
    const cogs = isReselling ? (parseFloat(incomeCogs) || undefined) : undefined
    const ok = await createIncome({
      hustle_id: incomeHustleId, amount,
      description: incomeDesc.trim() || undefined,
      mileage: miles, cogs, date: incomeDate, mileage_method: 'actual',
      is_taxable: incomeTaxable,
      receipt_image_url: incomeReceiptUrl,
    })
    setSubmitting(false)
    if (ok) { toast.success('Income saved'); resetIncomeForm(); router.push('/') }
  }

  async function doSubmitExpense() {
    const amount = parseFloat(expenseAmount)
    if (!validate({
      amount: amount > 0 ? undefined : 'Enter an amount above $0',
      date: expenseDate ? undefined : 'Choose a date',
    })) return
    setSubmitting(true)
    const ok = await createExpense({
      hustle_id: expenseHustleId || null, amount, category: expenseCategory,
      description: expenseDesc.trim() || undefined,
      is_recurring: expenseRecurring, date: expenseDate,
      receipt_image_url: expenseReceiptUrl,
    })
    setSubmitting(false)
    if (ok) { toast.success('Expense saved'); resetExpenseForm(); router.push('/') }
  }

  function handleIncomeSubmit(e: React.FormEvent) { e.preventDefault(); doSubmitIncome() }
  function handleExpenseSubmit(e: React.FormEvent) { e.preventDefault(); doSubmitExpense() }

  const selectedHustle = useMemo(
    () => activeHustles.find(h => h.id === incomeHustleId) ?? null,
    [incomeHustleId, activeHustles]
  )
  const isReselling = selectedHustle?.category === 'reselling_and_flipping'

  // Shared label style
  const labelCls = 'font-label text-[11px] font-semibold uppercase tracking-wider text-[var(--on-surface-variant)] mb-2 block'
  // Bare input inside squircle card (no border, transparent bg)
  const bareInput = 'bg-transparent w-full border-none p-0 focus:ring-0 focus:outline-none text-[var(--primary)] font-headline font-bold'

  function DateShortcuts({ value, onChange }: { value: string; onChange: (v: string) => void }) {
    if (!dateShortcutsEnabled) return null
    const today = todayStr()
    const yesterday = yesterdayStr()
    return (
      <div className="flex gap-2 mb-2">
        {[{ label: 'Today', val: today }, { label: 'Yesterday', val: yesterday }].map(({ label, val }) => (
          <button
            key={val}
            type="button"
            onClick={() => onChange(val)}
            className="px-4 min-h-11 rounded-full font-label text-[11px] uppercase tracking-wider transition-colors"
            style={{
              backgroundColor: value === val ? 'var(--primary)' : 'var(--surface-container-high)',
              color: value === val ? 'white' : 'var(--on-surface-variant)',
            }}
          >
            {label}
          </button>
        ))}
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[var(--surface)]">

      {/* ══════════════════ MOBILE ══════════════════ */}
      <div className="lg:hidden pb-32 overflow-x-clip">

        <main className="px-6 max-w-lg mx-auto">

          {/* Segment Toggle */}
          <div className="flex items-center gap-3 mb-4">
            <div className="flex flex-1 p-1 bg-[var(--surface-container)] rounded-full">
              {(['income', 'expense'] as const).map(t => (
                <button
                  key={t}
                  onClick={() => changeTab(t)}
                  className={`flex-1 py-3 px-6 rounded-full font-headline font-bold transition-all duration-300 ${
                    tab === t
                      ? 'bg-[var(--surface-container-lowest)] text-[var(--primary)] shadow-sm'
                      : 'text-[var(--on-surface-variant)] font-medium'
                  }`}
                >
                  {t === 'income' ? 'Income' : 'Expense'}
                </button>
              ))}
            </div>
          </div>

          {/* ── INCOME FORM ── */}
          {tab === 'income' && (
            <form onSubmit={handleIncomeSubmit} noValidate className="space-y-3">

              {/* Rates Nudge — shown when RATES_NUDGE flag on and no snapshots */}
              {ratesNudgeEnabled && !ratesLoading && snapshots.length === 0 && (
                <div
                  className="flex items-start gap-3 squircle p-4"
                  style={{ backgroundColor: 'var(--tertiary-fixed)' }}
                >
                  <TriangleAlert className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color: 'var(--tertiary-container)' }} strokeWidth={1.5} />
                  <div className="flex-1 min-w-0">
                    <p className="font-label text-[11px] uppercase tracking-wider font-semibold mb-0.5" style={{ color: 'var(--tertiary-container)' }}>No rates set</p>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--tertiary-container)', opacity: 0.85 }}>Mileage costs won&apos;t be calculated until you add your rates.</p>
                  </div>
                  <Link href="/rates" className="font-label text-[11px] uppercase tracking-wider font-bold flex-shrink-0 mt-0.5" style={{ color: 'var(--tertiary-container)' }}>Set rates →</Link>
                </div>
              )}

              {/* Repeat last entry — pre-fill from last income entry */}
              {logAgainEnabled && lastEntry && (
                <button
                  type="button"
                  onClick={fillFromLastEntry}
                  className="w-full flex items-center gap-3 squircle p-4 text-left transition-opacity active:opacity-70"
                  style={{ backgroundColor: 'var(--surface-container-low)' }}
                >
                  <div
                    className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
                    style={{ backgroundColor: 'rgba(134,244,241,0.3)', color: 'var(--on-secondary-container)' }}
                  >
                    <History className="w-4 h-4" strokeWidth={1.5} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)] ">Repeat last entry</p>
                    <p className="font-headline font-bold text-sm text-[var(--primary)] truncate">
                      {lastEntry.hustle?.name ?? 'Last hustle'}{lastEntry.mileage ? ` · ${lastEntry.mileage} mi` : ''}
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[var(--secondary)] flex-shrink-0" />
                </button>
              )}

              {/* Hustle selector */}
              <div className="bg-[var(--surface-container-low)] squircle p-5">
                <label className={labelCls}>Select Hustle</label>
                {hustlesLoading ? (
                  <div className="h-6 w-36 bg-[var(--surface-container-high)] rounded-full animate-pulse" />
                ) : activeHustles.length === 0 ? (
                  <Link href="/hustles" className="text-sm text-[var(--secondary)] font-semibold">
                    Create a hustle first →
                  </Link>
                ) : (
                  <div className="relative flex items-center">
                    <select
                      aria-label="Hustle"
                      aria-invalid={!!errors.hustle}
                      value={incomeHustleId}
                      onChange={e => { setChosenHustleId(e.target.value); setErrors(v => ({ ...v, hustle: undefined })) }}
                      className={`${bareInput} pr-5 cursor-pointer appearance-none`}
                    >
                      <option value="">Choose hustle…</option>
                      {activeHustles.map(h => (
                        <option key={h.id} value={h.id}>{h.name}</option>
                      ))}
                    </select>
                    <span className="absolute right-0 text-[var(--on-surface-variant)]"><ChevronDown /></span>
                  </div>
                )}
                <FieldError message={errors.hustle} />
              </div>

              {/* Hero amount */}
              <div
                className="relative rounded-[32px] p-5 flex flex-col items-center justify-center transition-all duration-300"
                style={{ backgroundColor: 'var(--surface-dim)' }}
              >
                <label className={`${labelCls} mb-2 text-center`}>Amount</label>
                <div className="flex items-center gap-2 border-b-2 border-transparent focus-within:border-[var(--primary)] transition-all duration-300">
                  <span className="text-3xl font-headline font-bold text-[var(--primary)] opacity-50">$</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    aria-label="Amount"
                    aria-invalid={!!errors.amount}
                    value={incomeAmount}
                    onChange={e => { setIncomeAmount(e.target.value); setErrors(v => ({ ...v, amount: undefined })) }}
                    className="bg-transparent text-5xl font-headline font-black text-[var(--primary)] text-center w-full border-none focus:ring-0 focus:outline-none p-0 placeholder:text-[var(--primary)]/50"
                  />
                </div>
                <CalculatorButton onClick={() => setShowCalculator(true)} className="absolute top-3 right-3" />
                <FieldError message={errors.amount} />
              </div>

              {/* Item Cost — reselling only */}
              {isReselling && (
                <div className="bg-[var(--surface-container-low)] squircle p-5">
                  <label className={labelCls}>Item Cost (What you paid)</label>
                  <div className="flex items-center gap-2">
                    <span className="text-lg font-headline font-bold text-[var(--on-surface-variant)] ">$</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      min="0"
                      placeholder="0.00"
                      value={incomeCogs}
                      onChange={e => setIncomeCogs(e.target.value)}
                      className={bareInput}
                    />
                  </div>
                  {parseFloat(incomeCogs) > 0 && parseFloat(incomeAmount) > 0 && (
                    <div className="mt-3 flex items-center gap-2">
                      <span className="font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)] ">Gross margin</span>
                      <span
                        className="px-2.5 py-0.5 rounded-full font-label text-[11px] font-bold"
                        style={{
                          backgroundColor: calcNetMargin(parseFloat(incomeAmount), parseFloat(incomeCogs)) >= 0
                            ? 'rgba(0,106,104,0.1)' : 'rgba(180,60,40,0.1)',
                          color: calcNetMargin(parseFloat(incomeAmount), parseFloat(incomeCogs)) >= 0
                            ? 'var(--secondary)' : 'var(--expense)',
                        }}
                      >
                        ${calcNetMargin(parseFloat(incomeAmount), parseFloat(incomeCogs)).toFixed(2)}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Date */}
              <div className="bg-[var(--surface-container-low)] squircle p-5">
                <label className={labelCls}>Date</label>
                <DateShortcuts value={incomeDate} onChange={setIncomeDate} />
                <input
                  type="date"
                  aria-label="Date"
                  aria-invalid={!!errors.date}
                  value={incomeDate}
                  onChange={e => setIncomeDate(e.target.value)}
                  className={bareInput}
                />
                <FieldError message={errors.date} />
              </div>

              {/* Mileage */}
              <div className="bg-[var(--surface-container-low)] squircle p-5">
                <label className={labelCls}>Mileage (Optional)</label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  min="0"
                  placeholder="Enter miles driven"
                  value={incomeMileage}
                  onChange={e => setIncomeMileage(e.target.value)}
                  className={bareInput}
                />

                {mileagePresetsEnabled && (
                  <div className="flex gap-2 mt-3 flex-wrap">
                    {[5, 10, 15, 25].map(preset => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setIncomeMileage(v => String((parseFloat(v) || 0) + preset))}
                        className="px-4 min-h-11 rounded-full font-label text-[11px] uppercase tracking-wider transition-colors"
                        style={{ backgroundColor: 'var(--surface-container-high)', color: 'var(--on-surface-variant)' }}
                      >
                        +{preset}
                      </button>
                    ))}
                  </div>
                )}

                {ratePreview && (
                  <div
                    className="mt-4 p-4 squircle"
                    style={{ backgroundColor: 'rgba(228,226,221,0.5)', border: '1px solid rgba(196,198,207,0.15)' }}
                  >
                    <div className="flex justify-between items-center mb-3">
                      <span className="font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)]">
                        Estimated trip cost
                      </span>
                      <span
                        className="px-2 py-0.5 rounded-full font-label text-[11px] font-bold"
                        style={{ backgroundColor: 'rgba(0,106,104,0.1)', color: 'var(--secondary)' }}
                      >
                        ESTIMATED
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div>
                        <p className="font-label text-[11px] text-[var(--on-surface-variant)] ">FUEL</p>
                        <p className="text-xs font-bold text-[var(--primary)]">{formatCurrency(ratePreview.fuelCost)}</p>
                      </div>
                      <div>
                        <p className="font-label text-[11px] text-[var(--on-surface-variant)] ">DEPRECIATION</p>
                        <p className="text-xs font-bold text-[var(--primary)]">
                          {ratePreview.snapshot.depreciation_per_mile > 0 ? formatCurrency(ratePreview.deprCost) : '—'}
                        </p>
                      </div>
                      <div style={{ borderLeft: '1px solid rgba(196,198,207,0.2)' }}>
                        <p className="font-label text-[11px] text-[var(--on-surface-variant)] ">TOTAL</p>
                        <p className="text-xs font-black" style={{ color: 'var(--secondary)' }}>
                          {formatCurrency(calcMileagePreviewTotal(ratePreview.fuelCost, ratePreview.deprCost, ratePreview.snapshot.depreciation_per_mile))}
                        </p>
                      </div>
                    </div>
                    <p className="font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)] mt-2 text-center">
                      IRS &amp; analytics only — log a fuel expense for actual spend
                    </p>
                  </div>
                )}
              </div>

              <button
                type="button"
                aria-expanded={showMore}
                onClick={() => setShowMore(v => !v)}
                className="w-full min-h-12 px-5 flex items-center justify-between rounded-full bg-[var(--surface-container-low)] text-sm font-headline font-semibold text-[var(--primary)]"
              >
                More: notes, receipt, tax
                <span className={`transition-transform ${showMore ? 'rotate-180' : ''}`}><ChevronDown /></span>
              </button>
              {showMore && (
                <div className="space-y-3 animate-in fade-in slide-in-from-top-1 duration-200">
              {/* Notes */}
              <div className="bg-[var(--surface-container-low)] squircle p-5">
                <label className={labelCls}>Notes</label>
                <textarea
                  value={incomeDesc}
                  onChange={e => setIncomeDesc(e.target.value)}
                  placeholder="What was this for?"
                  rows={3}
                  className="bg-transparent w-full border-none p-0 text-[var(--on-surface)] font-body focus:ring-0 focus:outline-none resize-none"
                />
              </div>

              {/* Receipt image */}
              <ImageAttachment value={incomeReceiptUrl} onChange={setIncomeReceiptUrl} />

              {/* Taxable Income toggle */}
              <div className="flex justify-between items-center bg-[var(--surface-container-low)] squircle p-5">
                <div>
                  <label className={`${labelCls} mb-0.5`}>Taxable Income</label>
                  <p className="text-xs text-[var(--on-surface-variant)] font-medium">Set aside tax on this income</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={incomeTaxable}
                  onClick={() => setIncomeTaxable(v => !v)}
                  className="w-12 h-6 rounded-full relative before:absolute before:-inset-2.5 transition-colors duration-300 flex-shrink-0"
                  style={{ backgroundColor: incomeTaxable ? 'var(--primary)' : 'var(--surface-container-high)' }}
                >
                  <span
                    className="absolute top-1 w-4 h-4 bg-white rounded-full shadow-sm transition-transform duration-300"
                    style={{ left: incomeTaxable ? '1.5rem' : '0.25rem' }}
                  />
                </button>
              </div>
                </div>
              )}

              {/* CTA */}
              <button
                type="submit"
                disabled={submitting || activeHustles.length === 0}
                className="sticky bottom-28 z-10 w-full py-4 rounded-full text-white font-headline font-bold text-lg shadow-[0_12px_32px_rgba(2,36,72,0.3)] active:scale-[0.98] transition-transform duration-200 flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed"
                style={{ background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-container) 100%)' }}
              >
                {submitting ? <><Loader2 className="w-5 h-5 animate-spin" /> Saving…</> : 'Save income'}
              </button>
            </form>
          )}

          {/* ── EXPENSE FORM ── */}
          {tab === 'expense' && (
            <form onSubmit={handleExpenseSubmit} noValidate className="space-y-3">

              {/* Hustle selector (optional) */}
              <div className="bg-[var(--surface-container-low)] squircle p-5">
                <label className={labelCls}>Hustle (Optional)</label>
                <div className="relative flex items-center">
                  <select
                    value={expenseHustleId}
                    onChange={e => setExpenseHustleId(e.target.value)}
                    className={`${bareInput} pr-5 cursor-pointer appearance-none`}
                  >
                    <option value="">General — all hustles</option>
                    {activeHustles.map(h => (
                      <option key={h.id} value={h.id}>{h.name}</option>
                    ))}
                  </select>
                  <span className="absolute right-0 text-[var(--on-surface-variant)]"><ChevronDown /></span>
                </div>
              </div>

              {/* Hero amount */}
              <div
                className="relative rounded-[32px] p-5 flex flex-col items-center justify-center transition-all duration-300"
                style={{ backgroundColor: 'var(--surface-dim)' }}
              >
                <label className={`${labelCls} mb-2 text-center`}>Amount</label>
                <div className="flex items-center gap-2 border-b-2 border-transparent focus-within:border-[var(--primary)] transition-all duration-300">
                  <span className="text-3xl font-headline font-bold text-[var(--primary)] opacity-50">$</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    aria-label="Amount"
                    aria-invalid={!!errors.amount}
                    value={expenseAmount}
                    onChange={e => { setExpenseAmount(e.target.value); setErrors(v => ({ ...v, amount: undefined })) }}
                    className="bg-transparent text-5xl font-headline font-black text-[var(--primary)] text-center w-full border-none focus:ring-0 focus:outline-none p-0 placeholder:text-[var(--primary)]/50"
                  />
                </div>
                <CalculatorButton onClick={() => setShowCalculator(true)} className="absolute top-3 right-3" />
                <FieldError message={errors.amount} />
              </div>

              {/* Category */}
              <div className="bg-[var(--surface-container-low)] squircle p-5">
                <label className={labelCls}>Category</label>
                <div className="relative flex items-center">
                  <select
                    value={expenseCategory}
                    onChange={e => setExpenseCategory(e.target.value as ExpenseEntry['category'])}
                    required
                    className={`${bareInput} pr-5 cursor-pointer appearance-none`}
                  >
                    {EXPENSE_CATEGORIES.map(cat => (
                      <option key={cat.value} value={cat.value}>{cat.label}</option>
                    ))}
                  </select>
                  <span className="absolute right-0 text-[var(--on-surface-variant)]"><ChevronDown /></span>
                </div>
                {expenseCategory === 'fuel' && !hasMileageOnDate && (
                  <p className="mt-3 font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)] leading-relaxed">
                    Log actual fill-up here. Mileage on income entries is for IRS records only.
                  </p>
                )}
                {expenseCategory === 'fuel' && hasMileageOnDate && (
                  <div
                    className="flex items-start gap-2 mt-3 p-3 squircle"
                    style={{ backgroundColor: 'var(--tertiary-fixed)' }}
                  >
                    <TriangleAlert className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" style={{ color: 'var(--tertiary-container)' }} strokeWidth={1.5} />
                    <p className="font-label text-[11px] uppercase tracking-wider leading-relaxed" style={{ color: 'var(--tertiary-container)' }}>
                      You already tracked mileage on this date. Logging a fuel expense too may duplicate your fuel cost — mileage is for IRS records, not profit.
                    </p>
                  </div>
                )}
                {expensePresetsEnabled && (
                  <div className="flex gap-2 mt-3 flex-wrap">
                    {(EXPENSE_PRESETS[expenseCategory] ?? []).map(amt => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setExpenseAmount(String(amt))}
                        className="px-4 min-h-11 rounded-full font-label text-[11px] uppercase tracking-wider transition-colors"
                        style={{ backgroundColor: 'var(--surface-container-high)', color: 'var(--on-surface-variant)' }}
                      >
                        ${amt}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Date */}
              <div className="bg-[var(--surface-container-low)] squircle p-5">
                <label className={labelCls}>Date</label>
                <DateShortcuts value={expenseDate} onChange={setExpenseDate} />
                <input
                  type="date"
                  aria-label="Date"
                  aria-invalid={!!errors.date}
                  value={expenseDate}
                  onChange={e => setExpenseDate(e.target.value)}
                  className={bareInput}
                />
                <FieldError message={errors.date} />
              </div>

              <button
                type="button"
                aria-expanded={showMore}
                onClick={() => setShowMore(v => !v)}
                className="w-full min-h-12 px-5 flex items-center justify-between rounded-full bg-[var(--surface-container-low)] text-sm font-headline font-semibold text-[var(--primary)]"
              >
                More: repeat, notes, receipt
                <span className={`transition-transform ${showMore ? 'rotate-180' : ''}`}><ChevronDown /></span>
              </button>
              {showMore && (
                <div className="space-y-3 animate-in fade-in slide-in-from-top-1 duration-200">
              {/* Recurring toggle */}
              <div className="flex justify-between items-center bg-[var(--surface-container-low)] squircle p-5">
                <div>
                  <label className={`${labelCls} mb-0.5`}>Recurring</label>
                  <p className="text-xs text-[var(--on-surface-variant)] font-medium">Repeats monthly</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={expenseRecurring}
                  onClick={() => setExpenseRecurring(v => !v)}
                  className="w-12 h-6 rounded-full relative before:absolute before:-inset-2.5 transition-colors duration-300 flex-shrink-0"
                  style={{ backgroundColor: expenseRecurring ? 'var(--primary)' : 'var(--surface-container-high)' }}
                >
                  <span
                    className="absolute top-1 w-4 h-4 bg-white rounded-full shadow-sm transition-transform duration-300"
                    style={{ left: expenseRecurring ? '1.5rem' : '0.25rem' }}
                  />
                </button>
              </div>

              {/* Notes */}
              <div className="bg-[var(--surface-container-low)] squircle p-5">
                <label className={labelCls}>Notes</label>
                <textarea
                  value={expenseDesc}
                  onChange={e => setExpenseDesc(e.target.value)}
                  placeholder="What was this for?"
                  rows={3}
                  className="bg-transparent w-full border-none p-0 text-[var(--on-surface)] font-body focus:ring-0 focus:outline-none resize-none"
                />
              </div>

              {/* Receipt image */}
              <ImageAttachment value={expenseReceiptUrl} onChange={setExpenseReceiptUrl} />
                </div>
              )}

              {/* CTA */}
              <button
                type="submit"
                disabled={submitting}
                className="sticky bottom-28 z-10 w-full py-4 rounded-full text-white font-headline font-bold text-lg shadow-[0_12px_32px_rgba(2,36,72,0.3)] active:scale-[0.98] transition-transform duration-200 flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed"
                style={{ background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-container) 100%)' }}
              >
                {submitting ? <><Loader2 className="w-5 h-5 animate-spin" /> Saving…</> : 'Save expense'}
              </button>
            </form>
          )}
        </main>
      </div>

      {/* ══════════════════ DESKTOP ══════════════════ */}
      <div className="hidden lg:block">
        <main className="pt-8 pb-12 px-8 min-h-screen">
          <div className="max-w-3xl mx-auto flex flex-col gap-8">
            <div className="flex p-1 bg-[var(--surface-container)] rounded-full w-fit">
              {(['income', 'expense'] as const).map(t => (
                <button
                  key={t}
                  onClick={() => changeTab(t)}
                  className={`px-5 py-2 rounded-full font-label text-[11px] uppercase tracking-wider transition-all duration-300 ${
                    tab === t
                      ? 'bg-[var(--surface-container-lowest)] text-[var(--primary)] font-semibold shadow-sm'
                      : 'text-[var(--on-surface-variant)]'
                  }`}
                >
                  {t === 'income' ? 'Income' : 'Expense'}
                </button>
              ))}
            </div>

            {/* Rates Nudge — desktop */}
            {ratesNudgeEnabled && !ratesLoading && snapshots.length === 0 && (
              <div
                className="flex items-start gap-4 squircle p-5"
                style={{ backgroundColor: 'var(--tertiary-fixed)' }}
              >
                <TriangleAlert className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color: 'var(--tertiary-container)' }} strokeWidth={1.5} />
                <div className="flex-1">
                  <p className="font-label text-[11px] uppercase tracking-wider font-semibold mb-0.5" style={{ color: 'var(--tertiary-container)' }}>No rates set</p>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--tertiary-container)', opacity: 0.85 }}>Mileage costs won&apos;t be calculated until you add your rates.</p>
                </div>
                <Link href="/rates" className="font-label text-[11px] uppercase tracking-wider font-bold flex-shrink-0" style={{ color: 'var(--tertiary-container)' }}>Set rates →</Link>
              </div>
            )}

            {/* Repeat last entry — desktop */}
            {logAgainEnabled && lastEntry && tab === 'income' && (
              <button
                type="button"
                onClick={fillFromLastEntry}
                className="flex items-center gap-4 squircle p-4 text-left transition-opacity hover:opacity-80 w-full"
                style={{ backgroundColor: 'var(--surface-container-low)' }}
              >
                <div
                  className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: 'rgba(134,244,241,0.3)', color: 'var(--on-secondary-container)' }}
                >
                  <History className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <div className="flex-1 min-w-0 text-left">
                  <p className="font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)] ">Repeat last entry</p>
                  <p className="font-headline font-bold text-sm text-[var(--primary)] truncate">
                    {lastEntry.hustle?.name ?? 'Last hustle'}{lastEntry.mileage ? ` · ${lastEntry.mileage} mi` : ''}
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-[var(--secondary)] flex-shrink-0" />
              </button>
            )}

            {/* Hero amount */}
            <section
              className="relative squircle p-12 flex flex-col items-center justify-center gap-4"
              style={{ backgroundColor: 'rgba(220,218,212,0.4)' }}
            >
              <span className="font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)]">
                {tab === 'income' ? 'Amount Earned' : 'Amount Spent'}
              </span>
              <div className="flex items-baseline gap-2 w-full max-w-sm justify-center">
                <span className="text-3xl font-headline text-[var(--primary)]/40">$</span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  placeholder="0.00"
                  value={tab === 'income' ? incomeAmount : expenseAmount}
                  aria-label="Amount"
                  aria-invalid={!!errors.amount}
                  onChange={e => {
                    if (tab === 'income') setIncomeAmount(e.target.value); else setExpenseAmount(e.target.value)
                    setErrors(v => ({ ...v, amount: undefined }))
                  }}
                  className="bg-transparent border-none text-center font-headline text-7xl text-[var(--primary)] focus:ring-0 focus:outline-none w-full placeholder:text-[var(--primary)]/50"
                />
              </div>
              <CalculatorButton onClick={() => setShowCalculator(true)} className="absolute top-5 right-5" />
              <FieldError message={errors.amount} />
            </section>

            {/* Form bento */}
            <div className="grid grid-cols-2 gap-6">

              {/* Left col */}
              <div className="space-y-6">

                {/* Hustle */}
                <div className="bg-[var(--surface-container-low)] p-6 squircle space-y-4">
                  <label className="font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)] block">
                    {tab === 'income' ? 'Select Hustle' : 'Hustle (Optional)'}
                  </label>
                  {hustlesLoading ? (
                    <div className="h-14 squircle bg-[var(--surface-container-high)] animate-pulse" />
                  ) : tab === 'income' && activeHustles.length === 0 ? (
                    <Link href="/hustles" className="text-sm text-[var(--secondary)] font-semibold">Create a hustle first →</Link>
                  ) : (
                    <div className="relative">
                      <select
                        value={tab === 'income' ? incomeHustleId : expenseHustleId}
                        aria-label="Hustle"
                        aria-invalid={!!errors.hustle}
                        onChange={e => {
                          if (tab === 'income') setChosenHustleId(e.target.value); else setExpenseHustleId(e.target.value)
                          setErrors(v => ({ ...v, hustle: undefined }))
                        }}
                        className="w-full bg-[var(--surface-container-highest)] border-none squircle h-14 px-4 pr-10 font-headline text-[var(--on-surface)] focus:ring-2 focus:ring-[var(--primary)]/10 focus:outline-none appearance-none cursor-pointer"
                      >
                        {tab === 'income' && <option value="">Choose hustle…</option>}
                        {tab === 'expense' && <option value="">General — all hustles</option>}
                        {activeHustles.map(h => (
                          <option key={h.id} value={h.id}>{h.name}</option>
                        ))}
                      </select>
                      <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--on-surface-variant)] pointer-events-none">
                        <ChevronDown />
                      </span>
                    </div>
                  )}
                  <FieldError message={errors.hustle} />
                </div>

                {/* Date + Category (expense) */}
                <div className="bg-[var(--surface-container-low)] p-6 squircle space-y-4">
                  {tab === 'expense' && (
                    <div className="space-y-2">
                      <label className="font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)] block">Category</label>
                      <div className="relative">
                        <select
                          value={expenseCategory}
                          onChange={e => setExpenseCategory(e.target.value as ExpenseEntry['category'])}
                          required
                          className="w-full bg-[var(--surface-container-highest)] border-none squircle h-14 px-4 pr-10 font-headline text-[var(--on-surface)] focus:ring-2 focus:ring-[var(--primary)]/10 focus:outline-none appearance-none cursor-pointer"
                        >
                          {EXPENSE_CATEGORIES.map(cat => (
                            <option key={cat.value} value={cat.value}>{cat.label}</option>
                          ))}
                        </select>
                        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--on-surface-variant)] pointer-events-none">
                          <ChevronDown />
                        </span>
                      </div>
                      {expenseCategory === 'fuel' && !hasMileageOnDate && (
                        <p className="font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)] ">
                          Log actual fill-up here. Mileage on income entries is for IRS records only.
                        </p>
                      )}
                      {expenseCategory === 'fuel' && hasMileageOnDate && (
                        <div
                          className="flex items-start gap-2 p-3 squircle"
                          style={{ backgroundColor: 'var(--tertiary-fixed)' }}
                        >
                          <TriangleAlert className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" style={{ color: 'var(--tertiary-container)' }} strokeWidth={1.5} />
                          <p className="font-label text-[11px] uppercase tracking-wider leading-relaxed" style={{ color: 'var(--tertiary-container)' }}>
                            You already tracked mileage on this date. Logging a fuel expense too may duplicate your fuel cost — mileage is for IRS records, not profit.
                          </p>
                        </div>
                      )}
                      {expensePresetsEnabled && (
                        <div className="flex gap-2 flex-wrap">
                          {(EXPENSE_PRESETS[expenseCategory] ?? []).map(amt => (
                            <button
                              key={amt}
                              type="button"
                              onClick={() => setExpenseAmount(String(amt))}
                              className="px-4 min-h-11 rounded-full font-label text-[11px] uppercase tracking-wider transition-colors"
                              style={{ backgroundColor: 'var(--surface-container-high)', color: 'var(--on-surface-variant)' }}
                            >
                              ${amt}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  <div className="space-y-2">
                    <label className="font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)] block">Date</label>
                    <DateShortcuts
                      value={tab === 'income' ? incomeDate : expenseDate}
                      onChange={tab === 'income' ? setIncomeDate : setExpenseDate}
                    />
                    <input
                      type="date"
                      value={tab === 'income' ? incomeDate : expenseDate}
                      onChange={e => tab === 'income' ? setIncomeDate(e.target.value) : setExpenseDate(e.target.value)}
                      aria-label="Date"
                      aria-invalid={!!errors.date}
                      className="w-full bg-[var(--surface-container-highest)] border-none squircle h-14 px-4 font-headline text-sm text-[var(--on-surface)] focus:ring-2 focus:ring-[var(--primary)]/10 focus:outline-none"
                    />
                    <FieldError message={errors.date} />
                  </div>

                  {/* Item Cost — reselling only */}
                  {tab === 'income' && isReselling && (
                    <div className="space-y-2">
                      <label className="font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)] block">Item Cost (What you paid)</label>
                      <div className="relative flex items-center bg-[var(--surface-container-highest)] squircle h-14 px-4 gap-2">
                        <span className="font-headline text-[var(--on-surface)] opacity-40">$</span>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="0.01"
                          min="0"
                          placeholder="0.00"
                          value={incomeCogs}
                          onChange={e => setIncomeCogs(e.target.value)}
                          className="flex-1 bg-transparent border-none p-0 font-headline text-[var(--on-surface)] focus:ring-0 focus:outline-none"
                        />
                        {parseFloat(incomeCogs) > 0 && parseFloat(incomeAmount) > 0 && (
                          <span
                            className="px-2.5 py-0.5 rounded-full font-label text-[11px] font-bold whitespace-nowrap"
                            style={{
                              backgroundColor: calcNetMargin(parseFloat(incomeAmount), parseFloat(incomeCogs)) >= 0
                                ? 'rgba(0,106,104,0.1)' : 'rgba(180,60,40,0.1)',
                              color: calcNetMargin(parseFloat(incomeAmount), parseFloat(incomeCogs)) >= 0
                                ? 'var(--secondary)' : 'var(--expense)',
                            }}
                          >
                            ${calcNetMargin(parseFloat(incomeAmount), parseFloat(incomeCogs)).toFixed(2)} margin
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Right col — Notes + Toggle */}
              <div>
                <div className="bg-[var(--surface-container-low)] p-6 squircle h-full flex flex-col gap-4">
                  <label className="font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)] block">
                    Notes
                  </label>
                  <textarea
                    value={tab === 'income' ? incomeDesc : expenseDesc}
                    onChange={e => tab === 'income' ? setIncomeDesc(e.target.value) : setExpenseDesc(e.target.value)}
                    placeholder="What was this for?"
                    className="flex-grow bg-[var(--surface-container-highest)] border-none squircle p-4 font-body text-sm text-[var(--on-surface)] focus:ring-2 focus:ring-[var(--primary)]/10 focus:outline-none resize-none min-h-[140px]"
                  />
                  <div
                    className="flex items-center justify-between pt-4 mt-auto"
                    style={{ borderTop: '1px solid rgba(196,198,207,0.3)' }}
                  >
                    <div className="flex flex-col">
                      <span className="font-headline font-semibold text-sm text-[var(--on-surface)]">
                        {tab === 'income' ? 'Taxable Income' : 'Recurring Expense'}
                      </span>
                      <span className="font-label text-[11px] uppercase tracking-tight text-[var(--on-surface-variant)]">
                        {tab === 'income' ? 'Set aside tax on this income' : 'Repeats monthly'}
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={tab === 'expense' ? expenseRecurring : incomeTaxable}
                      onClick={() => { if (tab === 'income') setIncomeTaxable(v => !v); else setExpenseRecurring(v => !v) }}
                      className="w-11 h-6 rounded-full relative before:absolute before:-inset-2.5 transition-colors duration-300 flex-shrink-0"
                      style={{
                        backgroundColor: (tab === 'income' ? incomeTaxable : expenseRecurring)
                          ? 'var(--secondary)' : 'var(--surface-container-highest)',
                      }}
                    >
                      <span
                        className="absolute top-[2px] w-5 h-5 bg-white rounded-full shadow-sm transition-all duration-300"
                        style={{ left: (tab === 'income' ? incomeTaxable : expenseRecurring) ? '1.25rem' : '0.125rem' }}
                      />
                    </button>
                  </div>
                </div>
              </div>

              {/* Receipt attachment — full width */}
              <div className="col-span-2">
                <ImageAttachment
                  value={tab === 'income' ? incomeReceiptUrl : expenseReceiptUrl}
                  onChange={tab === 'income' ? setIncomeReceiptUrl : setExpenseReceiptUrl}
                />
              </div>

              {/* Mileage row — income only, full width */}
              {tab === 'income' && (
                <div className="col-span-2 grid grid-cols-3 gap-6">
                  <div className="col-span-2 bg-[var(--surface-container-low)] p-6 squircle flex flex-col gap-4">
                    <label className="font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)] block">
                      Business Mileage
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      min="0"
                      placeholder="Distance in miles"
                      value={incomeMileage}
                      onChange={e => setIncomeMileage(e.target.value)}
                      className="w-full bg-[var(--surface-container-highest)] border-none squircle h-14 px-6 font-headline text-xl text-[var(--on-surface)] focus:ring-2 focus:ring-[var(--primary)]/10 focus:outline-none"
                    />
                    {mileagePresetsEnabled && (
                      <div className="flex gap-2 flex-wrap">
                        {[5, 10, 15, 25].map(preset => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setIncomeMileage(v => String((parseFloat(v) || 0) + preset))}
                            className="px-4 min-h-11 rounded-full font-label text-[11px] uppercase tracking-wider transition-colors"
                            style={{ backgroundColor: 'var(--surface-container-highest)', color: 'var(--on-surface-variant)' }}
                          >
                            +{preset}
                          </button>
                        ))}
                      </div>
                    )}
                    {ratePreview && (
                      <div className="grid grid-cols-3 gap-3 text-center p-4 squircle" style={{ backgroundColor: 'rgba(228,226,221,0.5)' }}>
                        <div>
                          <p className="font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)] ">Fuel</p>
                          <p className="text-sm font-bold text-[var(--primary)]">{formatCurrency(ratePreview.fuelCost)}</p>
                          <p className="font-label text-[11px] text-[var(--on-surface-variant)] mt-0.5">
                            {formatGasPrice(ratePreview.snapshot.gas_price)} · {formatMpg(ratePreview.snapshot.mpg)}
                          </p>
                        </div>
                        <div>
                          <p className="font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)] ">Depreciation</p>
                          <p className="text-sm font-bold text-[var(--primary)]">
                            {ratePreview.snapshot.depreciation_per_mile > 0 ? formatCurrency(ratePreview.deprCost) : '—'}
                          </p>
                        </div>
                        <div>
                          <p className="font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)] ">Total Est.</p>
                          <p className="text-sm font-black" style={{ color: 'var(--secondary)' }}>
                            {formatCurrency(calcMileagePreviewTotal(ratePreview.fuelCost, ratePreview.deprCost, ratePreview.snapshot.depreciation_per_mile))}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* IRS rate card */}
                  <div
                    className="squircle p-6 flex flex-col justify-between overflow-hidden relative shadow-[0_24px_48px_-12px_rgba(0,106,104,0.15)]"
                    style={{ backgroundColor: 'var(--secondary-container)' }}
                  >
                    <div className="relative z-10">
                      <span className="font-label text-[11px] uppercase tracking-wider text-[var(--on-secondary-fixed-variant)] opacity-80">
                        IRS mileage rate
                      </span>
                      <h3 className="text-3xl font-headline font-black text-[var(--on-secondary-fixed)] mt-1">
                        {formatCentsPerMile(getIrsRateForDate(incomeDate || todayStr()))}
                      </h3>
                      <p className="font-body text-[0.7rem] text-[var(--on-secondary-container)] mt-2 leading-relaxed">
                        Per business mile, for the date of this entry. Used in your Tax Summary.
                      </p>
                    </div>
                    <div className="absolute -bottom-4 -right-4 opacity-10 text-[var(--on-secondary-container)]">
                      <svg width="80" height="80" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M9 3L5 6.99h3V14h2V6.99h3L9 3zm7 14.01V10h-2v7.01h-3L15 21l4-3.99h-3z" />
                      </svg>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Desktop CTA */}
            <div className="flex justify-center pt-4">
              <button
                onClick={tab === 'income' ? doSubmitIncome : doSubmitExpense}
                disabled={submitting || (tab === 'income' && activeHustles.length === 0)}
                className="group relative px-12 py-5 rounded-full text-white flex items-center gap-4 overflow-hidden shadow-[0_32px_64px_-16px_rgba(2,36,72,0.5)] transition-all hover:scale-[1.02] active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                style={{ background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-container) 100%)' }}
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin relative z-10" />
                    <span className="font-label text-sm font-semibold uppercase tracking-[0.15rem] relative z-10">Saving…</span>
                  </>
                ) : (
                  <>
                    <span className="font-label text-sm font-semibold uppercase tracking-[0.15rem] relative z-10">{tab === 'income' ? 'Save income' : 'Save expense'}</span>
                    <ArrowRight className="w-5 h-5 relative z-10 transition-transform group-hover:translate-x-1" />
                  </>
                )}
                <div className="absolute inset-0 bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity" />
              </button>
            </div>

          </div>
        </main>
      </div>

      {showCalculator && (
        <CalculatorModal
          onClose={() => setShowCalculator(false)}
          onUse={amount => {
            if (tab === 'income') setIncomeAmount(amount); else setExpenseAmount(amount)
            setErrors(v => ({ ...v, amount: undefined }))
          }}
        />
      )}
    </div>
  )
}
