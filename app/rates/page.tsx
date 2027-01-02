'use client'

import { Suspense, useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Lock, Unlock, ChevronDown, ChevronUp, AlertTriangle, RefreshCw, Sigma } from 'lucide-react'
import { toast } from 'sonner'
import { useRates } from '@/lib/hooks/use-rates'
import type { RateSnapshotWithCount } from '@/lib/hooks/use-rates'
import FieldError from '@/components/shared/field-error'
import { focusFirstInvalid } from '@/lib/utils/focus-invalid'
import { getIrsRateForDate } from '@/lib/utils/calculations'
import { createClient } from '@/lib/supabase/client'
import {
  formatDate,
  formatDollarRate,
  formatTaxRate,
} from '@/lib/utils/formatters'

// ── helpers ────────────────────────────────────────────────────────────────

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

interface RateFormState {
  gas_price: string
  mpg: string
  irs_rate: string
  tax_rate: string
  depreciation_per_mile: string
  effective_date: string
  label: string
  notes: string
  is_locked: boolean
}

function emptyForm(): RateFormState {
  return {
    gas_price: '',
    mpg: '',
    irs_rate: '',
    tax_rate: '',
    depreciation_per_mile: '',
    effective_date: today(),
    label: '',
    notes: '',
    is_locked: false,
  }
}

function snapshotToForm(snap: RateSnapshotWithCount): RateFormState {
  return {
    gas_price: snap.gas_price.toString(),
    mpg: snap.mpg.toString(),
    irs_rate: snap.irs_rate.toString(),
    tax_rate: snap.tax_rate.toString(),
    depreciation_per_mile: snap.depreciation_per_mile.toString(),
    effective_date: snap.effective_date,
    label: snap.label ?? '',
    notes: snap.notes ?? '',
    is_locked: snap.is_locked,
  }
}

// ── sub-components ─────────────────────────────────────────────────────────

interface RateValueProps {
  label: string
  value: string
  amber?: boolean
}

function RateValue({ label, value, amber }: RateValueProps) {
  return (
    <div className="flex flex-col gap-0.5">
      <span
        className="font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)]"
      >
        {label}
      </span>
      <span
        className="font-label text-xl font-bold tabular-nums leading-tight"
        style={{ color: amber ? 'var(--warning)' : 'var(--on-surface)' }}
      >
        {value}
      </span>
    </div>
  )
}

interface ActiveCardProps {
  snap: RateSnapshotWithCount
  onUpdateRates: () => void
  showForm: boolean
  onToggleLock: () => void
  pendingUnlock: boolean
  onConfirmUnlock: () => void
  onCancelUnlock: () => void
}

