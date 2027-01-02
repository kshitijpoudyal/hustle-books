import { fetchIncome, fetchIncomeEntry, saveIncome, updateIncome, deleteIncome } from '@/lib/data/income'
import { fetchTrip, saveTrip, deleteTrip, countTripPayments } from '@/lib/data/trips'
import { fetchRateSnapshots } from '@/lib/data/rates'
import { getAuthUserId } from '@/lib/data/auth'
import { removeReceipt, removeReplacedReceipt } from '@/lib/services/receipts'
import { resolveSnapshot } from '@/lib/utils/rate-resolver'
import { calcRideCosts } from '@/lib/utils/calculations'
import { oldRide } from '@/lib/utils/rides'
import type { RideCosts } from '@/lib/utils/calculations'
import type { IncomeEntry, Trip } from '@/lib/types'
import type { IncomeFilters } from '@/lib/data/income'

export type { IncomeFilters }

type Result = { ok: true } | { ok: false; error: string }

const SIGNED_OUT = "You've been signed out. Sign in again."

export async function getIncome(filters?: IncomeFilters): Promise<IncomeEntry[]> {
  return fetchIncome(filters)
}

export interface RideInput {
  miles: number
  odometer_start: number | null
  odometer_end: number | null
  tolls_parking: number
}

/** What the Log and edit forms hold: a payment, a ride, or both. */
export interface EntryInput {
  hustle_id: string
  date: string
  description: string | null
  /** null for a ride that paid nothing */
  payment: { amount: number; cogs: number | null; is_taxable: boolean; receipt_image_url: string | null } | null
  ride: RideInput | null
}

export interface Entry {
  income: IncomeEntry | null
  trip: Trip | null
}

/** Finds an entry by the id in its link, which is the payment's or, for an unpaid ride, the ride's. */
export async function getEntry(id: string): Promise<Entry | null> {
  const income = await fetchIncomeEntry(id)
  if (income) {
    const linked = income.trip_id ? await fetchTrip(income.trip_id) : null
    // Saving without the ride we failed to load would make a second one
    if (income.trip_id && !linked) return null
    return { income, trip: linked ?? oldRide(income) }
  }
  const trip = await fetchTrip(id)
  return trip ? { income: null, trip } : null
}

/** Costs from the rates in force on the ride's date, worked out once when it is saved. */
async function costRide(miles: number, date: string): Promise<RideCosts & { rate_snapshot_id: string | null }> {
  const snapshot = resolveSnapshot(await fetchRateSnapshots(), date)
  return { ...calcRideCosts(miles, snapshot), rate_snapshot_id: snapshot?.id ?? null }
}

/**
 * Saved costs never change on their own. They are worked out again only when the miles or the
 * date changed: with the ride's own rates for new miles, or with the new date's rates.
 */
async function recostRide(ride: RideInput, date: string, before: Trip): Promise<RideCosts & { rate_snapshot_id: string | null }> {
  if (ride.miles === Number(before.miles) && date === before.date) {
    const { gas_cost, wear_cost, upkeep_cost, rate_snapshot_id } = before
    return { gas_cost, wear_cost, upkeep_cost, rate_snapshot_id }
  }
  if (date === before.date && before.rate_snapshot_id) {
    const own = (await fetchRateSnapshots()).find(s => s.id === before.rate_snapshot_id)
    if (own) return { ...calcRideCosts(ride.miles, own), rate_snapshot_id: own.id }
  }
  return costRide(ride.miles, date)
}

// Empties the old mileage columns too, or the ride would come back from them
function clearedRide(income: IncomeEntry) {
  return { mileage: null, fuel_cost_at_log: null, depreciation_cost_at_log: null, ...(income.trip_id && { trip_id: null }) }
}

