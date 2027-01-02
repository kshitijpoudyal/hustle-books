'use client'

import { Sigma, TrendingUp, Building2, Route, Car, Wrench } from 'lucide-react'
import { useUserSettings } from '@/lib/context/user-settings-context'
import { formatDate } from '@/lib/utils/formatters'

interface FormulaRowProps {
  symbol: string
  label: string
  description: string
  tone?: 'income' | 'expense' | 'neutral'
}

function FormulaRow({ symbol, label, description, tone = 'neutral' }: FormulaRowProps) {
  const color =
    tone === 'income' ? 'var(--secondary)' :
    tone === 'expense' ? 'var(--expense)' :
    'var(--on-surface-variant)'

  return (
    <div className="flex items-start gap-4">
      <span
        className="font-headline font-black text-xl w-6 flex-shrink-0 leading-tight mt-0.5"
        style={{ color }}
      >
        {symbol}
      </span>
      <div>
        <p className="font-headline font-bold text-sm text-[var(--on-surface)]">{label}</p>
        <p className="font-body text-xs text-[var(--on-surface-variant)] leading-relaxed mt-0.5">{description}</p>
      </div>
    </div>
  )
}

interface FormulaCardProps {
  icon: React.ElementType
  title: string
  formula: string
  children: React.ReactNode
  accent?: boolean
}

function FormulaCard({ icon: Icon, title, formula, children, accent }: FormulaCardProps) {
  return (
    <section
      className="squircle p-6 lg:p-8 space-y-6"
      style={{ backgroundColor: accent ? 'var(--primary)' : 'var(--surface-container-low)' }}
    >
      <div className="flex items-center gap-3">
        <div
          className="w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0"
          style={{ backgroundColor: accent ? 'rgba(255,255,255,0.15)' : 'var(--surface-container-high)' }}
        >
          <Icon
            className="w-5 h-5"
            style={{ color: accent ? 'white' : 'var(--primary)' }}
            strokeWidth={1.5}
          />
        </div>
        <h3
          className="font-headline font-bold text-lg"
          style={{ color: accent ? 'white' : 'var(--primary)' }}
        >
          {title}
        </h3>
      </div>

      <div
        className="rounded-2xl px-5 py-4"
        style={{ backgroundColor: accent ? 'rgba(255,255,255,0.10)' : 'var(--surface-container)' }}
      >
        <p
          className="font-headline font-black text-base lg:text-lg tracking-tight"
          style={{ color: accent ? 'white' : 'var(--primary)' }}
        >
          {formula}
        </p>
      </div>

      <div className="space-y-4">
        {children}
      </div>
    </section>
  )
}

export default function FormulasPage() {
  const { includeDeprInProfit, includeTaxInProfit, rideCostsFrom } = useUserSettings()
  const start = formatDate(rideCostsFrom)
  const note = 'font-body text-xs leading-relaxed pt-1'

  return (
    <div className="min-h-screen bg-[var(--background)] px-6 lg:px-8 mt-4 lg:mt-0 pb-32 lg:pb-16">

      <div className="flex items-center gap-3 lg:gap-4 lg:pt-10 mb-6 lg:mb-10">
        <div className="w-10 h-10 lg:w-12 lg:h-12 rounded-2xl bg-[var(--surface-container-high)] flex items-center justify-center">
          <Sigma className="w-5 h-5 lg:w-6 lg:h-6 text-[var(--primary)]" strokeWidth={1.5} />
        </div>
        <div>
          <h1 className="font-headline font-black text-2xl lg:text-5xl text-[var(--primary)] tracking-tight">Formulas</h1>
          <p className="font-label text-[11px] uppercase tracking-wider text-[var(--on-surface-variant)]">How your numbers are calculated</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2 items-start">
        <div className="lg:col-span-2">
          <FormulaCard
            icon={TrendingUp} title="Net Profit" accent
            formula={`Income − Ride costs − Expenses − Cost of goods${includeTaxInProfit ? ' − Tax reserve' : ''}`}
          >
            <p className="font-body text-sm text-white/80 leading-relaxed">
              Gas and car repair receipts dated {start} or later are records only, because each ride already includes them.
              Before {start}, those receipts come off profit and rides only count wear. You can change the date in Settings.
            </p>
            {(!includeTaxInProfit || !includeDeprInProfit) && (
              <p className="font-body text-sm text-white/80 leading-relaxed">
                {[!includeTaxInProfit && 'Tax reserve', !includeDeprInProfit && 'Wear'].filter(Boolean).join(' and ')} left out, as set in Settings.
              </p>
            )}
          </FormulaCard>
        </div>

        <FormulaCard icon={Car} title="Cost of a Ride" formula="Gas + Wear + Upkeep + Tolls">
          <FormulaRow symbol="+" label="Gas" description="Miles ÷ miles per gallon × gas price." />
          <FormulaRow symbol="+" label="Wear" description="Miles × your depreciation rate: the value the car loses." />
          <FormulaRow symbol="+" label="Upkeep" description="Miles × your upkeep rate: oil, tires and repairs." />
          <FormulaRow symbol="+" label="Tolls and parking" description="What you enter for the ride." />
          <p className={`${note} text-[var(--on-surface-variant)]`}>
            Uses your rates for the ride&apos;s date and is saved with the ride. New rates never change old rides.
          </p>
        </FormulaCard>

        <FormulaCard icon={Building2} title="Tax Reserve" formula="Taxable Profit × Tax Rate">
          <FormulaRow symbol="+" label="Taxable income" description="Income marked taxable." />
          <FormulaRow symbol="−" label="IRS mileage deduction" description="Miles × the IRS rate on each ride's date. It covers gas, wear and repairs, so their receipts aren't deducted again." />
          <FormulaRow symbol="−" label="Tolls, other expenses and goods" description="Deducted on top of the mileage rate." />
          <p className={`${note} text-[var(--on-surface-variant)]`}>
            This is money to set aside, never below $0. {includeTaxInProfit ? 'It comes off net profit.' : 'It is left out of net profit, as set in Settings.'}
          </p>
        </FormulaCard>

        <FormulaCard icon={Route} title="Depreciation per Mile" formula="(Price − Resale Value) ÷ Total Miles">
          <FormulaRow symbol="−" label="Price − resale value" description="What the car loses over its life." />
          <FormulaRow symbol="÷" label="Total miles" description="All the miles you expect to drive it, personal ones included." />
          <p className={`${note} text-[var(--on-surface-variant)]`}>
            The calculator in Settings works this out. Your rates only change when you save them.
          </p>
        </FormulaCard>

        <FormulaCard icon={Wrench} title="Upkeep per Mile" formula="Yearly Repairs ÷ Yearly Miles">
          <FormulaRow symbol="÷" label="Repairs ÷ miles" description="Oil, tires and repairs for a year, divided by every mile the car drove that year." />
          <p className={`${note} text-[var(--on-surface-variant)]`}>Add it to your rates so each ride carries its share.</p>
        </FormulaCard>
      </div>
    </div>
  )
}
