'use client'

import { useState, useMemo, useEffect } from 'react'
import { ChevronDown, Check } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useDashboard } from '@/lib/hooks/use-dashboard'
import { formatCurrency, formatMileage, formatIrsRate, formatTaxRate } from '@/lib/utils/formatters'
import { useHustles } from '@/lib/hooks/use-hustles'
import { useTaxYear } from '@/lib/hooks/use-tax-year'
import StatCard from '@/components/shared/stat-card'
import YearFiguresForm from '@/components/tax/year-figures-form'
import PlatformCheckCard from '@/components/tax/platform-check'
import ScheduleCCard from '@/components/tax/schedule-c-card'
import LateDatesCard from '@/components/tax/late-dates-card'
import type { ExpenseEntry, Hustle, IncomeEntry, Trip } from '@/lib/types'

// ── Helpers ──────────────────────────────────────────────────────────────────

const CURRENT_YEAR = new Date().getFullYear()

function getYearRange(value: string): { start: string; end: string } {
  if (value === 'all') return { start: '2000-01-01', end: `${CURRENT_YEAR}-12-31` }
  return { start: `${value}-01-01`, end: `${value}-12-31` }
}

// ── Year Dropdown ─────────────────────────────────────────────────────────────

interface YearOption { value: string; label: string }

