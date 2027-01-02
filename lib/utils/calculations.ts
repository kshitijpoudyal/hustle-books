import type { ExpenseEntry, IncomeEntry, RateSnapshot, TaxYear, Trip } from '@/lib/types'
import { CAR_EXPENSE_CATEGORIES, IRS_BUSINESS_MILEAGE_RATES } from '@/lib/utils/constants'

const toCents = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

export interface RideCosts {
  gas_cost: number | null
  wear_cost: number | null
  upkeep_cost: number | null
}

// What a ride cost the car, from the rates in force on its date. Worked out once when the
// ride is saved. With no rates the cost is unknown (null), not free.
export function calcRideCosts(miles: number, snapshot: RateSnapshot | null): RideCosts {
  if (!snapshot) return { gas_cost: null, wear_cost: null, upkeep_cost: null }
  return {
    gas_cost: snapshot.mpg > 0 ? toCents((miles / snapshot.mpg) * snapshot.gas_price) : null,
    wear_cost: toCents(miles * snapshot.depreciation_per_mile),
    upkeep_cost: toCents(miles * (snapshot.upkeep_per_mile ?? 0)),
  }
}

// Everything one ride cost, tolls and parking included
export function calcRideTotal(ride: RideCosts & { tolls_parking: number }): number {
  return Number(ride.gas_cost ?? 0) + Number(ride.wear_cost ?? 0) + Number(ride.upkeep_cost ?? 0) + Number(ride.tolls_parking)
}

