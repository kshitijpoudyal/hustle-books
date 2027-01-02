'use client'

import { useId } from 'react'
import Link from 'next/link'
import { TriangleAlert } from 'lucide-react'
import FieldError from '@/components/shared/field-error'
import { formatCurrency, formatMileage } from '@/lib/utils/formatters'
import type { RideCostPreview, RideErrors, RideForm } from '@/lib/hooks/use-ride-form'

const labelCls = 'font-label text-[11px] font-semibold uppercase tracking-wider text-[var(--on-surface-variant)] mb-2 block'
const inputCls = 'w-full min-w-0 h-14 px-5 rounded-full border-none bg-[var(--surface-container-highest)] font-headline font-bold text-[var(--primary)] placeholder:font-normal placeholder:text-[var(--on-surface-variant)] focus:ring-2 focus:ring-[var(--primary)]/20 focus:outline-none'
const pillCls = 'px-4 min-h-11 rounded-full font-label text-[11px] uppercase tracking-wider bg-[var(--surface-container-high)] text-[var(--on-surface-variant)]'

interface RideFieldsProps {
  form: RideForm
  errors: RideErrors
  onEdit: () => void
  /** Quick "+5" style buttons */
  presets?: number[]
  optional?: boolean
}

/** Miles, tolls and what the ride cost. Used by the Log page and the edit page. */
export default function RideFields({ form, errors, onEdit, presets = [], optional = true }: RideFieldsProps) {
  const edit = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => { set(e.target.value); onEdit() }
  const tollsId = useId() // the Log page has a phone and a desktop form at once
  const number = { type: 'number', inputMode: 'decimal', min: '0' } as const

  return (
    <div className="bg-[var(--surface-container-low)] squircle p-5 lg:p-6">
      <div className="flex items-center justify-between gap-3 mb-1">
        <span className="font-label text-[11px] font-semibold uppercase tracking-wider text-[var(--on-surface-variant)]">{form.useOdometer ? 'Odometer' : 'Miles driven'}{optional && ' (Optional)'}</span>
        <button
          type="button"
          onClick={() => { form.toggleOdometer(); onEdit() }}
          className="min-h-11 font-label text-[11px] uppercase tracking-wider font-bold text-[var(--secondary)]"
        >
          {form.useOdometer ? 'Enter miles' : 'Use odometer'}
        </button>
      </div>

      {form.useOdometer ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <input {...number} step="0.1" placeholder="Start" aria-label="Odometer at start" aria-invalid={!!errors.odometer}
              value={form.odometerStart} onChange={edit(form.setOdometerStart)} className={inputCls} />
            <input {...number} step="0.1" placeholder="End" aria-label="Odometer at end" aria-invalid={!!errors.odometer}
              value={form.odometerEnd} onChange={edit(form.setOdometerEnd)} className={inputCls} />
          </div>
          {form.hasRide && (
            <p className="font-label text-sm font-semibold text-[var(--secondary)] mt-3">{formatMileage(form.rideMiles)}</p>
          )}
          <FieldError message={errors.odometer} />
        </>
      ) : (
        <>
          <input {...number} step="0.1" placeholder="0.0" aria-label="Miles driven" aria-invalid={!!errors.miles}
            value={form.miles} onChange={edit(form.setMiles)} className={inputCls} />
          {presets.length > 0 && (
            <div className="flex gap-2 mt-3 flex-wrap">
              {presets.map(preset => (
                <button key={preset} type="button" className={pillCls}
                  onClick={() => { form.setMiles(String((parseFloat(form.miles) || 0) + preset)); onEdit() }}>
                  +{preset}
                </button>
              ))}
            </div>
          )}
          <FieldError message={errors.miles} />
        </>
      )}

      {(form.hasRide || form.tolls !== '') && (
        <div className="mt-4 animate-in fade-in duration-200">
          <label className={labelCls} htmlFor={tollsId}>Tolls and parking (Optional)</label>
          <input {...number} id={tollsId} step="0.01" placeholder="$0.00" aria-invalid={!!errors.tolls}
            value={form.tolls} onChange={edit(form.setTolls)} className={inputCls} />
          <FieldError message={errors.tolls} />
        </div>
      )}

      {form.preview && <RideCostCard preview={form.preview} />}
    </div>
  )
}

function RideCostCard({ preview }: { preview: RideCostPreview }) {
  const rates = preview.snapshot
  const unset = rates && !preview.saved
    ? [rates.depreciation_per_mile > 0 ? null : 'wear', rates.upkeep_per_mile > 0 ? null : 'upkeep'].filter(Boolean).join(' and ')
    : ''
  const cost = (value: number | null) => (value === null ? 'Unknown' : formatCurrency(Number(value)))
  const rows = [
    { label: 'Gas', value: cost(preview.gas_cost) },
    { label: 'Wear', value: cost(preview.wear_cost) },
    { label: 'Upkeep', value: cost(preview.upkeep_cost) },
    ...(preview.tolls_parking > 0 ? [{ label: 'Tolls', value: formatCurrency(preview.tolls_parking) }] : []),
  ]

  return (
    <div className="mt-4 p-4 squircle bg-[var(--surface-container)]">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)]">
          {preview.saved ? 'Saved cost of this ride' : 'This ride costs'}
        </span>
        <span className="font-label text-xl font-bold tabular-nums text-[var(--primary)]">{formatCurrency(preview.total)}</span>
      </div>
      <dl className={`mt-3 grid gap-2 ${rows.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
        {rows.map(row => (
          <div key={row.label}>
            <dt className="font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)]">{row.label}</dt>
            <dd className="font-label text-sm font-semibold tabular-nums text-[var(--on-surface)]">{row.value}</dd>
          </div>
        ))}
      </dl>
      {(unset || (!rates && !preview.saved)) && (
        <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-[var(--on-surface)]">
          <TriangleAlert className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-amber-600" strokeWidth={1.5} />
          <span>
            {rates ? `Your ${unset} rate isn't set, so this cost is too low. ` : 'No rates are saved for this date, so the cost is unknown. '}
            <Link href="/rates" className="font-semibold text-[var(--secondary)]">Set rates</Link>
          </span>
        </p>
      )}
    </div>
  )
}