/** `ids` are made by the form, so pressing Save again after a failure updates the same rows. */
export async function createEntry(data: EntryInput, ids: { income: string; trip: string }): Promise<Result> {
  const userId = await getAuthUserId()
  if (!userId) return { ok: false, error: SIGNED_OUT }
  const { payment, ride, ...shared } = data

  if (ride) {
    const error = await saveTrip({
      id: ids.trip, user_id: userId, hustle_id: shared.hustle_id, date: shared.date, purpose: shared.description,
      source: 'logged', ...ride, ...await costRide(ride.miles, shared.date),
    })
    if (error) return { ok: false, error }
  }
  if (payment) {
    const error = await saveIncome({ id: ids.income, user_id: userId, ...shared, ...payment, ...(ride && { trip_id: ids.trip }) })
    if (error) {
      if (ride) await deleteTrip(ids.trip) // don't leave half an entry behind
      return { ok: false, error }
    }
  }
  return { ok: true }
}

export async function editEntry(before: Entry, data: EntryInput, newIncomeId: string): Promise<Result> {
  const userId = await getAuthUserId()
  if (!userId) return { ok: false, error: SIGNED_OUT }
  const { payment, ride, ...shared } = data
  const { income, trip } = before
  // An entry from before the trips table keeps its id for the ride, as the database copy does
  const tripId = trip?.id ?? income?.id ?? crypto.randomUUID()

  if (ride) {
    const error = await saveTrip({
      id: tripId, user_id: userId, hustle_id: shared.hustle_id, date: shared.date, purpose: shared.description,
      source: trip?.source ?? 'logged', ...ride,
      ...(trip ? await recostRide(ride, shared.date, trip) : await costRide(ride.miles, shared.date)),
    })
    if (error) return { ok: false, error }
  }

  if (payment) {
    const link = ride ? { trip_id: tripId } : {}
    const error = income
      ? await updateIncome(income.id, { ...shared, ...payment, ...link, ...(trip && !ride && clearedRide(income)) })
      : await saveIncome({ id: newIncomeId, user_id: userId, ...shared, ...payment, ...link })
    if (error) return { ok: false, error }
    await removeReplacedReceipt(income?.receipt_image_url, payment.receipt_image_url)
  }

  if (trip && !ride && (income?.trip_id || !income)) {
    const error = await deleteUnlinkedTrip(trip.id)
    if (error) return { ok: false, error }
  }
  return { ok: true }
}

/** Deletes a ride unless another payment still points to it. */
async function deleteUnlinkedTrip(id: string): Promise<string | null> {
  const payments = await countTripPayments(id)
  if (payments === null) return "Couldn't delete the ride. Check your connection and try again."
  return payments > 0 ? null : deleteTrip(id)
}
/** Deletes a payment and the ride it came from. */
export async function removeIncome(id: string): Promise<Result> {
  const entry = await fetchIncomeEntry(id)
  const { error, receipt } = await deleteIncome(id)
  if (error) return { ok: false, error }
  await removeReceipt(receipt)
  if (entry?.trip_id && await deleteUnlinkedTrip(entry.trip_id)) {
    return { ok: false, error: "The payment was deleted but its ride wasn't. Delete the ride from History." }
  }
  return { ok: true }
}

/** Deletes a ride that no payment points to. */
export async function removeTrip(id: string): Promise<Result> {
  const error = await deleteTrip(id)
  return error ? { ok: false, error } : { ok: true }
}

/** Saves a delivery app's yearly miles as one ride, for a year with no rides logged. */
export async function saveMilesEstimate(year: number, hustleId: string, miles: number, id: string): Promise<Result> {
  const userId = await getAuthUserId()
  if (!userId) return { ok: false, error: SIGNED_OUT }
  const date = `${year}-01-01`
  const error = await saveTrip({
    id, user_id: userId, hustle_id: hustleId, date, miles, odometer_start: null, odometer_end: null, tolls_parking: 0,
    purpose: `${year} miles estimated by the delivery app`, source: 'estimate', ...await costRide(miles, date),
  })
  return error ? { ok: false, error } : { ok: true }
}
