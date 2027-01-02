import { TrendingUp, TrendingDown, ArrowUp, ArrowDown, Clock, ReceiptText, Building2, Route, ShoppingBag } from 'lucide-react'
import { formatCurrency, formatMileage } from '@/lib/utils/formatters'
import StatCard from '@/components/shared/stat-card'
import type { StatCardProps } from '@/components/shared/stat-card'

interface StatCardsProps {
  totalIncome: number
  totalExpenses: number
  totalCogs: number
  netProfit: number
  taxSetAside: number
  totalMileage: number
  totalDepreciation: number
  loading: boolean
  periodLabel: string
  onCardClick?: (key: string) => void
}

export default function StatCards({
  totalIncome,
  totalExpenses,
  totalCogs,
  netProfit,
  taxSetAside,
  totalMileage,
  totalDepreciation,
  loading,
  periodLabel,
  onCardClick,
}: StatCardsProps) {
  const profitPositive = netProfit >= 0

  const cards: (StatCardProps & { key: string })[] = [
    {
      key: 'net-profit',
      label: 'Net Profit',
      value: formatCurrency(netProfit),
      valueColor: profitPositive ? undefined : 'var(--expense)',
      icon: TrendingUp,
      badge: {
        text: profitPositive ? periodLabel : 'Loss',
        className: profitPositive
          ? 'bg-[var(--secondary-container)] text-[var(--on-secondary-container)]'
          : 'bg-[var(--error-container)] text-[var(--error)]',
      },
      trendIcon: profitPositive ? TrendingUp : TrendingDown,
      trendColor: profitPositive ? 'var(--secondary)' : 'var(--expense)',
      trendText: periodLabel,
      wide: true,
      height: 'h-44',
    },
    {
      key: 'income',
      label: 'Income',
      value: formatCurrency(totalIncome),
      icon: TrendingUp,
      badge: { text: periodLabel, className: 'bg-[var(--surface-container-high)] text-[var(--on-surface-variant)]' },
      trendIcon: ArrowUp,
      trendColor: 'var(--secondary)',
      trendText: periodLabel,
      height: 'h-44',
    },
    {
      key: 'expenses',
      label: 'Expenses',
      value: formatCurrency(totalExpenses),
      icon: ReceiptText,
      badge: { text: periodLabel, className: 'bg-[var(--error-container)] text-[var(--error)]' },
      trendIcon: ArrowDown,
      trendColor: 'var(--expense)',
      trendText: periodLabel,
      height: 'h-44',
    },
    ...(totalCogs !== 0 ? [{
      key: 'cogs',
      label: 'Cost of Goods',
      value: formatCurrency(totalCogs),
      icon: ShoppingBag,
      badge: { text: periodLabel, className: 'bg-[var(--error-container)] text-[var(--error)]' },
      trendIcon: ShoppingBag,
      trendColor: 'var(--expense)',
      trendText: periodLabel,
      height: 'h-44',
    }] : []),
    {
      key: 'taxes',
      label: 'Estimated Taxes',
      value: formatCurrency(taxSetAside),
      icon: Building2,
      badge: { text: periodLabel, className: 'bg-[var(--tertiary-fixed)] text-[var(--tertiary-container)]' },
      trendIcon: Clock,
      trendColor: 'var(--on-surface-variant)',
      trendText: 'Before deductions',
      height: 'h-44',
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
