'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Check, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { calcPlatformCheck } from '@/lib/utils/calculations'
import { localDateStr } from '@/lib/utils/dates'
import { formatCurrency, formatMileage } from '@/lib/utils/formatters'
import type { Hustle, IncomeEntry, TaxYear, Trip } from '@/lib/types'

interface Props {
  taxYear: TaxYear
  hustle: Hustle
  income: IncomeEntry[]
  rides: Trip[]
  onUseEstimate: (hustleId: string, miles: number, id: string) => Promise<boolean>
}

function Line({ ok, title, children }: { ok: boolean; title: string; children: React.ReactNode }) {
  const Icon = ok ? Check : TriangleAlert
  return (
    <div className="flex items-start gap-3">
      <Icon className="w-5 h-5 mt-0.5 flex-shrink-0" strokeWidth={1.5} style={{ color: ok ? 'var(--secondary)' : 'var(--warning)' }} />
      <div className="min-w-0 flex-1">
        <p className="font-headline font-semibold text-base text-[var(--on-surface)]">{title}</p>
        <div className="text-sm text-[var(--on-surface-variant)] leading-relaxed mt-1 space-y-3">{children}</div>
      </div>
    </div>
  )
}

const lastDay = (month: string) => localDateStr(new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0))
const monthName = (month: string) => new Date(`${month}-01T00:00:00`).toLocaleString('en-US', { month: 'long' })

/** Compares logged pay and miles with what the delivery app reports for the year. */
export default function PlatformCheckCard({ taxYear, hustle, income, rides, onUseEstimate }: Props) {
  const [saving, setSaving] = useState(false)
  const check = calcPlatformCheck(taxYear, income, rides, localDateStr())
  const { payGap, mileGap, loggedPay, loggedMiles, monthsWithoutPay } = check
  const appMiles = Number(taxYear.platform_miles ?? 0)
  const estimate = rides.find(r => r.source === 'estimate' && r.hustle_id === hustle.id)
  const offerEstimate = appMiles > 0 && loggedMiles === 0 && Number(estimate?.miles ?? 0) !== appMiles

  async function addEstimate() {
    setSaving(true)
    const ok = await onUseEstimate(hustle.id, appMiles, estimate?.id ?? crypto.randomUUID())
    setSaving(false)
    if (ok) toast.success('Estimated miles added')
  }

  return (
    <section className="bg-[var(--surface-container-low)] squircle p-6 lg:p-8 space-y-6">
      <h3 className="font-headline font-bold text-xl text-[var(--primary)]">Check against {hustle.name}</h3>

      {payGap === null ? (
        <Line ok={false} title="Pay not checked yet">
          <p>You logged {formatCurrency(loggedPay)}. Enter the amount on your 1099-NEC above to compare.</p>
        </Line>
      ) : (
        <Line
          ok={payGap === 0}
          title={payGap === 0 ? 'Your pay matches' : payGap > 0 ? `${formatCurrency(payGap)} missing from your log` : `You logged ${formatCurrency(-payGap)} more`}
        >
          <p>You logged {formatCurrency(loggedPay)} and {hustle.name} reports {formatCurrency(Number(taxYear.form_1099_amount))}.</p>
          {payGap !== 0 && (
            <p>
              {hustle.name} may count pay on the day it reached your bank, so pay from late December can belong to the next year.
              {payGap < 0 && ' Cash tips are not on the form either, and you still report them.'}
            </p>
          )}
        </Line>
      )}

      {monthsWithoutPay.length > 0 && payGap !== 0 && (
        <Line ok={false} title={monthsWithoutPay.length === 1 ? 'One month has no pay logged' : `${monthsWithoutPay.length} months have no pay logged`}>
          <p>If you worked in any of these, add the month&apos;s total as one entry.</p>
          <div className="flex flex-wrap gap-2">
            {monthsWithoutPay.map(month => (
              <Link
                key={month} href={`/log?date=${lastDay(month)}&hustle=${hustle.id}`}
                className="px-4 min-h-11 inline-flex items-center rounded-full bg-[var(--surface-container-highest)] font-label text-[11px] uppercase tracking-wider text-[var(--primary)]"
              >
                {monthName(month)}
              </Link>
            ))}
          </div>
        </Line>
      )}

      {mileGap === null ? (
        <Line ok={false} title="Miles not checked yet">
          <p>You logged {formatMileage(loggedMiles)}. Enter the yearly estimate from {hustle.name} above to compare.</p>
        </Line>
      ) : loggedMiles > 0 ? (
        <Line ok={mileGap >= 0} title={mileGap >= 0 ? 'Your miles cover the estimate' : `${formatMileage(-mileGap)} fewer than ${hustle.name}'s estimate`}>
          <p>
            You logged {formatMileage(loggedMiles)} and {hustle.name} estimates {formatMileage(appMiles)}.{' '}
            {mileGap >= 0
              ? 'Their estimate leaves out driving between orders, so logging more is normal.'
              : 'Some rides may be missing. Use your own log for taxes, not the larger number.'}
          </p>
        </Line>
      ) : (
        <Line ok={!offerEstimate} title={offerEstimate ? 'No rides logged this year' : `Using ${hustle.name}'s ${formatMileage(appMiles)}`}>
          <p>
            You can use {hustle.name}&apos;s {formatMileage(appMiles)} as one entry marked as an estimate. It isn&apos;t a mileage log, so
            keep other proof of your driving, such as your delivery history. It&apos;s dated January 1, which uses that day&apos;s IRS rate.
          </p>
          {offerEstimate && (
            <button
              type="button" onClick={addEstimate} disabled={saving}
              className="px-6 min-h-12 rounded-full bg-[var(--primary)] text-[var(--on-primary)] font-headline font-bold text-sm disabled:opacity-60"
            >
              {saving ? 'Adding…' : `Use ${formatMileage(appMiles)}`}
            </button>
          )}
        </Line>
      )}
    </section>
  )
}
