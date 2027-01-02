'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import { fetchDashboardRaw } from '@/lib/data/dashboard'
import { calcCountedRideCosts, calcIrsDeduction, isRecordOnlyExpense, summarizeProfit } from '@/lib/utils/calculations'
import { DEFAULT_TAX_RATE } from '@/lib/utils/constants'
import { localDateStr as fmt } from '@/lib/utils/dates'
import { daysSince } from '@/lib/utils/formatters'
import { getCached, setCached } from '@/lib/utils/query-cache'
import { useUserSettings } from '@/lib/context/user-settings-context'
import type { IrsDeductionLine, ProfitSettings, ProfitSummary } from '@/lib/utils/calculations'
import type { RateSnapshot, Hustle, IncomeEntry, ExpenseEntry, Trip, TransactionEntry } from '@/lib/types'
import type { DashboardRaw } from '@/lib/data/dashboard'

export type Period = 'today' | 'week' | 'month' | 'year' | 'all'

export const PERIOD_LABELS: Record<Period, string> = {
  today: 'Today',
  week: 'This Week',
  month: 'This Month',
  year: 'This Year',
  all: 'All Time',
}

export interface WeeklyBar {
  label: string
  income: number
  /** Expenses plus what the rides cost */
  expenses: number
}

export interface HustleStat {
  hustle: Hustle
  income: number
  expenses: number
  carCosts: number
  profit: number
}

export interface DashboardData {
  totals: ProfitSummary
  /** Everything in the period */
  income: IncomeEntry[]
  expenses: ExpenseEntry[]
  rides: Trip[]
  /** Mileage deduction at the published IRS rate for each trip's date */
  irsDeduction: { total: number; lines: IrsDeductionLine[] }
  activeSnapshot: RateSnapshot | null
  snapshotDaysOld: number
  weeklyBars: WeeklyBar[]
  hustleStats: HustleStat[]
  recentActivity: TransactionEntry[]
  loading: boolean
  error: string | null
  refresh: () => void
}

function getPeriodRange(period: Period): { start: string; end: string } {
  const today = new Date()
  const todayStr = fmt(today)
  if (period === 'today') {
    return { start: todayStr, end: todayStr }
  }
  if (period === 'week') {
    const day = today.getDay()
    const diff = day === 0 ? 6 : day - 1
    const monday = new Date(today)
    monday.setDate(today.getDate() - diff)
    return { start: fmt(monday), end: todayStr }
  }
  if (period === 'month') {
    return { start: fmt(new Date(today.getFullYear(), today.getMonth(), 1)), end: todayStr }
  }
  if (period === 'year') {
    return { start: fmt(new Date(today.getFullYear(), 0, 1)), end: todayStr }
  }
  return { start: '2000-01-01', end: todayStr }
}

function getChartBars(period: Period, raw: Pick<DashboardRaw, 'allIncome' | 'allExpenses' | 'allRides'>, settings: ProfitSettings): WeeklyBar[] {
  const today = new Date()
  const bar = (label: string, from: Date, to: Date): WeeklyBar => {
    const start = fmt(from), end = fmt(to)
    const inBar = (r: { date: string }) => r.date >= start && r.date <= end
    return {
      label,
      income: raw.allIncome.filter(inBar).reduce((s, r) => s + Number(r.amount), 0),
      expenses:
        raw.allExpenses.filter(r => inBar(r) && !isRecordOnlyExpense(r, settings.rideCostsFrom)).reduce((s, r) => s + Number(r.amount), 0) +
        raw.allRides.filter(inBar).reduce((s, r) => s + calcCountedRideCosts(r, settings).total, 0),
    }
  }
  const dayLabel = (d: Date) => d.toLocaleString('en-US', { weekday: 'short' }).slice(0, 3).toUpperCase()
  const monthBar = (year: number, month: number) => {
    const start = new Date(year, month, 1)
    return bar(start.toLocaleString('en-US', { month: 'short' }).toUpperCase(), start, new Date(year, month + 1, 0))
  }

  if (period === 'today') {
    // Last 7 days — today labeled "TODAY" for context
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today)
      d.setDate(today.getDate() - 6 + i)
      return bar(i === 6 ? 'TODAY' : dayLabel(d), d, d)
    })
  }

  if (period === 'week') {
    const day = today.getDay()
    const monday = new Date(today)
    monday.setDate(today.getDate() - (day === 0 ? 6 : day - 1))
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday)
      d.setDate(monday.getDate() + i)
      return bar(dayLabel(d), d, d)
    })
  }

  if (period === 'month') {
    const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0)
    const bars: WeeklyBar[] = []
    for (let day = 1; day <= lastDay.getDate(); day += 7) {
      const weekStart = new Date(today.getFullYear(), today.getMonth(), day)
      const weekEnd = new Date(today.getFullYear(), today.getMonth(), Math.min(day + 6, lastDay.getDate()))
      bars.push(bar(String(day), weekStart, weekEnd))
    }
    return bars
  }

  // all: last 12 rolling months. year: Jan–Dec of the current year.
  return Array.from({ length: 12 }, (_, i) =>
    period === 'all' ? monthBar(today.getFullYear(), today.getMonth() - 11 + i) : monthBar(today.getFullYear(), i)
  )
}

