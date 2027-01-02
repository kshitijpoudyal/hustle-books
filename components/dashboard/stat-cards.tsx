import { TrendingUp, Wallet, ReceiptText, Building2, ShoppingBag } from 'lucide-react'
import { formatCurrency } from '@/lib/utils/formatters'
import StatCard from '@/components/shared/stat-card'
import type { StatCardProps } from '@/components/shared/stat-card'

interface StatCardsProps {
  totalIncome: number
  totalExpenses: number
  totalCogs: number
  netProfit: number
  taxSetAside: number
  loading: boolean
  onCardClick?: (key: string) => void
}

export default function StatCards({
  totalIncome,
  totalExpenses,
  totalCogs,
  netProfit,
  taxSetAside,
  loading,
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
      badge: profitPositive ? undefined : { text: 'Loss', className: 'bg-[var(--error-container)] text-[var(--error)]' },
      wide: true,
      height: 'min-h-40',
    },
    {
      key: 'income',
      label: 'Income',
      value: formatCurrency(totalIncome),
      icon: Wallet,
      height: 'min-h-40',
    },
    {
      key: 'expenses',
      label: 'Expenses',
      value: formatCurrency(totalExpenses),
      icon: ReceiptText,
      height: 'min-h-40',
    },
    ...(totalCogs !== 0 ? [{
      key: 'cogs',
      label: 'Cost of Goods',
      value: formatCurrency(totalCogs),
      icon: ShoppingBag,
      height: 'min-h-40',
    }] : []),
    {
      key: 'taxes',
      label: 'Estimated Taxes',
      value: formatCurrency(taxSetAside),
      icon: Building2,
      sub: 'Before deductions',
      // Fills the row on phones when there is no cost of goods card beside it
      wide: totalCogs === 0,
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