function YearDropdown({ value, options, onChange }: { value: string; options: YearOption[]; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false)
  const selected = options.find(o => o.value === value)

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(prev => !prev)}
        className="flex items-center gap-3 px-6 py-3 rounded-full font-label text-sm uppercase tracking-widest flex-shrink-0 bg-[var(--primary)] text-[var(--on-primary)]"
      >
        <span>{selected?.label ?? value}</span>
        <ChevronDown
          className={`w-3 h-3 flex-shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          strokeWidth={2}
        />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div
            className="absolute top-[calc(100%+8px)] right-0 z-50 py-2 min-w-[160px]"
            style={{
              backgroundColor: 'var(--surface-container-lowest)',
              borderRadius: '1.25rem',
              boxShadow: '0 12px 32px rgba(30,58,95,0.14)',
            }}
          >
            {options.map(opt => (
              <button
                key={opt.value}
                onClick={() => { onChange(opt.value); setOpen(false) }}
                className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-[var(--surface-container-low)] transition-colors first:rounded-t-[1.25rem] last:rounded-b-[1.25rem]"
              >
                <span
                  className="font-label text-[11px] uppercase tracking-wider"
                  style={{ color: opt.value === value ? 'var(--primary)' : 'var(--on-surface-variant)' }}
                >
                  {opt.label}
                </span>
                {opt.value === value && (
                  <Check className="w-3.5 h-3.5 text-[var(--secondary)]" strokeWidth={2.5} />
                )}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

// ── Hook: fetch distinct years with data ──────────────────────────────────────

function useDataYears(): { options: YearOption[]; latest: number; loading: boolean } {
  const [years, setYears] = useState<number[]>([])
  const [latest, setLatest] = useState(CURRENT_YEAR)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      const supabase = createClient()
      const [incomeRes, expenseRes, tripRes] = await Promise.all([
        supabase.from('income').select('date'),
        supabase.from('expenses').select('date'),
        supabase.from('trips').select('date'),
      ])
      const allDates = [
        ...(incomeRes.data ?? []).map((r: { date: string }) => r.date),
        ...(expenseRes.data ?? []).map((r: { date: string }) => r.date),
        ...(tripRes.data ?? []).map((r: { date: string }) => r.date),
      ]
      // This year and last are always there, so a year with nothing logged can still be filled in
      const unique = [...new Set([CURRENT_YEAR, CURRENT_YEAR - 1, ...allDates.map(d => Number(d.slice(0, 4)))])].sort((a, b) => b - a)
      setYears(unique)
      if (allDates.length > 0) setLatest(Math.max(...allDates.map(d => Number(d.slice(0, 4)))))
      setLoading(false)
    }
    load()
  }, [])

  const options: YearOption[] = useMemo(() => [
    ...years.map(y => ({ value: String(y), label: String(y) })),
    { value: 'all', label: 'All Time' },
  ], [years])

  return { options, latest, loading }
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function TaxPage() {
  const { options, latest, loading: yearsLoading } = useDataYears()
  // Starts on the most recent year with entries, until another is chosen
  const [chosen, setSelected] = useState<string | null>(null)
  const selected = chosen ?? String(latest)

  const customRange = useMemo(() => getYearRange(selected), [selected])
  const periodLabel = selected === 'all' ? 'All Time' : selected

  const { totals, income, expenses, rides, irsDeduction, hustleStats, activeSnapshot, loading, refresh } = useDashboard('year', customRange)
  const { hustles } = useHustles()

  return (
    <div className="min-h-screen bg-[var(--surface)] px-6 lg:px-8 pt-2 lg:pt-8 pb-32 lg:pb-16 space-y-6 lg:space-y-8">

      <div className="flex items-start lg:items-end justify-between gap-4">
        <div>
          <h2 className="font-headline font-black text-3xl lg:text-4xl text-[var(--primary)] tracking-tight">Tax Summary</h2>
          <p className="font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)] mt-1 lg:mt-2">
            {periodLabel}{activeSnapshot && ` · ${formatTaxRate(activeSnapshot.tax_rate)} set-aside rate`}
          </p>
        </div>
        {!yearsLoading && <YearDropdown value={selected} options={options} onChange={setSelected} />}
      </div>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6">
        <StatCard label="Estimated Tax" value={formatCurrency(totals.taxSetAside)} sub="After deductions" accent height="min-h-36" loading={loading} />
        <StatCard label="Taxable Income" value={formatCurrency(totals.taxableIncome)} sub="Before deductions" height="min-h-36" loading={loading} />
        <StatCard label="IRS Mileage Deduction" value={formatCurrency(irsDeduction.total)} sub={irsDeduction.lines.length > 1 ? `${irsDeduction.lines.length} IRS rates by ride date` : undefined} height="min-h-36" loading={loading} />
        <StatCard label="Business Miles" value={formatMileage(totals.mileage)} height="min-h-36" loading={loading} />
      </section>

      {!loading && (
        <section className="bg-[var(--surface-container-low)] squircle p-6 lg:p-8">
          <h3 className="font-headline font-bold text-xl text-[var(--primary)]">How the estimate works</h3>
          <dl className="mt-5 space-y-3">
            <EstimateRow label="Taxable income" value={totals.taxableIncome} />
            {irsDeduction.lines.map(line => (
              <EstimateRow key={line.rate} label={`${formatMileage(line.miles)} at ${formatIrsRate(line.rate)}`} value={-line.deduction} />
            ))}
            {totals.taxDeductions.tolls > 0 && <EstimateRow label="Tolls and parking" value={-totals.taxDeductions.tolls} />}
            {totals.taxDeductions.expenses > 0 && <EstimateRow label="Expenses, without gas and car repairs" value={-totals.taxDeductions.expenses} />}
            {totals.taxDeductions.cogs > 0 && <EstimateRow label="Cost of goods" value={-totals.taxDeductions.cogs} />}
            <EstimateRow label="Left to tax" value={totals.taxableProfit} strong />
          </dl>
          {totals.income > totals.taxableIncome && (
            <p className="text-sm text-[var(--on-surface-variant)] mt-4">
              {formatCurrency(totals.income - totals.taxableIncome)} of non-taxable income is left out.
            </p>
          )}
        </section>
      )}

      {!loading && selected !== 'all' && (
        <TaxFiling key={selected} year={Number(selected)} hustles={hustles} income={income} expenses={expenses} rides={rides} onEstimateSaved={refresh} />
      )}

      {!loading && hustleStats.length > 0 && (
        <section className="bg-[var(--surface-container-low)] squircle p-6 lg:p-8">
          <h3 className="font-headline font-bold text-xl text-[var(--primary)] mb-5">By hustle</h3>
          <div className="space-y-5">
            {hustleStats.map(({ hustle, income: earned, expenses: spent, carCosts, profit }) => (
              <div key={hustle.id} className="lg:flex lg:items-center lg:justify-between gap-6">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: hustle.color }} />
                  <p className="font-headline font-bold text-base text-[var(--primary)] truncate">{hustle.name}</p>
                </div>
                <dl className="grid grid-cols-3 gap-4 lg:gap-10 mt-2 lg:mt-0 lg:text-right">
                  {[
                    { label: 'Income', value: earned, color: 'var(--primary)' },
                    { label: 'Costs', value: spent + carCosts, color: 'var(--expense)' },
                    { label: 'Net profit', value: profit, color: profit >= 0 ? 'var(--secondary)' : 'var(--expense)' },
                  ].map(cell => (
                    <div key={cell.label}>
                      <dt className="font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)]">{cell.label}</dt>
                      <dd className="font-label font-semibold text-sm tabular-nums" style={{ color: cell.color }}>{formatCurrency(cell.value)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        </section>
      )}

      {!loading && hustleStats.length === 0 && (
        <p className="py-16 text-center font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)]">
          Nothing logged for {periodLabel.toLowerCase()}
        </p>
      )}
    </div>
  )
}

function EstimateRow({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className={`text-sm text-[var(--on-surface)] ${strong ? 'font-bold' : ''}`}>{label}</dt>
      <dd className={`font-label tabular-nums whitespace-nowrap text-[var(--primary)] ${strong ? 'text-xl font-bold' : 'text-base font-semibold'}`}>
        {value < 0 ? '−' : ''}{formatCurrency(Math.abs(value))}
      </dd>
    </div>
  )
}

interface TaxFilingProps {
  year: number
  hustles: Hustle[]
  income: IncomeEntry[]
  expenses: ExpenseEntry[]
  rides: Trip[]
  onEstimateSaved: () => void
}

/** What you need to file one year: the delivery app check and the Schedule C figures. */
function TaxFiling({ year, hustles, income, expenses, rides, onEstimateSaved }: TaxFilingProps) {
  const { taxYear, loading, save, saveEstimate } = useTaxYear(year)
  if (loading || !taxYear) return <div className="squircle h-80 bg-[var(--surface-container-low)] animate-pulse" />
  const app = hustles.find(h => h.id === taxYear.platform_hustle_id)
  return (
    <>
      <YearFiguresForm taxYear={taxYear} hustles={hustles} onSave={save} />
      {app && (
        <PlatformCheckCard
          taxYear={taxYear} hustle={app} income={income} rides={rides}
          onUseEstimate={async (hustleId, miles, id) => {
            const ok = await saveEstimate(hustleId, miles, id)
            if (ok) onEstimateSaved()
            return ok
          }}
        />
      )}
      <ScheduleCCard taxYear={taxYear} hustles={hustles} income={income} expenses={expenses} rides={rides} />
      <LateDatesCard entries={[...income, ...expenses]} />
    </>
  )
}
