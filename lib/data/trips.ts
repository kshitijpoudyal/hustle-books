import { saveErrorMessage } from '@/lib/utils/errors'
import { createClient } from '@/lib/supabase/client'
import type { Trip } from '@/lib/types'

export interface TripFilters {
  hustle_id?: string
  date_from?: string
  date_to?: string
}

export type TripPayload = Omit<Trip, 'created_at' | 'updated_at' | 'hustle'>

const WITH_HUSTLE = '*, hustle:hustles(id, name, color, icon, category)'

export async function fetchTrips(filters?: TripFilters): Promise<Trip[]> {
  const supabase = createClient()
  let query = supabase
    .from('trips')
    .select(WITH_HUSTLE)
    .order('date', { ascending: false })
    .order('created_at', { ascending: false })

  if (filters?.hustle_id) query = query.eq('hustle_id', filters.hustle_id)
  if (filters?.date_from) query = query.gte('date', filters.date_from)
  if (filters?.date_to) query = query.lte('date', filters.date_to)

  const { data } = await query
  return (data ?? []) as Trip[]
}

export async function fetchTrip(id: string): Promise<Trip | null> {
  const supabase = createClient()
  const { data } = await supabase.from('trips').select(WITH_HUSTLE).eq('id', id).maybeSingle()
  return data as Trip | null
}

/** Creates the ride, or replaces it when the id exists, so retrying a save never makes a second one. */
export async function saveTrip(payload: TripPayload): Promise<string | null> {
  const supabase = createClient()
  const { error } = await supabase.from('trips').upsert({ ...payload, updated_at: new Date().toISOString() })
  return saveErrorMessage(error)
}

export async function deleteTrip(id: string): Promise<string | null> {
  const supabase = createClient()
  const { error } = await supabase.from('trips').delete().eq('id', id)
  return saveErrorMessage(error)
}

/** How many payments point to this ride. null when it could not be checked. */
export async function countTripPayments(tripId: string): Promise<number | null> {
  const supabase = createClient()
  const { count, error } = await supabase
    .from('income')
    .select('id', { count: 'exact', head: true })
    .eq('trip_id', tripId)
  return error ? null : count ?? 0
}
