import { RateSnapshot } from '@/lib/types'
import { IRS_BUSINESS_MILEAGE_RATES } from '@/lib/utils/constants'

// Fuel cost per trip — ALWAYS uses snapshot rates, never "current" rates
// when saving/updating an income entry with the actual mileage method (gas price × miles ÷ MPG). This bakes fuel_cost_at_log into the DB row.
export function calcFuelCost(mileage: number, snapshot: RateSnapshot): number {
  return (mileage / snapshot.mpg) * snapshot.gas_price
}

// IRS standard method — uses snapshot's IRS rate
//  when saving/updating an income entry with the irs mileage method. Bakes fuel_cost_at_log = mileage × irs_rate permanently into the DB row.
export function calcMileageDeduction(mileage: number, snapshot: RateSnapshot): number {
  return mileage * snapshot.irs_rate
}

// Published IRS rate in force on a YYYY-MM-DD date. Dates before the first listed rate use the first.
export function getIrsRateForDate(date: string): number {
  const match = IRS_BUSINESS_MILEAGE_RATES.findLast(r => r.from <= date)
  return (match ?? IRS_BUSINESS_MILEAGE_RATES[0]).rate
}

export interface IrsDeductionLine {
  rate: number
  miles: number
  deduction: number
}

// Tax-return mileage deduction: each trip uses the published IRS rate for its own date.
// Grouped by rate (oldest first) because a period can span a rate change, e.g. July 1, 2026.
// Reporting only — does not touch the baked-in fuel_cost_at_log.
export function calcIrsDeduction(
  entries: { date: string; mileage: number | null }[]
): { total: number; lines: IrsDeductionLine[] } {
  const milesByRate = new Map<number, number>()
  for (const entry of [...entries].sort((a, b) => a.date.localeCompare(b.date))) {
    const miles = Number(entry.mileage ?? 0)
    if (miles <= 0) continue
    const rate = getIrsRateForDate(entry.date)
    milesByRate.set(rate, (milesByRate.get(rate) ?? 0) + miles)
  }
  const lines = [...milesByRate].map(([rate, miles]) => ({ rate, miles, deduction: miles * rate }))
  return { total: lines.reduce((sum, line) => sum + line.deduction, 0), lines }
}

// Determine which method to use based on user preference
export function calcMileageCost(
  mileage: number,
  snapshot: RateSnapshot,
  method: 'actual' | 'irs'
): number {
  if (method === 'irs') return calcMileageDeduction(mileage, snapshot)
  return calcFuelCost(mileage, snapshot)
}

// Depreciation cost per trip — uses snapshot's depreciation_per_mile
export function calcDepreciationCost(mileage: number, snapshot: RateSnapshot): number {
  return mileage * snapshot.depreciation_per_mile
}

// Total mileage-related cost (fuel + depreciation)
export function calcTotalMileageCost(
  mileage: number,
  snapshot: RateSnapshot,
  method: 'actual' | 'irs'
): { fuelCost: number; depreciationCost: number; total: number } {
  const fuelCost = calcMileageCost(mileage, snapshot, method)
  const depreciationCost = calcDepreciationCost(mileage, snapshot)
  return { fuelCost, depreciationCost, total: fuelCost + depreciationCost }
}

// Mileage preview total shown in the log form.
// Depreciation is only added when the rate has been configured (> 0).
export function calcMileagePreviewTotal(fuelCost: number, deprCost: number, depreciationPerMile: number): number {
  return fuelCost + (depreciationPerMile > 0 ? deprCost : 0)
}

// Depreciation helper calculator (used in Settings page)
// Straight-line: (purchase - salvage) / totalMiles
export function calcDepreciationPerMile(
  purchasePrice: number,
  salvageValue: number,
  expectedTotalMiles: number
): number {
  if (expectedTotalMiles <= 0) return 0
  return Math.max(0, (purchasePrice - salvageValue) / expectedTotalMiles)
}

// Tax amount to set aside — taxableIncome × taxRate (taxRate as a percentage, e.g. 25)
export function calcTaxSetAside(taxableIncome: number, taxRate: number): number {
  return taxableIncome * (taxRate / 100)
}

// Net margin after cost of goods sold
export function calcNetMargin(income: number, cogs: number): number {
  return income - cogs
}

// Net profit — uses snapshot tax rate for the period
// taxableIncome defaults to totalIncome when not provided (all income taxable)
// totalDepreciation is the sum of depreciation_cost_at_log (vehicle wear, baked in at log time)
export function calcNetProfit(
  totalIncome: number,
  totalExpenses: number,
  taxRate: number, // as percentage e.g. 25
  totalCogs: number = 0,
  taxableIncome?: number,
  totalDepreciation: number = 0
): number {
  const taxSetAside = calcTaxSetAside(taxableIncome ?? totalIncome, taxRate)
  return totalIncome - totalExpenses - taxSetAside - totalCogs - totalDepreciation
}

// Per-entry profit — income minus tax setaside only.
// Fuel and depreciation are tracked via expense records and mileage metadata
// respectively; they are NOT deducted here to avoid double-counting with
// actual fuel expense entries the user may log separately.
export function calcEntryProfit(
  incomeAmount: number,
  taxRate: number // as percentage e.g. 25
): number {
  return incomeAmount - calcTaxSetAside(incomeAmount, taxRate)
}

export interface ProfitSettings {
  taxRate: number // as percentage e.g. 25
  includeTax: boolean
  includeDepreciation: boolean
}

export interface ProfitSummary {
  income: number
  taxableIncome: number
  expenses: number
  cogs: number
  depreciation: number
  mileage: number
  taxSetAside: number
  netProfit: number
}

// Totals and net profit for a set of entries. Every page that shows profit must use this,
// so the same entries always give the same figure. Reads baked-in depreciation only.
export function summarizeProfit(
  incomeEntries: { amount: number; is_taxable: boolean; cogs?: number | null; depreciation_cost_at_log?: number | null; mileage?: number | null }[],
  expenseEntries: { amount: number }[],
  { taxRate, includeTax, includeDepreciation }: ProfitSettings
): ProfitSummary {
  let income = 0, taxableIncome = 0, cogs = 0, depreciation = 0, mileage = 0
  for (const e of incomeEntries) {
    income += Number(e.amount)
    if (e.is_taxable) taxableIncome += Number(e.amount)
    cogs += Number(e.cogs ?? 0)
    depreciation += Number(e.depreciation_cost_at_log ?? 0)
    mileage += Number(e.mileage ?? 0)
  }
  const expenses = expenseEntries.reduce((s, e) => s + Number(e.amount), 0)
  return {
    income, taxableIncome, expenses, cogs, depreciation, mileage,
    taxSetAside: calcTaxSetAside(taxableIncome, taxRate),
    netProfit: calcNetProfit(income, expenses, includeTax ? taxRate : 0, cogs, taxableIncome, includeDepreciation ? depreciation : 0),
  }
}
