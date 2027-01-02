import { getIrsRateForDate } from '@/lib/utils/calculations'
import { localDateStr } from '@/lib/utils/dates'
import type { Trip } from '@/lib/types'

/** Quotes a cell, and stops a spreadsheet from running text that starts like a formula. */
function cell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'number') return String(value)
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return `"${safe.replace(/"/g, '""')}"`
}

const SOURCE = { logged: 'Logged', copied: 'Logged', estimate: "App's yearly estimate" } as const

/** A mileage log for a tax preparer: one line per ride, oldest first. */
export function mileageCsv(rides: Trip[]): string {
  const header = ['Date', 'Hustle', 'Purpose', 'Miles', 'Odometer start', 'Odometer end', 'IRS rate', 'Deduction', 'Tolls and parking', 'Source', 'Entered on']
  const num = (v: number | null) => (v === null ? null : Number(v))
  const lines = [...rides].sort((a, b) => a.date.localeCompare(b.date)).map(r => {
    const rate = getIrsRateForDate(r.date)
    return [
      r.date, r.hustle?.name ?? '', r.purpose, Number(r.miles), num(r.odometer_start), num(r.odometer_end),
      rate, Number((Number(r.miles) * rate).toFixed(2)), Number(r.tolls_parking), SOURCE[r.source], localDateStr(new Date(r.created_at)),
    ].map(cell).join(',')
  })
  return [header.map(cell).join(','), ...lines].join('\r\n')
}

export function downloadCsv(name: string, csv: string): void {
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}
