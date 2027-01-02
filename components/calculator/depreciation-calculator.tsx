'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { calcDepreciationPerMile } from '@/lib/utils/calculations'
import { formatDepreciationRate } from '@/lib/utils/formatters'
import type { Profile } from '@/lib/types'

const labelCls = 'font-label text-[10px] text-[var(--on-surface-variant)] uppercase tracking-widest block mb-2'
const inputCls = 'w-full bg-[var(--surface-container-highest)] border-none rounded-full px-6 py-4 text-[var(--primary)] focus:ring-2 focus:ring-[var(--primary-container)] focus:outline-none'

const str = (n: number | null | undefined) => n?.toString() ?? ''

/** Helper only: works out a $/mile figure and hands it to the Rates form. Never saves a rate itself. */
export default function DepreciationCalculator({ vehicle, idPrefix }: { vehicle?: Profile['settings']['vehicle']; idPrefix: string }) {
  const router = useRouter()
  const [price, setPrice] = useState(str(vehicle?.purchase_price))
  const [resale, setResale] = useState(str(vehicle?.salvage_value))
  const [miles, setMiles] = useState(str(vehicle?.expected_total_miles))

  const priceNum = parseFloat(price) || 0
  const resaleNum = parseFloat(resale) || 0
  const milesNum = parseFloat(miles) || 0
  const filled = priceNum > 0 && milesNum > 0
  const resaleTooHigh = filled && resaleNum >= priceNum
  const rate = calcDepreciationPerMile(priceNum, resaleNum, milesNum)

  const fields = [
    { id: 'price', label: 'What you paid ($)', placeholder: '25000', value: price, set: setPrice },
    { id: 'resale', label: 'Expected resale value ($)', placeholder: '5000', value: resale, set: setResale },
    { id: 'miles', label: 'Miles you expect to drive it', placeholder: '100000', value: miles, set: setMiles },
  ]

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {fields.map(f => (
          <div key={f.id}>
            <label htmlFor={`${idPrefix}-${f.id}`} className={labelCls}>{f.label}</label>
            <input
              id={`${idPrefix}-${f.id}`}
              type="number"
              inputMode="decimal"
              min="0"
              placeholder={f.placeholder}
              value={f.value}
              onChange={e => f.set(e.target.value)}
              className={inputCls}
            />
          </div>
        ))}
      </div>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div aria-live="polite">
          <p className={`${labelCls} mb-1`}>Depreciation per mile</p>
          <p className="font-label text-2xl font-bold text-[var(--primary)]">
            {filled && !resaleTooHigh ? formatDepreciationRate(rate) : '—'}
          </p>
          {resaleTooHigh && (
            <p className="text-xs mt-1" style={{ color: 'var(--expense)' }}>Resale value should be less than what you paid.</p>
          )}
        </div>
        <button
          type="button"
          disabled={!filled || resaleTooHigh}
          onClick={() => router.push(`/rates?depr=${rate.toFixed(3)}`)}
          className="w-full lg:w-auto px-8 py-4 rounded-full text-white font-headline font-bold disabled:opacity-50 hover:opacity-90 transition-opacity"
          style={{ background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-container) 100%)' }}
        >
          Use in my rates
        </button>
      </div>
    </div>
  )
}
