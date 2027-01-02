import { TrendingUp, Wallet, ReceiptText, Building2, ShoppingBag, Car } from 'lucide-react'
import { formatCurrency, formatMileage } from '@/lib/utils/formatters'
import StatCard from '@/components/shared/stat-card'
import type { ProfitSummary } from '@/lib/utils/calculations'
import type { StatCardProps } from '@/components/shared/stat-card'

interface StatCardsProps {
  totals: ProfitSummary
  loading: boolean
  onCardClick?: (key: string) => void
}

export default function StatCards({ totals, loading, onCardClick }: StatCardsProps) {
  const { income, expenses, recordedOnly, cogs, carCosts, mileage, netProfit, taxSetAside } = totals
  const showCarCosts = mileage > 0 || carCosts.total > 0
  // An odd card out fills the row on phones
  const oddCards = (showCarCosts ? 1 : 0) + (cogs !== 0 ? 1 : 0) !== 1
  const profitPositive = netProfit >= 0

  const cards: (StatCardProps & { key: string })[] = [
    {
      key: 'net-profit',
      label: 'Net Profit',
      value: formatCurrency(netProfit),
      valueColor: profitPositive ? undefined : 'var(--expense)',
      icon: TrendingUp,
      badge: profitPositive ? undefined : { text: 'Loss', className: 'bg-[var(--error-container)] text-[var(--error)]' },
      wide: true,
      height: 'min-h-40',
    },
    {
      key: 'income',
      label: 'Income',
      value: formatCurrency(income),
      icon: Wallet,
      height: 'min-h-40',
    },
    {
      key: 'expenses',
      label: 'Expenses',
      value: formatCurrency(expenses),
      sub: recordedOnly > 0 ? `+ ${formatCurrency(recordedOnly)} gas and repairs, as records` : undefined,
      icon: ReceiptText,
      height: 'min-h-40',
    },
    ...(showCarCosts ? [{
      key: 'car-costs',
      label: 'Car Costs',
      value: formatCurrency(carCosts.total),
      sub: formatMileage(mileage),
      icon: Car,
      height: 'min-h-40',
    }] : []),
    ...(cogs !== 0 ? [{
      key: 'cogs',
      label: 'Cost of Goods',
      value: formatCurrency(cogs),
      icon: ShoppingBag,
      height: 'min-h-40',
    }] : []),
    {
      key: 'taxes',
      label: 'Estimated Taxes',
      value: formatCurrency(taxSetAside),
      icon: Building2,
      sub: 'After deductions',
      wide: oddCards,
      height: 'min-h-40',
      href: '/tax',
    },
  ]

  const lgCols: Record<number, string> = { 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4', 5: 'lg:grid-cols-5', 6: 'lg:grid-cols-6' }
  const lgColClass = lgCols[cards.length] ?? 'lg:grid-cols-4'

  return (
    <div className={`grid grid-cols-2 ${lgColClass} gap-4 lg:gap-6`}>
      {cards.map(({ key, ...card }) => (
        <StatCard
          key={key}
          {...(onCardClick ? { ...card, href: undefined, onClick: () => onCardClick(key) } : card)}
          loading={loading}
        />
      ))}
    </div>
  )
}
