'use client'

import { useState, useEffect, useMemo } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { toast } from 'sonner'
import { Loader2, ArrowLeft, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useHustles } from '@/lib/hooks/use-hustles'
import { useEntry } from '@/lib/hooks/use-entry'
import { useRideForm } from '@/lib/hooks/use-ride-form'
import { useUserSettings } from '@/lib/context/user-settings-context'
import { getEntry } from '@/lib/services/income'
import { useExpenses } from '@/lib/hooks/use-expenses'
import { ImageAttachment } from '@/components/image-attachment'
import { calcNetMargin } from '@/lib/utils/calculations'
import { EXPENSE_CATEGORIES } from '@/lib/utils/constants'
import FieldError from '@/components/shared/field-error'
import RideFields from '@/components/log/ride-fields'
import CarReceiptNote from '@/components/log/car-receipt-note'
import { focusFirstInvalid } from '@/lib/utils/focus-invalid'
import type { Entry } from '@/lib/services/income'
import type { RideErrors } from '@/lib/hooks/use-ride-form'
import type { ExpenseEntry } from '@/lib/types'

type EntryType = 'income' | 'expense'

function ChevronDown() {
  return (
    <svg width="14" height="9" viewBox="0 0 14 9" fill="none" className="pointer-events-none flex-shrink-0">
      <path d="M1 1l6 6 6-6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function LoadingSkeleton() {
  return (
    <div className="min-h-screen bg-[var(--surface)]">
      <div className="max-w-lg mx-auto px-4 pt-6 pb-32 space-y-4">
        <div className="flex items-center justify-between mb-2">
          <div className="w-9 h-9 rounded-full bg-[var(--surface-container-low)] animate-pulse" />
          <div className="w-32 h-4 rounded-full bg-[var(--surface-container-highest)] animate-pulse" />
          <div className="w-9" />
        </div>
        <div className="h-36 squircle bg-[var(--surface-container-highest)] animate-pulse" />
        {[1, 2, 3].map(i => (
          <div key={i} className="h-16 squircle bg-[var(--surface-container-low)] animate-pulse" />
        ))}
      </div>
    </div>
  )
}

export default function EditEntryPage() {
  const router = useRouter()
  const params = useParams()
  const id = params.id as string

  const { hustles, loading: hustlesLoading } = useHustles()
  const { updateEntry, deleteEntry } = useEntry()
  const { updateExpense, deleteExpense } = useExpenses()
  const { rideCostsFrom } = useUserSettings()

  const [entryType, setEntryType] = useState<EntryType | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [errors, setErrors] = useState<{ hustle?: string; amount?: string; date?: string } & RideErrors>({})
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)

  // Income fields. An unpaid ride uses the same form, with no amount.
  const [entry, setEntry] = useState<Entry | null>(null)
  const [incomeHustleId, setIncomeHustleId] = useState('')
  const [incomeAmount, setIncomeAmount] = useState('')
  const [incomeCogs, setIncomeCogs] = useState('')
  const [incomeDesc, setIncomeDesc] = useState('')
  const [incomeDate, setIncomeDate] = useState('')
  const ride = useRideForm(incomeDate, entry?.trip ?? null)
  const [incomeTaxable, setIncomeTaxable] = useState(true)
  const [incomeReceiptUrl, setIncomeReceiptUrl] = useState<string | null>(null)

  // Expense fields
  const [expenseHustleId, setExpenseHustleId] = useState('')
  const [expenseAmount, setExpenseAmount] = useState('')
  const [expenseCategory, setExpenseCategory] = useState<ExpenseEntry['category']>('fuel')
  const [expenseDesc, setExpenseDesc] = useState('')
  const [expenseRecurring, setExpenseRecurring] = useState(false)
  const [expenseDate, setExpenseDate] = useState('')
  const [expenseReceiptUrl, setExpenseReceiptUrl] = useState<string | null>(null)

  useEffect(() => {
    async function load() {
      const supabase = createClient()
      setLoading(true)

      const found = await getEntry(id)
      if (found) {
        const { income, trip } = found
        setEntry(found)
        setEntryType('income')
        setIncomeHustleId(income?.hustle_id ?? trip?.hustle_id ?? '')
        setIncomeAmount(income ? String(income.amount) : '')
        setIncomeCogs(income?.cogs != null ? String(income.cogs) : '')
        setIncomeDesc((income ? income.description : trip?.purpose) ?? '')
        setIncomeDate(income?.date ?? trip?.date ?? '')
        setIncomeTaxable(income?.is_taxable ?? true)
        setIncomeReceiptUrl(income?.receipt_image_url ?? null)
        ride.fill(trip)
        setLoading(false)
        return
      }

      const { data: expenseData } = await supabase
        .from('expenses')
        .select('*')
        .eq('id', id)
        .maybeSingle()

      if (expenseData) {
        const entry = expenseData as ExpenseEntry
        setEntryType('expense')
        setExpenseHustleId(entry.hustle_id ?? '')
        setExpenseAmount(String(entry.amount))
        setExpenseCategory(entry.category)
        setExpenseDesc(entry.description ?? '')
        setExpenseRecurring(entry.is_recurring)
        setExpenseDate(entry.date)
        setExpenseReceiptUrl(entry.receipt_image_url ?? null)
        setLoading(false)
        return
      }

      toast.error("We couldn't find that entry. It may have been deleted.")
      router.push('/history')
    }
    load()
  }, [id, router]) // eslint-disable-line react-hooks/exhaustive-deps -- load once per entry, not on every keystroke

  const activeHustles = hustles.filter(h => h.is_active)
  const selectedHustle = useMemo(
    () => hustles.find(h => h.id === incomeHustleId) ?? null,
    [incomeHustleId, hustles]
  )
  const isReselling = selectedHustle?.category === 'reselling_and_flipping'

  function validate(found: typeof errors) {
    setErrors(found)
    const ok = !Object.values(found).some(Boolean)
    if (!ok) focusFirstInvalid()
    return ok
  }

  async function handleIncomeSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!entry) return
    const amount = parseFloat(incomeAmount)
    const paid = !!entry.income || incomeAmount.trim() !== ''
    if (!validate({
      hustle: incomeHustleId ? undefined : 'Choose a hustle',
      amount: paid
        ? (amount > 0 ? undefined : 'Enter an amount above $0')
        : !ride.hasRide ? 'Enter an amount, or miles for an unpaid drive'
        : incomeReceiptUrl ? 'A receipt needs an amount. Enter one or remove the receipt.'
        : undefined,
      date: incomeDate ? undefined : 'Choose a date',
      ...ride.findErrors(),
    })) return
    setSubmitting(true)
    const ok = await updateEntry(entry, {
      hustle_id: incomeHustleId,
      date: incomeDate,
      description: incomeDesc.trim() || null,
      payment: paid ? {
        amount,
        cogs: isReselling ? (parseFloat(incomeCogs) || null) : null,
        is_taxable: incomeTaxable,
        receipt_image_url: incomeReceiptUrl,
      } : null,
      ride: ride.ride,
    })
    setSubmitting(false)
    if (ok) { toast.success('Entry updated'); router.push('/history') }
  }

  async function handleExpenseSubmit(e: React.FormEvent) {
    e.preventDefault()
    const amount = parseFloat(expenseAmount)
    if (!validate({
      amount: amount > 0 ? undefined : 'Enter an amount above $0',
      date: expenseDate ? undefined : 'Choose a date',
    })) return
    setSubmitting(true)
    const ok = await updateExpense(id, {
      hustle_id: expenseHustleId || null,
      amount,
      category: expenseCategory,
      description: expenseDesc.trim() || null,
      is_recurring: expenseRecurring,
      date: expenseDate,
      receipt_image_url: expenseReceiptUrl,
    })
    setSubmitting(false)
    if (ok) { toast.success('Entry updated'); router.push('/history') }
  }

  async function handleDelete() {
    setDeleting(true)
    let ok = false
    if (entryType === 'income' && entry) ok = await deleteEntry(entry)
    else if (entryType === 'expense') ok = await deleteExpense(id)
    setDeleting(false)
    if (ok) { toast.success('Entry deleted'); router.push('/history') }
  }

  if (loading || hustlesLoading) return <LoadingSkeleton />

  const labelCls = 'font-label text-[11px] font-semibold uppercase tracking-wider text-[var(--on-surface-variant)] mb-2 block'
  const bareInput = 'bg-transparent w-full border-none p-0 focus:ring-0 focus:outline-none text-[var(--primary)] font-headline font-bold'

  return (
    <div className="min-h-screen bg-[var(--surface)]">
      <div className="max-w-lg mx-auto px-4 pt-6 pb-32">

        {/* AppBar */}
        <div className="flex items-center justify-between mb-6">
          <button
            onClick={() => router.back()}
            className="w-11 h-11 flex items-center justify-center rounded-full bg-[var(--surface-container-low)] text-[var(--on-surface-variant)] active:scale-95 transition-transform"
            aria-label="Go back"
          >
            <ArrowLeft size={18} />
          </button>
          <p className="font-label text-[11px] font-semibold uppercase tracking-[0.15rem] text-[var(--primary)]">
            Edit {entryType === 'expense' ? 'Expense' : entry?.trip ? 'Ride' : 'Income'}
          </p>
          <button
            type="button"
            onClick={() => setShowDeleteConfirm(true)}
            className="w-11 h-11 flex items-center justify-center rounded-full bg-[var(--surface-container-low)] text-[var(--expense)] active:scale-95 transition-transform"
            aria-label="Delete entry"
          >
            <Trash2 size={16} />
          </button>
        </div>

        {/* ── INCOME FORM ── */}
        {entryType === 'income' && (
          <form onSubmit={handleIncomeSubmit} noValidate className="space-y-4">

            {/* Hustle */}
            <div className="bg-[var(--surface-container-low)] squircle p-5">
              <label className={labelCls}>Hustle</label>
              <div className="relative flex items-center">
                <select
                  value={incomeHustleId}
                  onChange={e => { setIncomeHustleId(e.target.value); setErrors(v => ({ ...v, hustle: undefined })) }}
                  aria-label="Hustle"
                  aria-invalid={!!errors.hustle}
                  className={`${bareInput} pr-5 cursor-pointer appearance-none`}
                >
                  <option value="">Select a hustle…</option>
                  {activeHustles.map(h => (
                    <option key={h.id} value={h.id}>{h.name}</option>
                  ))}
                </select>
                <span className="absolute right-0 text-[var(--on-surface-variant)]"><ChevronDown /></span>
              </div>
              <FieldError message={errors.hustle} />
            </div>

            {/* Hero amount */}
            <div
              className="rounded-[32px] p-8 flex flex-col items-center justify-center transition-all duration-300"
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
                  value={incomeAmount}
                  onChange={e => { setIncomeAmount(e.target.value); setErrors(v => ({ ...v, amount: undefined })) }}
                  aria-label="Amount"
                  aria-invalid={!!errors.amount}
                  className="bg-transparent text-5xl font-headline font-black text-[var(--primary)] text-center w-full border-none focus:ring-0 focus:outline-none p-0 placeholder:text-[var(--primary)]/50"
                />
              </div>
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
              <input
                type="date"
                value={incomeDate}
                onChange={e => setIncomeDate(e.target.value)}
                aria-label="Date"
                aria-invalid={!!errors.date}
                className={bareInput}
              />
              <FieldError message={errors.date} />
            </div>

            {/* Ride */}
            <div>
              <RideFields
                form={ride}
                errors={errors}
                onEdit={() => setErrors(v => ({ ...v, miles: undefined, odometer: undefined, tolls: undefined, amount: undefined }))}
              />
              {entry?.trip && (
                <p className="text-xs leading-relaxed text-[var(--on-surface-variant)] mt-2 px-5">
                  The saved cost stays the same unless you change the miles or the date.
                </p>
              )}
            </div>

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

            {/* Receipt */}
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

            {/* Save CTA */}
            <button
              type="submit"
              disabled={submitting || activeHustles.length === 0}
              className="w-full py-5 squircle text-white font-headline font-bold text-lg shadow-[0_32px_64px_rgba(2,36,72,0.15)] active:scale-[0.98] transition-transform duration-200 flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-container) 100%)' }}
            >
              {submitting ? <><Loader2 className="w-5 h-5 animate-spin" /> Saving…</> : 'Save changes'}
            </button>
          </form>
        )}

        {/* ── EXPENSE FORM ── */}
        {entryType === 'expense' && (
          <form onSubmit={handleExpenseSubmit} noValidate className="space-y-4">

            {/* Hustle */}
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
              className="rounded-[32px] p-8 flex flex-col items-center justify-center transition-all duration-300"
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
                  value={expenseAmount}
                  onChange={e => { setExpenseAmount(e.target.value); setErrors(v => ({ ...v, amount: undefined })) }}
                  aria-label="Amount"
                  aria-invalid={!!errors.amount}
                  className="bg-transparent text-5xl font-headline font-black text-[var(--primary)] text-center w-full border-none focus:ring-0 focus:outline-none p-0 placeholder:text-[var(--primary)]/50"
                />
              </div>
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
              <CarReceiptNote category={expenseCategory} date={expenseDate} rideCostsFrom={rideCostsFrom} />
            </div>

            {/* Date */}
            <div className="bg-[var(--surface-container-low)] squircle p-5">
              <label className={labelCls}>Date</label>
              <input
                type="date"
                value={expenseDate}
                onChange={e => setExpenseDate(e.target.value)}
                aria-label="Date"
                aria-invalid={!!errors.date}
                className={bareInput}
              />
              <FieldError message={errors.date} />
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

            {/* Receipt */}
            <ImageAttachment value={expenseReceiptUrl} onChange={setExpenseReceiptUrl} />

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

            {/* Save CTA */}
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-5 squircle text-white font-headline font-bold text-lg shadow-[0_32px_64px_rgba(2,36,72,0.15)] active:scale-[0.98] transition-transform duration-200 flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-container) 100%)' }}
            >
              {submitting ? <><Loader2 className="w-5 h-5 animate-spin" /> Saving…</> : 'Save changes'}
            </button>
          </form>
        )}

        {/* Delete Confirmation */}
        {showDeleteConfirm && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center"
            style={{ backgroundColor: 'rgba(2,36,72,0.4)', backdropFilter: 'blur(4px)' }}
          >
            <div
              className="w-full max-w-lg squircle p-6 mb-6 mx-4 space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-200"
              style={{ backgroundColor: 'var(--surface-container-lowest)' }}
            >
              <div className="flex items-start gap-3">
                <div
                  className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: 'rgba(186,26,26,0.1)' }}
                >
                  <Trash2 size={16} className="text-[var(--expense)]" />
                </div>
                <div>
                  <p className="font-headline font-bold text-sm text-[var(--on-surface)] mb-1">Delete this entry?</p>
                  <p className="font-body text-xs text-[var(--on-surface-variant)] leading-relaxed">
                    {entryType === 'income' && entry?.income && entry.trip ? 'The payment and its ride are both deleted. ' : ''}This can&apos;t be undone.
                  </p>
                </div>
              </div>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(false)}
                  className="flex-1 py-4 squircle font-label text-[11px] font-semibold uppercase tracking-wider text-[var(--on-surface-variant)]"
                  style={{ backgroundColor: 'var(--surface-container-high)' }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="flex-1 py-4 squircle font-label text-[11px] font-semibold uppercase tracking-wider text-white flex items-center justify-center gap-2 disabled:opacity-50"
                  style={{ backgroundColor: 'var(--expense)' }}
                >
                  {deleting ? <><Loader2 size={13} className="animate-spin" /> Deleting…</> : <><Trash2 size={13} /> Delete entry</>}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
