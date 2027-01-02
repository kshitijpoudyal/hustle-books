'use client'

import { useState } from 'react'
import { Download } from 'lucide-react'
import { calcOdometerMiles, calcRateChecks, calcScheduleC } from '@/lib/utils/calculations'
import { EXPENSE_CATEGORIES } from '@/lib/utils/constants'
import { downloadCsv, mileageCsv } from '@/lib/utils/mileage-csv'
import { formatCentsPerMile, formatCurrency, formatDate, formatMileage } from '@/lib/utils/formatters'
import type { ExpenseEntry, Hustle, IncomeEntry, TaxYear, Trip } from '@/lib/types'

interface Props {
  taxYear: TaxYear
  hustles: Hustle[]
  income: IncomeEntry[]
  expenses: ExpenseEntry[]
  rides: Trip[]
}

const EXPENSE_LINE: Partial<Record<ExpenseEntry['category'], string>> = {
  fees: 'Line 10', supplies: 'Line 22', phone: 'Line 25', other: 'Part V',
}

function Row({ line, label, value, strong }: { line: string; label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="min-w-0">
        <span className="font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)] block">{line}</span>
        <span className={`text-sm text-[var(--on-surface)] ${strong ? 'font-bold' : ''}`}>{label}</span>
      </dt>
      <dd className={`font-label tabular-nums text-right flex-shrink-0 text-[var(--primary)] ${strong ? 'text-xl font-bold' : 'text-base font-semibold'}`}>{value}</dd>
    </div>
  )
}

/** The year's figures, by Schedule C line, for someone using the IRS standard mileage rate. */
export default function ScheduleCCard({ taxYear, hustles, income, expenses, rides }: Props) {
  const [hustleId, setHustleId] = useState('')
  const only = <T extends { hustle_id: string | null }>(rows: T[]) => (hustleId ? rows.filter(r => r.hustle_id === hustleId) : rows)
  const shownRides = only(rides)
  const c = calcScheduleC(only(income), only(expenses), shownRides, taxYear)
  const checks = calcRateChecks(expenses, rides, calcOdometerMiles(taxYear.odometer_start, taxYear.odometer_end))
  const hasEstimate = shownRides.some(r => r.source === 'estimate')

  return (
    <section className="bg-[var(--surface-container-low)] squircle p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h3 className="font-headline font-bold text-xl text-[var(--primary)]">For your Schedule C</h3>
        <select
          aria-label="Hustle" value={hustleId} onChange={e => setHustleId(e.target.value)}
          className="max-w-full h-12 px-5 rounded-full border-none bg-[var(--surface-container-highest)] font-label text-sm text-[var(--on-surface)] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/20"
        >
          <option value="">All hustles</option>
          {hustles.map(h => <option key={h.id} value={h.id}>{h.name}</option>)}
        </select>
      </div>
      <p className="text-sm text-[var(--on-surface-variant)] mt-2 leading-relaxed">
        These use the IRS mileage rate. Different kinds of work each need their own form.
        {hustleId && ' Expenses shared by all hustles are left out here.'}
      </p>

      <div className="grid gap-8 lg:grid-cols-2 mt-6">
        <dl className="space-y-4">
          <Row line="Line 1" label="Income" value={formatCurrency(c.grossReceipts)} />
          {c.goods > 0 && <Row line="Line 4" label="Cost of goods" value={formatCurrency(c.goods)} />}
          <Row line="Line 9" label={c.tolls > 0 ? `Car: ${formatCurrency(c.mileageDeduction)} for miles, ${formatCurrency(c.tolls)} tolls` : 'Car, from your miles'} value={formatCurrency(c.carAndTruck)} />
          {c.byCategory.map(({ category, amount }) => (
            <Row key={category} line={EXPENSE_LINE[category] ?? 'Part V'} label={EXPENSE_CATEGORIES.find(e => e.value === category)?.label ?? category} value={formatCurrency(amount)} />
          ))}
          <Row line="Line 31" label="Profit to report" value={formatCurrency(c.profit)} strong />
        </dl>
        <dl className="space-y-4">
          <Row line="Line 43" label="Car first used for work" value={taxYear.vehicle_in_service ? formatDate(taxYear.vehicle_in_service) : 'Not entered'} />
          <Row line="Line 44a" label="Business miles" value={formatMileage(c.businessMiles)} />
          <Row line="Line 44b" label="Commuting miles" value={c.commutingMiles === null ? 'Not entered' : formatMileage(Number(c.commutingMiles))} />
          <Row line="Line 44c" label="Other miles" value={c.otherMiles === null ? 'Needs both odometer readings' : c.otherMiles < 0 ? 'Check your readings' : formatMileage(c.otherMiles)} />
          <Row line="Line 47" label="Written mileage log" value={shownRides.length === 0 ? 'None' : hasEstimate ? 'Estimate only' : 'Yes'} />
        </dl>
      </div>

      {c.coveredByRate > 0 && (
        <p className="mt-6 text-sm leading-relaxed text-[var(--on-surface-variant)]">
          Don&apos;t add your {formatCurrency(c.coveredByRate)} of gas and repair receipts. The mileage rate already covers them, and it covers
          depreciation, so leave the car off line 13.
        </p>
      )}

      {checks.length > 0 && (
        <div className="mt-6 squircle bg-[var(--surface-container)] p-5">
          <p className="font-headline font-semibold text-sm text-[var(--primary)]">Are your rates right?</p>
          {checks.map(check => (
            <p key={check.label} className="text-sm text-[var(--on-surface-variant)] mt-1 leading-relaxed">
              {check.label}: your receipts come to {formatCentsPerMile(check.receiptsPerMile)} a mile, and your rides used {formatCentsPerMile(check.ridesPerMile)}.
            </p>
          ))}
          <p className="text-xs text-[var(--on-surface-variant)] mt-2">This only works if you saved every receipt for the year.</p>
        </div>
      )}

      <button
        type="button"
        disabled={shownRides.length === 0}
        onClick={() => downloadCsv(`mileage-log-${taxYear.year}.csv`, mileageCsv(shownRides))}
        className="mt-6 w-full lg:w-auto px-6 min-h-12 rounded-full bg-[var(--surface-container-highest)] text-[var(--primary)] font-headline font-bold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
      >
        <Download className="w-4 h-4" strokeWidth={1.5} /> Download mileage log
      </button>
      <p className="text-xs text-[var(--on-surface-variant)] mt-4 leading-relaxed">
        These are figures from your entries, not tax advice. Check them before you file.
      </p>
    </section>
  )
}