interface RawState extends DashboardRaw {
  loading: boolean
  error: string | null
}

export function useDashboard(period: Period = 'month', customRange?: { start: string; end: string }): DashboardData {
  const { includeDeprInProfit, includeTaxInProfit, rideCostsFrom } = useUserSettings()

  const CACHE_KEY = 'dashboard:raw'
  const seed = getCached<RawState>(CACHE_KEY)

  const [raw, setRaw] = useState<RawState>(seed ?? {
    allIncome: [],
    allExpenses: [],
    allRides: [],
    hustles: [],
    activeSnapshot: null,
    recentActivity: [],
    loading: true,
    error: null,
  })

  const load = useCallback(async () => {
    try {
      const data = await fetchDashboardRaw()
      const next: RawState = { ...data, loading: false, error: null }
      setCached(CACHE_KEY, next)
      setRaw(next)
    } catch (err) {
      setRaw(prev => ({ ...prev, loading: false, error: err instanceof Error ? err.message : 'Failed to load dashboard' }))
    }
  }, [])

  useEffect(() => { load() }, [load])

  const taxRate = raw.activeSnapshot?.tax_rate ?? DEFAULT_TAX_RATE
  const snapshotDaysOld = raw.activeSnapshot ? daysSince(raw.activeSnapshot.effective_date) : 0

  const { start, end } = useMemo(
    () => customRange ?? getPeriodRange(period),
    [period, customRange?.start, customRange?.end] // eslint-disable-line react-hooks/exhaustive-deps
  )

  const filteredIncome = useMemo(
    () => raw.allIncome.filter(r => r.date >= start && r.date <= end),
    [raw.allIncome, start, end]
  )
  const filteredExpenses = useMemo(
    () => raw.allExpenses.filter(r => r.date >= start && r.date <= end),
    [raw.allExpenses, start, end]
  )

  const rides = useMemo(
    () => raw.allRides.filter(r => r.date >= start && r.date <= end),
    [raw.allRides, start, end]
  )

  const profitSettings = useMemo(
    () => ({ taxRate, includeTax: includeTaxInProfit, includeDepreciation: includeDeprInProfit, rideCostsFrom }),
    [taxRate, includeTaxInProfit, includeDeprInProfit, rideCostsFrom]
  )
  const totals = useMemo(
    () => summarizeProfit(filteredIncome, filteredExpenses, rides, profitSettings),
    [filteredIncome, filteredExpenses, rides, profitSettings]
  )
  const irsDeduction = useMemo(() => calcIrsDeduction(rides), [rides])

  const weeklyBars = useMemo(
    () => getChartBars(period, raw, profitSettings),
    [period, raw, profitSettings]
  )

  const hustleStats = useMemo((): HustleStat[] =>
    raw.hustles.map(hustle => {
      const hustleIncome = filteredIncome.filter(r => r.hustle_id === hustle.id)
      const hustleExpenses = filteredExpenses.filter(r => r.hustle_id === hustle.id)
      const hustleRides = rides.filter(r => r.hustle_id === hustle.id)
      const { income, expenses, carCosts, netProfit } = summarizeProfit(hustleIncome, hustleExpenses, hustleRides, profitSettings)
      return { hustle, income, expenses, carCosts: carCosts.total, profit: netProfit }
    }),
    [raw.hustles, filteredIncome, filteredExpenses, rides, profitSettings]
  )

  return {
    totals,
    income: filteredIncome,
    expenses: filteredExpenses,
    rides,
    irsDeduction,
    activeSnapshot: raw.activeSnapshot,
    snapshotDaysOld,
    weeklyBars,
    hustleStats,
    recentActivity: raw.recentActivity,
    loading: raw.loading,
    error: raw.error,
    refresh: load,
  }
}
