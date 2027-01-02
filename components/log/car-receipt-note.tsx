import { isRecordOnlyExpense } from '@/lib/utils/calculations'
import { CAR_EXPENSE_CATEGORIES } from '@/lib/utils/constants'
import { formatDate } from '@/lib/utils/formatters'

/** Says whether a gas or car repair receipt comes off profit. */
export default function CarReceiptNote({ category, date, rideCostsFrom }: { category: string; date: string; rideCostsFrom: string }) {
  if (!CAR_EXPENSE_CATEGORIES.includes(category)) return null
  const recordOnly = isRecordOnlyExpense({ category: category as 'fuel', date }, rideCostsFrom)
  return (
    <p className="mt-3 text-xs leading-relaxed text-[var(--on-surface-variant)]">
      {recordOnly
        ? `Saved as a record. Your rides already include ${category === 'fuel' ? 'gas' : 'upkeep'}, so this won't lower profit again.`
        : `This lowers profit, because it's dated before ${formatDate(rideCostsFrom)}, when rides started carrying car costs.`}
      {category === 'maintenance' && ' For a repair that isn’t the car, choose Other.'}
    </p>
  )
}
