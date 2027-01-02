import type { IncomeEntry, Trip } from '@/lib/types'

/** The ride saved on an income entry from before rides had their own table, or null. */
export function oldRide(entry: IncomeEntry): Trip | null {
  if (entry.trip_id || !(Number(entry.mileage) > 0)) return null
  return {
    id: entry.id,
    user_id: entry.user_id,
    hustle_id: entry.hustle_id,
    date: entry.date,
    miles: Number(entry.mileage),
    odometer_start: null,
    odometer_end: null,
    tolls_parking: 0,
    purpose: entry.description,
    source: 'copied',
    gas_cost: entry.fuel_cost_at_log,
    wear_cost: entry.depreciation_cost_at_log,
    upkeep_cost: null,
    rate_snapshot_id: entry.rate_snapshot_id,
    created_at: entry.created_at,
    updated_at: entry.updated_at,
    hustle: entry.hustle,
  }
}

/** Every ride: the trips, plus any still saved on an income entry. Use this wherever miles or ride costs are totalled. */
export function withOldRides(trips: Trip[], income: IncomeEntry[]): Trip[] {
  const known = new Set(trips.map(t => t.id))
  return [...trips, ...income.flatMap(e => oldRide(e) ?? []).filter(r => !known.has(r.id))]
}

export type IncomeWithRide = IncomeEntry & { entry_type: 'income'; trip: Trip | null }
export type UnpaidRide = Trip & { entry_type: 'trip' }

/** Income entries with their ride attached, and the rides no payment points to. */
export function pairRides(income: IncomeEntry[], trips: Trip[]): { paid: IncomeWithRide[]; unpaid: UnpaidRide[] } {
  const byId = new Map(trips.map(t => [t.id, t]))
  const linked = new Set<string>()
  const paid = income.map(e => {
    if (e.trip_id) linked.add(e.trip_id)
    return { ...e, entry_type: 'income' as const, trip: (e.trip_id && byId.get(e.trip_id)) || oldRide(e) }
  })
  return { paid, unpaid: trips.filter(t => !linked.has(t.id)).map(t => ({ ...t, entry_type: 'trip' as const })) }
}
