import { createClient } from '@/lib/supabase/client'
import { fetchTrips } from '@/lib/data/trips'
import { localDateStr } from '@/lib/utils/dates'
import { pairRides, withOldRides } from '@/lib/utils/rides'
import type { RateSnapshot, Hustle, IncomeEntry, ExpenseEntry, TransactionEntry, Trip } from '@/lib/types'

export interface DashboardRaw {
  allIncome: IncomeEntry[]
  allExpenses: ExpenseEntry[]
  allRides: Trip[]
  hustles: Hustle[]
  activeSnapshot: RateSnapshot | null
  recentActivity: TransactionEntry[]
}

const WITH_HUSTLE = '*, hustle:hustles(id, name, color, icon, category)'

export async function fetchDashboardRaw(): Promise<DashboardRaw> {
  const supabase = createClient()

  const [incomeRes, expensesRes, trips, hustlesRes, snapshotRes] = await Promise.all([
    supabase.from('income').select(WITH_HUSTLE),
    supabase.from('expenses').select(WITH_HUSTLE),
    fetchTrips(),
    supabase.from('hustles').select('*').eq('is_active', true).order('created_at', { ascending: true }),
    supabase.from('rate_snapshots').select('*').lte('effective_date', localDateStr()).order('effective_date', { ascending: false }).limit(1).maybeSingle(),
  ])

  const allIncome = (incomeRes.data ?? []) as IncomeEntry[]
  const allExpenses = (expensesRes.data ?? []) as ExpenseEntry[]
  const { paid, unpaid } = pairRides(allIncome, trips)
  const recentActivity: TransactionEntry[] = [...paid, ...unpaid, ...allExpenses.map(e => ({ ...e, entry_type: 'expense' as const }))]
    .sort((a, b) => b.date !== a.date ? b.date.localeCompare(a.date) : b.created_at.localeCompare(a.created_at))
    .slice(0, 5)

  return {
    allIncome,
    allExpenses,
    allRides: withOldRides(trips, allIncome),
    hustles: (hustlesRes.data ?? []) as Hustle[],
    activeSnapshot: snapshotRes.data ?? null,
    recentActivity,
  }
}
