import Link from 'next/link'
import { localDateStr } from '@/lib/utils/dates'
import { formatCurrency, formatDate } from '@/lib/utils/formatters'
import type { ExpenseEntry, IncomeEntry } from '@/lib/types'

/** True when an entry is dated the day after it was saved, which the old evening date bug caused. */
export function isDatedNextDay(entry: { date: string; created_at: string }): boolean {
  const next = new Date(entry.created_at)
  next.setDate(next.getDate() + 1)
  return entry.date === localDateStr(next)
}

/** Lists entries that may be a day late. It changes nothing: the user decides. */
export default function LateDatesCard({ entries }: { entries: (IncomeEntry | ExpenseEntry)[] }) {
  const late = entries.filter(isDatedNextDay).sort((a, b) => b.date.localeCompare(a.date))
  if (late.length === 0) return null
  return (
    <section className="bg-[var(--surface-container-low)] squircle p-6 lg:p-8">
      <h3 className="font-headline font-bold text-xl text-[var(--primary)]">
        {late.length === 1 ? 'One entry may be' : `${late.length} entries may be`} a day late
      </h3>
      <p className="text-sm text-[var(--on-surface-variant)] mt-1 leading-relaxed">
        The Log page used to fill in tomorrow&apos;s date in the evening. These are dated the day after you saved them. Open one to fix it.
      </p>
      <ul className="mt-5 space-y-2 max-h-96 overflow-y-auto">
        {late.map(e => (
          <li key={e.id}>
            <Link href={`/log/${e.id}`} className="flex items-center justify-between gap-4 rounded-full px-5 min-h-12 bg-[var(--surface-container)]">
              <span className="text-sm text-[var(--on-surface)] truncate">{e.description ?? e.hustle?.name ?? 'Entry'}</span>
              <span className="font-label text-sm text-[var(--on-surface-variant)] flex-shrink-0">{formatDate(e.date, 'short')} · {formatCurrency(Number(e.amount))}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
