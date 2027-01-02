'use client'

import { useEffect } from 'react'
import { X } from 'lucide-react'
import { useUserSettings } from '@/lib/context/user-settings-context'
import { formatCurrency, formatMileage, formatTaxRate } from '@/lib/utils/formatters'
import type { ProfitSummary } from '@/lib/utils/calculations'

export type DrillKey = 'net-profit' | 'income' | 'expenses' | 'taxes' | 'cogs' | 'car-costs'

interface HustleStat {
  hustle: { id: string; name: string; color: string }
  income: number
  expenses: number
  carCosts: number
  profit: number
}

interface DrillThroughPanelProps {
  drillKey: DrillKey | null
  onClose: () => void
  periodLabel: string
  totals: ProfitSummary
  taxRate: number
  hustleStats: HustleStat[]
}

const DRILL_TITLES: Record<DrillKey, string> = {
  'net-profit': 'Net Profit Breakdown',
  income: 'Income Breakdown',
  expenses: 'Expense Breakdown',
  taxes: 'Tax Breakdown',
  cogs: 'Cost of Goods',
  'car-costs': 'Car Costs',
}

// ─── Sub-panels ──────────────────────────────────────────────────────────────

function HustleBarList({
  items,
  valueKey,
  valueColor,
  emptyText,
}: {
  items: HustleStat[]
  valueKey: 'income' | 'expenses'
  valueColor: string
  emptyText: string
}) {
  if (items.length === 0) {
    return (
      <p
        className="font-label text-[11px] uppercase tracking-widest text-center py-8"
        style={{ color: 'var(--on-surface-variant)' }}
      >
        {emptyText}
      </p>
    )
  }

  const sorted = [...items].sort((a, b) => b[valueKey] - a[valueKey])
  const max = sorted[0][valueKey] || 1

  return (
    <ul className="space-y-4">
      {sorted.map(({ hustle, income, expenses }) => {
        const val = valueKey === 'income' ? income : expenses
        return (
          <li key={hustle.id}>
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                  style={{ background: hustle.color }}
                />
                <span
                  className="font-label text-[11px] uppercase tracking-widest truncate"
                  style={{ color: 'var(--on-surface-variant)' }}
                >
                  {hustle.name}
                </span>
              </div>
              <span
                className="font-headline font-bold text-sm flex-shrink-0 ml-3"
                style={{ color: valueColor }}
              >
                {formatCurrency(val)}
              </span>
            </div>
            <div
              className="h-1 rounded-full overflow-hidden"
              style={{ background: 'var(--surface-container-high)' }}
            >
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${(val / max) * 100}%`,
                  background: valueColor,
                }}
              />
            </div>
          </li>
        )
      })}
    </ul>
  )
}

type Row = { label: string; value: number; sign: '+' | '−' }

function NetProfitContent({ totals }: { totals: ProfitSummary }) {
  const { includeTaxInProfit } = useUserSettings()
  const { carCosts } = totals
  const minus = (label: string, value: number): Row[] => (value > 0 ? [{ label, value, sign: '−' }] : [])
  const rows: Row[] = [
    { label: 'Income', value: totals.income, sign: '+' },
    { label: 'Expenses', value: totals.expenses, sign: '−' },
    ...minus('Cost of goods', totals.cogs),
    ...minus('Gas for rides', carCosts.gas),
    ...minus('Car wear', carCosts.wear),
    ...minus('Car upkeep', carCosts.upkeep),
    ...minus('Tolls and parking', carCosts.tolls),
    ...(includeTaxInProfit ? [{ label: 'Tax set-aside', value: totals.taxSetAside, sign: '−' as const }] : []),
  ]
  const { netProfit } = totals

  return (
    <div>
      <ul className="space-y-3 mb-4">
        {rows.map(({ label, value, sign }) => (
          <li key={label} className="flex items-center justify-between">
            <span
              className="font-label text-[11px] uppercase tracking-wider"
              style={{ color: 'var(--on-surface-variant)' }}
            >
              {sign} {label}
            </span>
            <span
              className="font-headline font-bold text-sm"
              style={{ color: sign === '+' ? 'var(--secondary)' : 'var(--expense)' }}
            >
              {formatCurrency(value)}
            </span>
          </li>
        ))}
      </ul>

      {/* Separator */}
      <div
        className="h-px mb-4"
        style={{ background: 'var(--surface-container-high)' }}
      />

      <div className="flex items-center justify-between">
        <span
          className="font-label text-[11px] uppercase tracking-widest"
          style={{ color: 'var(--on-surface-variant)' }}
        >
          = Net Profit
        </span>
        <span
          className="font-headline font-black text-2xl"
          style={{ color: netProfit >= 0 ? 'var(--secondary)' : 'var(--expense)' }}
        >
          {formatCurrency(netProfit)}
        </span>
      </div>
    </div>
  )
}

function PlainRow({ label, value }: { label: string; value: string }) {
  return (
    <li className="flex items-center justify-between">
      <span className="font-label text-[11px] uppercase tracking-wider" style={{ color: 'var(--on-surface-variant)' }}>
        {label}
      </span>
      <span className="font-headline font-bold text-sm" style={{ color: 'var(--on-surface)' }}>{value}</span>
    </li>
  )
}

function CarCostsContent({ totals }: { totals: ProfitSummary }) {
  const { carCosts, mileage, recordedOnly } = totals
  return (
    <div>
      <ul className="space-y-3">
        <PlainRow label="Miles" value={formatMileage(mileage)} />
        <PlainRow label="Gas" value={formatCurrency(carCosts.gas)} />
        <PlainRow label="Wear" value={formatCurrency(carCosts.wear)} />
        <PlainRow label="Upkeep" value={formatCurrency(carCosts.upkeep)} />
        <PlainRow label="Tolls and parking" value={formatCurrency(carCosts.tolls)} />
        <PlainRow label="Total" value={formatCurrency(carCosts.total)} />
      </ul>
      {recordedOnly > 0 && (
        <p className="font-body text-xs mt-4 leading-relaxed" style={{ color: 'var(--on-surface-variant)' }}>
          Gas and repair receipts of {formatCurrency(recordedOnly)} are kept as records. They don&apos;t lower profit again.
        </p>
      )}
    </div>
  )
}

function TaxContent({ totals, taxRate }: { totals: ProfitSummary; taxRate: number }) {
  const { taxDeductions: d, taxSetAside } = totals
  const nonTaxable = totals.income - totals.taxableIncome
  const minus = (label: string, value: number) => value > 0 && <PlainRow label={`− ${label}`} value={formatCurrency(value)} />
  return (
    <ul className="space-y-3">
      <PlainRow label="Taxable income" value={formatCurrency(totals.taxableIncome)} />
      {nonTaxable > 0 && <PlainRow label="Non-taxable, left out" value={formatCurrency(nonTaxable)} />}
      {minus('IRS mileage rate', d.mileage)}
      {minus('Tolls and parking', d.tolls)}
      {minus('Other expenses', d.expenses)}
      {minus('Cost of goods', d.cogs)}
      <PlainRow label="Left to tax" value={formatCurrency(totals.taxableProfit)} />
      <PlainRow label="Tax set-aside rate" value={formatTaxRate(taxRate)} />

      {/* Highlighted set-aside row */}
      <li
        className="squircle flex items-center justify-between px-4 py-3"
        style={{
          background: 'var(--tertiary-fixed)',
        }}
      >
        <span
          className="font-label text-[11px] uppercase tracking-wider"
          style={{ color: 'var(--tertiary-container)' }}
        >
          → Set Aside
        </span>
        <span
          className="font-headline font-black text-lg"
          style={{ color: 'var(--tertiary-container)' }}
        >
          {formatCurrency(taxSetAside)}
        </span>
      </li>
    </ul>
  )
}

function CogsContent({ totalCogs }: { totalCogs: number }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <span
          className="font-label text-[11px] uppercase tracking-wider"
          style={{ color: 'var(--on-surface-variant)' }}
        >
          Total cost of goods
        </span>
        <span
          className="font-headline font-black text-2xl"
          style={{ color: 'var(--expense)' }}
        >
          {formatCurrency(totalCogs)}
        </span>
      </div>
      <p
        className="font-label text-[11px]"
        style={{ color: 'var(--on-surface-variant)' }}
      >
        Cost of items purchased for reselling. Per-hustle breakdown not available — total only.
      </p>
    </div>
  )
}

// ─── Panel header ─────────────────────────────────────────────────────────────

function PanelHeader({
  drillKey,
  periodLabel,
  onClose,
  mobile,
}: {
  drillKey: DrillKey
  periodLabel: string
  onClose: () => void
  mobile: boolean
}) {
  return (
    <div className="mb-6">
      {mobile && (
        <div
          className="w-10 h-1.5 rounded-full mx-auto mb-4"
          style={{ background: 'var(--surface-container-high)' }}
        />
      )}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            className="font-headline font-bold text-xl leading-tight"
            style={{ color: 'var(--primary)' }}
          >
            {DRILL_TITLES[drillKey]}
          </h2>
          <span
            className="font-label text-[11px] uppercase tracking-wider mt-0.5 inline-block"
            style={{ color: 'var(--on-surface-variant)' }}
          >
            {periodLabel}
          </span>
        </div>
        <button
          onClick={onClose}
          className="flex-shrink-0 flex items-center justify-center w-8 h-8 rounded-full transition-opacity hover:opacity-70"
          style={{ background: 'var(--surface-container-high)', color: 'var(--on-surface)' }}
          aria-label="Close"
        >
          <X size={16} strokeWidth={1.5} />
        </button>
      </div>
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function DrillThroughPanel({
  drillKey,
  onClose,
  periodLabel,
  totals,
  taxRate,
  hustleStats,
}: DrillThroughPanelProps) {
  // Escape closes the panel (wayfinding: always a way out)
  useEffect(() => {
    if (!drillKey) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [drillKey, onClose])

  if (!drillKey) return null

  function renderContent() {
    switch (drillKey) {
      case 'income':
        return (
          <HustleBarList
            items={hustleStats}
            valueKey="income"
            valueColor="var(--secondary)"
            emptyText="No income logged yet"
          />
        )
      case 'expenses':
        return (
          <HustleBarList
            items={hustleStats}
            valueKey="expenses"
            valueColor="var(--expense)"
            emptyText="No expenses logged yet"
          />
        )
      case 'net-profit':
        return <NetProfitContent totals={totals} />
      case 'taxes':
        return <TaxContent totals={totals} taxRate={taxRate} />
      case 'cogs':
        return <CogsContent totalCogs={totals.cogs} />
      case 'car-costs':
        return <CarCostsContent totals={totals} />
      default:
        return null
    }
  }

  return (
    <>
      {/* Overlay */}
      <div
        className="fixed inset-0 z-50 animate-in fade-in duration-200"
        style={{ background: 'color-mix(in srgb, var(--primary) 20%, transparent)', backdropFilter: 'blur(4px)' }}
        onClick={onClose}
        aria-hidden
      />

      {/* Mobile: slide-up sheet */}
      <div
        role="dialog"
        aria-modal="true"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-50 rounded-t-[2rem] overflow-y-auto overscroll-contain max-h-[80vh] p-6 animate-in slide-in-from-bottom duration-300 ease-out"
        style={{
          background: 'var(--surface-container-lowest)',
          paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))',
          boxShadow: '0 -12px 32px rgba(30, 58, 95, 0.06)',
        }}
      >
        <PanelHeader
          drillKey={drillKey}
          periodLabel={periodLabel}
          onClose={onClose}
          mobile
        />
        {renderContent()}
      </div>

      {/* Desktop: centered modal */}
      {/* Outer layer passes clicks through to the overlay so clicking outside closes */}
      <div className="hidden lg:flex fixed inset-0 z-50 items-center justify-center pointer-events-none">
        <div
          role="dialog"
          aria-modal="true"
          className="pointer-events-auto squircle max-w-lg w-full mx-4 p-6 overflow-y-auto animate-in fade-in zoom-in-95 duration-200 ease-out"
          style={{
            background: 'var(--surface-container-lowest)',
            maxHeight: '80vh',
          }}
        >
          <PanelHeader
            drillKey={drillKey}
            periodLabel={periodLabel}
            onClose={onClose}
            mobile={false}
          />
          {renderContent()}
        </div>
      </div>
    </>
  )
}