// Business miles from two odometer readings, or null when they don't make a ride
export function calcOdometerMiles(start: number | null, end: number | null): number | null {
  if (start == null || end == null || !(end > start)) return null
  return Math.round((end - start) * 10) / 10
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
// Reporting only — does not touch the costs saved on the ride.
export function calcIrsDeduction(
  rides: { date: string; miles: number }[]
): { total: number; lines: IrsDeductionLine[] } {
  const milesByRate = new Map<number, number>()
  for (const ride of [...rides].sort((a, b) => a.date.localeCompare(b.date))) {
    const miles = Number(ride.miles)
    if (miles <= 0) continue
    const rate = getIrsRateForDate(ride.date)
    milesByRate.set(rate, (milesByRate.get(rate) ?? 0) + miles)
  }
  const lines = [...milesByRate].map(([rate, miles]) => ({ rate, miles, deduction: miles * rate }))
  return { total: lines.reduce((sum, line) => sum + line.deduction, 0), lines }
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

// Tax amount to set aside — taxable profit × taxRate (taxRate as a percentage, e.g. 25)
export function calcTaxSetAside(taxableProfit: number, taxRate: number): number {
  return taxableProfit * (taxRate / 100)
}

// Net margin after cost of goods sold
export function calcNetMargin(income: number, cogs: number): number {
  return income - cogs
}

export interface ProfitSettings {
  taxRate: number // as percentage e.g. 25
  includeTax: boolean
  includeDepreciation: boolean
  /** First date on which rides carry the full car cost, YYYY-MM-DD */
  rideCostsFrom: string
}

export interface CarCosts {
  gas: number
  wear: number
  upkeep: number
  tolls: number
  total: number
}

type ProfitRide = Pick<Trip, 'date' | 'miles' | 'gas_cost' | 'wear_cost' | 'upkeep_cost' | 'tolls_parking'>

// The part of a ride's cost that comes off profit. Gas and upkeep count from the start date;
// before it the fill-ups and repairs themselves did, so counting both would be double.
export function calcCountedRideCosts(
  ride: ProfitRide,
  { includeDepreciation, rideCostsFrom }: Pick<ProfitSettings, 'includeDepreciation' | 'rideCostsFrom'>
): CarCosts {
  const full = ride.date >= rideCostsFrom
  const gas = full ? Number(ride.gas_cost ?? 0) : 0
  const wear = includeDepreciation ? Number(ride.wear_cost ?? 0) : 0
  const upkeep = full ? Number(ride.upkeep_cost ?? 0) : 0
  const tolls = Number(ride.tolls_parking)
  return { gas, wear, upkeep, tolls, total: gas + wear + upkeep + tolls }
}

// Gas and car repairs are records only once rides carry those costs
export function isRecordOnlyExpense(
  expense: Pick<ExpenseEntry, 'category' | 'date'>,
  rideCostsFrom: string
): boolean {
  return CAR_EXPENSE_CATEGORIES.includes(expense.category) && expense.date >= rideCostsFrom
}

export interface ProfitSummary {
  income: number
  taxableIncome: number
  /** Expenses that come off profit */
  expenses: number
  /** Gas and car repair receipts kept as records, already covered by carCosts */
  recordedOnly: number
  cogs: number
  carCosts: CarCosts
  mileage: number
  /** What the tax estimate is worked out on: taxable income after the IRS mileage rate, tolls, other expenses and goods */
  taxableProfit: number
  taxDeductions: { mileage: number; tolls: number; expenses: number; cogs: number }
  taxSetAside: number
  netProfit: number
}

// Totals and net profit for a set of entries. Every page that shows profit must use this,
// so the same entries always give the same figure. Uses costs saved on each ride only.
export function summarizeProfit(
  incomeEntries: { amount: number; is_taxable: boolean; cogs?: number | null }[],
  expenseEntries: Pick<ExpenseEntry, 'amount' | 'category' | 'date'>[],
  rides: ProfitRide[],
  settings: ProfitSettings
): ProfitSummary {
  let income = 0, taxableIncome = 0, cogs = 0
  for (const e of incomeEntries) {
    income += Number(e.amount)
    if (e.is_taxable) taxableIncome += Number(e.amount)
    cogs += Number(e.cogs ?? 0)
  }

  let expenses = 0, recordedOnly = 0, nonCarExpenses = 0
  for (const e of expenseEntries) {
    if (isRecordOnlyExpense(e, settings.rideCostsFrom)) recordedOnly += Number(e.amount)
    else expenses += Number(e.amount)
    // The IRS rate already covers gas and repairs, whichever way profit counts them
    if (!CAR_EXPENSE_CATEGORIES.includes(e.category)) nonCarExpenses += Number(e.amount)
  }

  const carCosts: CarCosts = { gas: 0, wear: 0, upkeep: 0, tolls: 0, total: 0 }
  let mileage = 0
  for (const ride of rides) {
    const c = calcCountedRideCosts(ride, settings)
    carCosts.gas += c.gas
    carCosts.wear += c.wear
    carCosts.upkeep += c.upkeep
    carCosts.tolls += c.tolls
    carCosts.total += c.total
    mileage += Number(ride.miles)
  }

  const taxDeductions = { mileage: calcIrsDeduction(rides).total, tolls: carCosts.tolls, expenses: nonCarExpenses, cogs }
  const taxableProfit = Math.max(
    0,
    taxableIncome - taxDeductions.mileage - taxDeductions.tolls - taxDeductions.expenses - taxDeductions.cogs
  )
  const taxSetAside = calcTaxSetAside(taxableProfit, settings.taxRate)
  return {
    income, taxableIncome, expenses, recordedOnly, cogs, carCosts, mileage, taxableProfit, taxDeductions, taxSetAside,
    netProfit: income - expenses - cogs - carCosts.total - (settings.includeTax ? taxSetAside : 0),
  }
}

// ── Tax filing ───────────────────────────────────────────────────────────────

type TaxIncome = Pick<IncomeEntry, 'amount' | 'is_taxable' | 'hustle_id' | 'date' | 'cogs'>
type TaxRide = ProfitRide & Pick<Trip, 'hustle_id' | 'source'>

export interface PlatformCheck {
  loggedPay: number
  /** Form 1099 minus logged pay. null until the form amount is entered. */
  payGap: number | null
  loggedMiles: number
  /** Logged miles minus the app's estimate. null until the estimate is entered. */
  mileGap: number | null
  /** Finished months of the year with no pay logged, as YYYY-MM */
  monthsWithoutPay: string[]
}

// Compares what was logged for one delivery app with the figures it sends at the end of the year
export function calcPlatformCheck(
  { year, form_1099_amount, platform_miles, platform_hustle_id }: TaxYear,
  income: TaxIncome[],
  rides: TaxRide[],
  today: string
): PlatformCheck {
  const pay = income.filter(e => e.hustle_id === platform_hustle_id)
  const loggedPay = toCents(pay.reduce((s, e) => s + Number(e.amount), 0))
  const loggedMiles = rides
    .filter(r => r.hustle_id === platform_hustle_id && r.source !== 'estimate')
    .reduce((s, r) => s + Number(r.miles), 0)
  const paidMonths = new Set(pay.map(e => e.date.slice(0, 7)))
  const monthsWithoutPay = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`)
    .filter(month => month < today.slice(0, 7) && !paidMonths.has(month))
  return {
    loggedPay,
    payGap: form_1099_amount === null ? null : toCents(Number(form_1099_amount) - loggedPay),
    loggedMiles,
    mileGap: platform_miles === null ? null : loggedMiles - Number(platform_miles),
    monthsWithoutPay,
  }
}

export interface ScheduleC {
  grossReceipts: number
  goods: number
  mileageDeduction: number
  tolls: number
  /** Standard mileage deduction plus tolls and parking */
  carAndTruck: number
  byCategory: { category: ExpenseEntry['category']; amount: number }[]
  /** Gas and repair receipts. The IRS rate covers them, so they can't be added. */
  coveredByRate: number
  profit: number
  businessMiles: number
  commutingMiles: number | null
  /** All miles driven minus business and commuting. null until both odometer readings are entered. */
  otherMiles: number | null
}

// Figures for a Schedule C that uses the IRS standard mileage rate
export function calcScheduleC(
  income: TaxIncome[],
  expenses: Pick<ExpenseEntry, 'amount' | 'category'>[],
  rides: TaxRide[],
  taxYear: TaxYear | null
): ScheduleC {
  const taxable = income.filter(e => e.is_taxable)
  const grossReceipts = taxable.reduce((s, e) => s + Number(e.amount), 0)
  const goods = taxable.reduce((s, e) => s + Number(e.cogs ?? 0), 0)
  const mileageDeduction = calcIrsDeduction(rides).total
  const tolls = rides.reduce((s, r) => s + Number(r.tolls_parking), 0)
  const totals = new Map<ExpenseEntry['category'], number>()
  for (const e of expenses) totals.set(e.category, (totals.get(e.category) ?? 0) + Number(e.amount))
  const byCategory = [...totals].filter(([c]) => !CAR_EXPENSE_CATEGORIES.includes(c)).map(([category, amount]) => ({ category, amount }))
  const carAndTruck = mileageDeduction + tolls
  const businessMiles = rides.reduce((s, r) => s + Number(r.miles), 0)
  const totalMiles = calcOdometerMiles(taxYear?.odometer_start ?? null, taxYear?.odometer_end ?? null)
  const commutingMiles = taxYear?.commuting_miles ?? null
  return {
    grossReceipts, goods, mileageDeduction, tolls, carAndTruck, byCategory,
    coveredByRate: [...totals].filter(([c]) => CAR_EXPENSE_CATEGORIES.includes(c)).reduce((s, [, amount]) => s + amount, 0),
    profit: grossReceipts - goods - carAndTruck - byCategory.reduce((s, c) => s + c.amount, 0),
    businessMiles,
    commutingMiles,
    otherMiles: totalMiles === null ? null : totalMiles - businessMiles - Number(commutingMiles ?? 0),
  }
}

export interface RateCheck {
  label: 'Gas' | 'Upkeep'
  /** Receipts ÷ every mile the car drove */
  receiptsPerMile: number
  /** What the year's rides were charged */
  ridesPerMile: number
}

// Receipts cover personal driving too, so they are spread over every mile the car drove
export function calcRateChecks(
  expenses: Pick<ExpenseEntry, 'amount' | 'category'>[],
  rides: ProfitRide[],
  totalMiles: number | null
): RateCheck[] {
  if (!totalMiles) return []
  const check = (label: RateCheck['label'], category: string, cost: 'gas_cost' | 'upkeep_cost'): RateCheck[] => {
    const receipts = expenses.filter(e => e.category === category).reduce((s, e) => s + Number(e.amount), 0)
    const costed = rides.filter(r => r[cost] !== null)
    const miles = costed.reduce((s, r) => s + Number(r.miles), 0)
    if (receipts <= 0 || miles <= 0) return []
    return [{ label, receiptsPerMile: receipts / totalMiles, ridesPerMile: costed.reduce((s, r) => s + Number(r[cost]), 0) / miles }]
  }
  return [...check('Gas', 'fuel', 'gas_cost'), ...check('Upkeep', 'maintenance', 'upkeep_cost')]
}