function ActiveCard({
  snap,
  onUpdateRates,
  showForm,
  onToggleLock,
  pendingUnlock,
  onConfirmUnlock,
  onCancelUnlock,
}: ActiveCardProps) {
  const isDeprecationUnset = snap.depreciation_per_mile === 0

  return (
    <div className="mx-4 lg:mx-6 squircle p-6 bg-[var(--surface-container-low)]">
      {/* header row */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <p className="text-xs font-medium text-[var(--on-surface-variant)]">Current rates</p>
          {snap.label && (
            <p className="text-sm font-semibold text-[var(--on-surface)] mt-0.5">{snap.label}</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {snap.is_locked && (
            <span
              className="text-xs font-medium px-2.5 py-1 rounded-full flex items-center gap-1"
              style={{ backgroundColor: 'rgba(245,158,11,0.1)', color: 'var(--warning)' }}
            >
              <Lock className="w-2.5 h-2.5" strokeWidth={2} />
              Locked
            </span>
          )}
          <p className="text-xs text-[var(--on-surface-variant)] ">
            Since {formatDate(snap.effective_date, 'short')}
          </p>
        </div>
      </div>

      {/* rate values grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-4 mb-5">
        <RateValue label="Gas per gallon" value={formatDollarRate(snap.gas_price)} />
        <RateValue label="Miles per gallon" value={snap.mpg.toFixed(1)} />
        <RateValue label="IRS rate per mile" value={formatDollarRate(snap.irs_rate)} />
        <RateValue label="Tax set-aside" value={formatTaxRate(snap.tax_rate)} />
        <RateValue
          label="Depreciation per mile"
          value={isDeprecationUnset ? 'Not set' : formatDollarRate(snap.depreciation_per_mile)}
          amber={isDeprecationUnset}
        />
      </div>
      {isDeprecationUnset && (
        <p className="flex items-start gap-2 text-sm mb-5" style={{ color: 'var(--warning)' }}>
          <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" strokeWidth={2} />
          <span>Your profit leaves out wear on your vehicle. <Link href="/settings#depreciation" className="font-semibold underline">Work out your rate</Link></span>
        </p>
      )}

      {/* action buttons */}
      <div className="flex gap-2">
        <button
          onClick={onUpdateRates}
          disabled={snap.is_locked}
          className="flex-1 py-3 rounded-full text-sm font-medium transition-opacity active:scale-[0.98]"
          style={{
            backgroundColor: snap.is_locked ? 'var(--surface-container-high)' : 'var(--primary)',
            color: snap.is_locked ? 'var(--on-surface-variant)' : 'var(--on-primary)',
          }}
        >
          {showForm ? 'Close form' : 'Update rates'}
        </button>

        <button
          onClick={onToggleLock}
          className="flex items-center gap-1.5 px-4 py-3 rounded-full text-sm font-medium bg-[var(--surface-container-highest)] text-[var(--on-surface-variant)] hover:opacity-80 transition-all active:scale-[0.98]"
        >
          {snap.is_locked ? (
            <><Unlock className="w-3 h-3" strokeWidth={2} /> Unlock</>
          ) : (
            <><Lock className="w-3 h-3" strokeWidth={2} /> Lock</>
          )}
        </button>
      </div>

      {/* inline unlock confirmation */}
      {pendingUnlock && (
        <div className="mt-3 p-4 rounded-3xl bg-amber-50 dark:bg-amber-900/10">
          <p className="text-xs text-[var(--on-surface)] mb-2">
            Unlocking allows editing. Existing entries won&apos;t be affected.
          </p>
          <div className="flex gap-2">
            <button
              onClick={onConfirmUnlock}
              className="flex-1 min-h-11 rounded-full text-xs font-medium text-white"
              style={{ backgroundColor: 'var(--warning)' }}
            >
              Confirm
            </button>
            <button
              onClick={onCancelUnlock}
              className="flex-1 min-h-11 rounded-full text-xs font-medium bg-[var(--surface-container-highest)] text-[var(--on-surface-variant)]"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

type RateErrors = Partial<Record<keyof RateFormState, string>>

const RATE_FIELDS: { key: Exclude<keyof RateFormState, 'is_locked'>; label: string; type: 'number' | 'date' | 'text'; step?: string; placeholder?: string }[] = [
  { key: 'gas_price', label: 'Gas price per gallon ($)', type: 'number', step: '0.001', placeholder: '3.500' },
  { key: 'mpg', label: 'Miles per gallon', type: 'number', step: '0.1', placeholder: '25.0' },
  { key: 'irs_rate', label: 'IRS rate per mile ($)', type: 'number', step: '0.001', placeholder: getIrsRateForDate(today()).toFixed(3) },
  { key: 'tax_rate', label: 'Tax set-aside (%)', type: 'number', step: '1', placeholder: '25' },
  { key: 'depreciation_per_mile', label: 'Depreciation per mile ($)', type: 'number', step: '0.001', placeholder: '0.000' },
  { key: 'effective_date', label: 'Starts on', type: 'date' },
  { key: 'label', label: 'Name (optional)', type: 'text', placeholder: 'e.g. Spring rates' },
  { key: 'notes', label: 'Notes (optional)', type: 'text', placeholder: 'Anything to remember' },
]

interface RateFormProps {
  form: RateFormState
  errors: RateErrors
  editingId: string | null
  saving: boolean
  onFieldChange: (field: keyof RateFormState, value: string | boolean) => void
  onSubmit: () => void
}

function RateForm({ form, errors, editingId, saving, onFieldChange, onSubmit }: RateFormProps) {
  return (
    <div className="mx-4 lg:mx-6 squircle p-6 bg-[var(--surface-container-low)] animate-in fade-in slide-in-from-top-1 duration-200">
      <p className="font-headline text-lg font-bold text-[var(--primary)] mb-4">
        {editingId ? 'Edit rates' : 'New rates'}
      </p>

      <div className="flex flex-col gap-5">
        {RATE_FIELDS.map(({ key, label, type, step, placeholder }) => (
          <div key={key}>
            <label htmlFor={`rate-${key}`} className="font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)] block mb-2">
              {label}
            </label>
            <input
              id={`rate-${key}`}
              type={type}
              inputMode={type === 'number' ? 'decimal' : undefined}
              step={step}
              placeholder={placeholder}
              value={form[key]}
              aria-invalid={!!errors[key]}
              onChange={e => onFieldChange(key, e.target.value)}
              className="w-full bg-[var(--surface-container-highest)] border-none rounded-full px-5 py-3.5 text-base text-[var(--on-surface)] placeholder:text-[var(--on-surface-variant)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/20"
            />
            <FieldError message={errors[key]} />
            {key === 'depreciation_per_mile' && (
              <p className="text-sm text-[var(--on-surface-variant)] mt-2">
                Not sure? Use the <Link href="/settings#depreciation" className="text-[var(--secondary)] font-semibold underline">Depreciation Calculator</Link>.
              </p>
            )}
          </div>
        ))}

        {/* lock toggle */}
        <div className="flex items-center justify-between px-1">
          <div>
            <p className="text-sm font-medium text-[var(--on-surface)]">Lock these rates</p>
            <p className="text-xs text-[var(--on-surface-variant)] mt-0.5">Prevents edits after saving</p>
          </div>
          <button
            type="button"
            onClick={() => onFieldChange('is_locked', !form.is_locked)}
            className="relative w-11 h-6 rounded-full before:absolute before:-inset-2.5 transition-colors"
            style={{ backgroundColor: form.is_locked ? 'var(--primary)' : 'var(--surface-container-highest)' }}
          >
            <span
              className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform shadow-sm"
              style={{ transform: form.is_locked ? 'translateX(20px)' : 'translateX(0)' }}
            />
          </button>
        </div>

        {/* submit */}
        <button
          onClick={onSubmit}
          disabled={saving}
          className="w-full py-3 rounded-full text-sm font-headline font-bold text-[var(--on-primary)] bg-[var(--primary)] hover:opacity-90 transition-opacity active:scale-[0.98] disabled:opacity-60 mt-1"
        >
          {saving ? 'Saving…' : 'Save rates'}
        </button>

        <p className="text-xs text-center text-[var(--on-surface-variant)] px-2">
          If you already have rates for this date, they will be updated unless they&apos;re locked.
        </p>
      </div>
    </div>
  )
}

interface SnapshotRowProps {
  snap: RateSnapshotWithCount
  expanded: boolean
  onToggle: () => void
  onEdit: () => void
  onDelete: () => void
  deleting: boolean
}

function SnapshotRow({ snap, expanded, onToggle, onEdit, onDelete, deleting }: SnapshotRowProps) {
  const canEdit = !snap.is_locked && snap.linked_entry_count === 0
  const canDelete = snap.linked_entry_count === 0

  return (
    <div className="squircle overflow-hidden bg-[var(--surface-container-low)]">
      {/* collapsed header — always visible */}
      <button
        onClick={onToggle}
        className="w-full flex items-center gap-3 px-5 py-4 text-left transition-colors active:bg-[var(--surface-container-low)]"
      >
        <div className="flex-1 min-w-0">
          <p className="text-xs text-[var(--on-surface-variant)]">
            {formatDate(snap.effective_date, 'medium')}
          </p>
          {snap.label && (
            <p className="text-sm font-medium text-[var(--on-surface)] truncate mt-0.5">
              {snap.label}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {snap.linked_entry_count > 0 && (
            <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--surface-container-high)] text-[var(--on-surface-variant)]">
              {snap.linked_entry_count} {snap.linked_entry_count === 1 ? 'entry' : 'entries'}
            </span>
          )}
          {snap.is_locked && (
            <Lock className="w-3.5 h-3.5" style={{ color: 'var(--warning)' }} strokeWidth={2} />
          )}
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-[var(--on-surface-variant)] opacity-50" strokeWidth={1.5} />
          ) : (
            <ChevronDown className="w-4 h-4 text-[var(--on-surface-variant)] opacity-50" strokeWidth={1.5} />
          )}
        </div>
      </button>

      {/* expanded content */}
      {expanded && (
        <div className="px-5 pb-5 animate-in fade-in slide-in-from-top-1 duration-200">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-4 pt-1 mb-4">
            <RateValue label="Gas per gallon" value={formatDollarRate(snap.gas_price)} />
            <RateValue label="Miles per gallon" value={snap.mpg.toFixed(1)} />
            <RateValue label="IRS rate per mile" value={formatDollarRate(snap.irs_rate)} />
            <RateValue label="Tax set-aside" value={formatTaxRate(snap.tax_rate)} />
            <RateValue
              label="Depreciation per mile"
              value={snap.depreciation_per_mile === 0 ? 'Not set' : formatDollarRate(snap.depreciation_per_mile)}
              amber={snap.depreciation_per_mile === 0}
            />
          </div>

          {snap.notes && (
            <p className="text-xs text-[var(--on-surface-variant)] mb-4 px-0.5">
              {snap.notes}
            </p>
          )}

          <div className="flex gap-2">
            {canEdit && (
              <button
                onClick={onEdit}
                className="flex-1 min-h-11 rounded-full text-xs font-medium bg-[var(--surface-container-highest)] text-[var(--on-surface-variant)] transition-all active:scale-[0.98]"
              >
                Edit
              </button>
            )}
            <button
              onClick={canDelete ? onDelete : undefined}
              disabled={!canDelete || deleting}
              className="flex-1 min-h-11 rounded-full text-xs font-medium transition-all active:scale-[0.98] disabled:opacity-40"
              style={
                canDelete
                  ? { backgroundColor: 'rgba(239,68,68,0.08)', color: 'var(--expense)' }
                  : { backgroundColor: 'var(--surface-container-highest)', color: 'var(--on-surface-variant)' }
              }
              title={!canDelete ? `${snap.linked_entry_count} entries use these rates` : undefined}
            >
              {deleting ? 'Deleting…' : canDelete ? 'Delete rates' : 'In use'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// ── loading skeleton ────────────────────────────────────────────────────────

function RatesSkeleton() {
  return (
    <div className="px-4 lg:px-6 animate-pulse">
      <div className="squircle p-6 mb-4 bg-[var(--surface-container-low)]">
        <div className="h-3.5 w-28 rounded bg-[var(--surface-container-high)] mb-4" />
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-5">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="space-y-1.5">
              <div className="h-2.5 w-12 rounded bg-[var(--surface-container-high)]" />
              <div className="h-6 w-16 rounded bg-[var(--surface-container-high)]" />
            </div>
          ))}
        </div>
        <div className="h-10 rounded-full bg-[var(--surface-container-high)]" />
      </div>
    </div>
  )
}

// ── page ────────────────────────────────────────────────────────────────────

function RatesPageInner() {
  const { snapshots, activeSnapshot, loading, createSnapshot, updateSnapshot, deleteSnapshot, toggleLock } = useRates()
  const searchParams = useSearchParams()

  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<RateFormState>(emptyForm())
  const [editingId, setEditingId] = useState<string | null>(null)
  const [errors, setErrors] = useState<RateErrors>({})
  const [saving, setSaving] = useState(false)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [pendingUnlock, setPendingUnlock] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [mileageEntryCount, setMileageEntryCount] = useState(0)
  const [applying, setApplying] = useState(false)

  const formRef = useRef<HTMLDivElement>(null)

  // Count all income entries with mileage
  useEffect(() => {
    if (loading) return
    const supabase = createClient()
    supabase
      .from('income')
      .select('id', { count: 'exact', head: true })
      .gt('mileage', 0)
      .then(({ count }: { count: number | null }) => setMileageEntryCount(count ?? 0))
  }, [loading])

  async function handleHistoricalApply(snapshotId: string, method: 'actual' | 'irs') {
    const snap = snapshots.find(s => s.id === snapshotId)
    if (!snap) return
    setApplying(true)
    const supabase = createClient()

    const { data, error } = await supabase
      .from('income')
      .select('id, mileage')
      .gt('mileage', 0)

    if (error || !data) {
      toast.error("Couldn't load your entries. Try again.")
      setApplying(false)
      return
    }

    const updates = data.map((row: { id: string; mileage: number | null }) => {
      const miles = Number(row.mileage)
      const fuelCost = method === 'irs'
        ? miles * snap.irs_rate
        : (miles / snap.mpg) * snap.gas_price
      const deprCost = miles * snap.depreciation_per_mile
      return supabase
        .from('income')
        .update({ fuel_cost_at_log: fuelCost, depreciation_cost_at_log: deprCost, rate_snapshot_id: snap.id })
        .eq('id', row.id)
    })

    const results = await Promise.all(updates)
    const failed = results.filter(r => r.error).length
    setApplying(false)

    if (failed > 0) {
      toast.error(`${failed} entries failed to update`)
    } else {
      toast.success(`Updated ${data.length} ${data.length === 1 ? 'entry' : 'entries'}`)
    }
  }

  // Handle ?depr= query param from Settings depreciation calculator
  useEffect(() => {
    const depr = searchParams.get('depr')
    if (!depr || loading) return
    // Start from the current rates so only depreciation changes
    setForm({
      ...(activeSnapshot ? snapshotToForm(activeSnapshot) : emptyForm()),
      effective_date: today(), label: '', notes: '', is_locked: false,
      depreciation_per_mile: depr,
    })
    setShowForm(true)
  }, [searchParams, loading]) // eslint-disable-line react-hooks/exhaustive-deps

  function handleFieldChange(field: keyof RateFormState, value: string | boolean) {
    setForm(prev => ({ ...prev, [field]: value }))
    setErrors(prev => ({ ...prev, [field]: undefined }))
  }

  function handleUpdateRatesClick() {
    if (!showForm) {
      // pre-fill from active snapshot if no edit in progress
      if (!editingId && activeSnapshot) {
        setForm(snapshotToForm(activeSnapshot))
        // set date to today for a new snapshot
        setForm(prev => ({ ...prev, effective_date: today(), label: '', notes: '', is_locked: false }))
      }
    }
    setShowForm(prev => !prev)
    // scroll to form
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }

  function handleEditSnapshot(snap: RateSnapshotWithCount) {
    setEditingId(snap.id)
    setForm(snapshotToForm(snap))
    setShowForm(true)
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }

  async function handleSubmit() {
    const gasPrice = parseFloat(form.gas_price)
    const mpg = parseFloat(form.mpg)
    const irsRate = parseFloat(form.irs_rate)
    const taxRate = parseFloat(form.tax_rate)
    const deprPerMile = parseFloat(form.depreciation_per_mile || '0')

    const found: RateErrors = {
      gas_price: gasPrice > 0 ? undefined : 'Enter a gas price above $0',
      mpg: mpg > 0 ? undefined : 'Enter your miles per gallon',
      irs_rate: irsRate > 0 ? undefined : 'Enter the IRS rate, such as 0.725',
      tax_rate: taxRate >= 0 && taxRate <= 100 ? undefined : 'Enter a number from 0 to 100',
      depreciation_per_mile: deprPerMile < 0 ? 'Enter 0 or more' : undefined,
      effective_date: form.effective_date ? undefined : 'Choose a date',
    }
    setErrors(found)
    if (Object.values(found).some(Boolean)) { focusFirstInvalid(); return }

    setSaving(true)

    const payload = {
      gas_price: gasPrice,
      mpg,
      irs_rate: irsRate,
      tax_rate: taxRate,
      depreciation_per_mile: isNaN(deprPerMile) ? 0 : deprPerMile,
      effective_date: form.effective_date,
      label: form.label || null,
      notes: form.notes || null,
      is_locked: form.is_locked,
    }

    let success = false
    if (editingId) {
      success = await updateSnapshot(editingId, payload)
    } else {
      success = await createSnapshot(payload)
    }

    setSaving(false)
    if (success) {
      toast.success('Rates saved')
      setShowForm(false)
      setEditingId(null)
      setForm(emptyForm())
    }
  }

  function handleToggleLockClick() {
    if (!activeSnapshot) return
    if (activeSnapshot.is_locked) {
      // show inline confirmation before unlocking
      setPendingUnlock(true)
    } else {
      toggleLock(activeSnapshot.id, true)
      toast.success('Rates locked')
    }
  }

  async function handleConfirmUnlock() {
    if (!activeSnapshot) return
    await toggleLock(activeSnapshot.id, false)
    toast.success('Rates unlocked')
    setPendingUnlock(false)
  }

  async function handleDeleteSnapshot(snap: RateSnapshotWithCount) {
    setDeletingId(snap.id)
    await deleteSnapshot(snap.id)
    setDeletingId(null)
  }

  return (
    <div className="min-h-screen bg-[var(--surface)] pb-24 max-w-3xl mx-auto">

      {/* ── header ── */}
      <div className="px-4 lg:px-6 pt-6 pb-4">
        <h1 className="font-headline font-black text-3xl lg:text-5xl tracking-tight text-[var(--primary)]">Rates</h1>
        <p className="text-sm text-[var(--on-surface-variant)] mt-1">
          What you use for trip costs and tax estimates
        </p>
      </div>

      {/* ── loading ── */}
      {loading && <RatesSkeleton />}

      {/* ── no snapshots empty state ── */}
      {!loading && snapshots.length === 0 && (
        <div className="mx-4 lg:mx-6 squircle p-8 text-center bg-[var(--surface-container-low)]">
          <p className="text-sm font-semibold text-[var(--on-surface)] mb-1">No rates yet</p>
          <p className="text-xs text-[var(--on-surface-variant)] mb-5">
            Add your gas price, MPG and tax rate to see real costs
          </p>
          <button
            onClick={() => setShowForm(true)}
            className="px-5 py-3 rounded-full text-sm font-headline font-bold text-[var(--on-primary)] bg-[var(--primary)] hover:opacity-90 transition-opacity"
          >
            Add rates
          </button>
        </div>
      )}

      {/* ── active card ── */}
      {!loading && activeSnapshot && (
        <ActiveCard
          snap={activeSnapshot}
          onUpdateRates={handleUpdateRatesClick}
          showForm={showForm}
          onToggleLock={handleToggleLockClick}
          pendingUnlock={pendingUnlock}
          onConfirmUnlock={handleConfirmUnlock}
          onCancelUnlock={() => setPendingUnlock(false)}
        />
      )}

      {/* ── create/edit form ── */}
      {showForm && (
        <div ref={formRef} className="mt-4">
          <RateForm
            form={form}
            errors={errors}
            editingId={editingId}
            saving={saving}
            onFieldChange={handleFieldChange}
            onSubmit={handleSubmit}
          />
        </div>
      )}

      {/* ── rate history ── */}
      {!loading && snapshots.length > 0 && (
        <div className="mt-8 px-4 lg:px-6">
          <h2 className="font-headline text-xl font-bold text-[var(--primary)] mb-4">Rate history</h2>
          <div className="flex flex-col gap-2">
            {snapshots.map(snap => (
              <SnapshotRow
                key={snap.id}
                snap={snap}
                expanded={expandedId === snap.id}
                onToggle={() => setExpandedId(expandedId === snap.id ? null : snap.id)}
                onEdit={() => handleEditSnapshot(snap)}
                onDelete={() => handleDeleteSnapshot(snap)}
                deleting={deletingId === snap.id}
              />
            ))}
          </div>
        </div>
      )}

      {/* Formulas reference link */}
      <div className="mx-4 lg:mx-6 mt-6">
        <Link
          href="/formulas"
          className="flex items-center justify-between px-5 py-4 rounded-2xl transition-colors"
          style={{ backgroundColor: 'var(--surface-container-low)' }}
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ backgroundColor: 'rgba(44,166,164,0.12)' }}>
              <Sigma className="w-4 h-4" style={{ color: 'var(--secondary)' }} strokeWidth={1.5} />
            </div>
            <div>
              <p className="font-headline font-semibold text-sm text-[var(--primary)]">Profit Formulas</p>
              <p className="font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)] ">How your numbers are calculated</p>
            </div>
          </div>
          <ChevronDown className="w-4 h-4 text-[var(--on-surface-variant)] opacity-40 -rotate-90" strokeWidth={1.5} />
        </Link>
      </div>
    </div>
  )
}

export default function RatesPage() {
  return (
    <Suspense>
      <RatesPageInner />
    </Suspense>
  )
}
