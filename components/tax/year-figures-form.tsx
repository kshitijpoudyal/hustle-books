'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import FieldError from '@/components/shared/field-error'
import { focusFirstInvalid } from '@/lib/utils/focus-invalid'
import type { Hustle, TaxYear } from '@/lib/types'

const labelCls = 'font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)] block mb-2'
const inputCls = 'w-full min-w-0 bg-[var(--surface-container-highest)] border-none rounded-full px-5 h-14 font-label text-base text-[var(--on-surface)] placeholder:text-[var(--on-surface-variant)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/20'

type NumberKey = 'form_1099_amount' | 'platform_miles' | 'odometer_start' | 'odometer_end' | 'commuting_miles'

interface Props {
  taxYear: TaxYear
  hustles: Hustle[]
  onSave: (next: TaxYear) => Promise<boolean>
}

/** The few figures a tax return needs that no single entry holds. Every one is optional. */
export default function YearFiguresForm({ taxYear, hustles, onSave }: Props) {
  const { year } = taxYear
  const text = (v: number | null) => (v === null ? '' : String(Number(v)))
  const [hustleId, setHustleId] = useState(taxYear.platform_hustle_id ?? guessDeliveryHustle(hustles))
  const [inService, setInService] = useState(taxYear.vehicle_in_service ?? '')
  const [values, setValues] = useState<Record<NumberKey, string>>({
    form_1099_amount: text(taxYear.form_1099_amount),
    platform_miles: text(taxYear.platform_miles),
    odometer_start: text(taxYear.odometer_start),
    odometer_end: text(taxYear.odometer_end),
    commuting_miles: text(taxYear.commuting_miles),
  })
  const [errors, setErrors] = useState<Partial<Record<NumberKey, string>>>({})
  const [saving, setSaving] = useState(false)
  const app = hustles.find(h => h.id === hustleId)?.name ?? 'the app'

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const num = (key: NumberKey) => (values[key].trim() === '' ? null : Number(values[key]))
    const found: Partial<Record<NumberKey, string>> = {}
    for (const key of Object.keys(values) as NumberKey[]) {
      const value = num(key)
      if (value !== null && !(value >= 0)) found[key] = 'Enter 0 or more'
    }
    const start = num('odometer_start'), end = num('odometer_end')
    if (start !== null && end !== null && end < start) found.odometer_end = 'This is lower than the January reading'
    setErrors(found)
    if (Object.keys(found).length > 0) { focusFirstInvalid(); return }

    setSaving(true)
    const ok = await onSave({
      year,
      platform_hustle_id: hustleId || null,
      form_1099_amount: num('form_1099_amount'),
      platform_miles: num('platform_miles'),
      odometer_start: start,
      odometer_end: end,
      commuting_miles: num('commuting_miles'),
      vehicle_in_service: inService || null,
    })
    setSaving(false)
    if (ok) toast.success(`${year} figures saved`)
  }

  const field = (key: NumberKey, label: string, hint?: string, placeholder?: string) => (
    <div>
      <label htmlFor={`tax-${key}`} className={labelCls}>{label}</label>
      <input
        id={`tax-${key}`} type="number" inputMode="decimal" min="0" step="any" placeholder={placeholder}
        value={values[key]} aria-invalid={!!errors[key]}
        onChange={e => { setValues(v => ({ ...v, [key]: e.target.value })); setErrors(v => ({ ...v, [key]: undefined })) }}
        className={inputCls}
      />
      <FieldError message={errors[key]} />
      {hint && <p className="text-xs text-[var(--on-surface-variant)] mt-2 leading-relaxed">{hint}</p>}
    </div>
  )

  return (
    <section className="bg-[var(--surface-container-low)] squircle p-6 lg:p-8">
      <h3 className="font-headline font-bold text-xl text-[var(--primary)]">Your {year} figures</h3>
      <p className="text-sm text-[var(--on-surface-variant)] mt-1 leading-relaxed">
        Enter these once a year. Leave any you don&apos;t have empty.
      </p>
      <form onSubmit={handleSubmit} noValidate className="mt-6 grid gap-6 lg:grid-cols-2 items-start">
        <div className="lg:col-span-2">
          <label htmlFor="tax-hustle" className={labelCls}>Delivery app</label>
          <select id="tax-hustle" value={hustleId} onChange={e => setHustleId(e.target.value)} className={`${inputCls} cursor-pointer`}>
            <option value="">None</option>
            {hustles.map(h => <option key={h.id} value={h.id}>{h.name}</option>)}
          </select>
        </div>
        {hustleId && field('form_1099_amount', 'Pay on Form 1099-NEC ($)', `The total ${app} reports to the IRS. You can use the year's total from the app if you get no form.`, '0.00')}
        {hustleId && field('platform_miles', `${app} miles`, `The yearly estimate ${app} emails you. DoorDash sends it by the end of February.`, '0')}
        {field('odometer_start', 'Odometer on January 1', undefined, '0')}
        {field('odometer_end', 'Odometer on December 31', 'With both readings, the app works out your personal miles.', '0')}
        {field('commuting_miles', 'Commuting miles', 'Driving between home and a regular job.', '0')}
        <div>
          <label htmlFor="tax-in-service" className={labelCls}>First day the car was used for work</label>
          <input id="tax-in-service" type="date" value={inService} onChange={e => setInService(e.target.value)} className={inputCls} />
        </div>
        <button
          type="submit" disabled={saving}
          className="lg:col-span-2 w-full py-4 rounded-full text-[var(--on-primary)] bg-[var(--primary)] font-headline font-bold active:scale-[0.98] transition-transform disabled:opacity-60"
        >
          {saving ? 'Saving…' : `Save ${year} figures`}
        </button>
      </form>
    </section>
  )
}

function guessDeliveryHustle(hustles: Hustle[]): string {
  return (hustles.find(h => /door\s*dash/i.test(h.name)) ?? hustles.find(h => h.category === 'on_demand_services'))?.id ?? ''
}
