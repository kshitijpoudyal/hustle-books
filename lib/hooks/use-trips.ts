'use client'

import { useState, useEffect, useCallback } from 'react'
import { toast } from 'sonner'
import { getCached, setCached } from '@/lib/utils/query-cache'
import { clearEntryCaches } from '@/lib/hooks/use-entry'
import { fetchTrips } from '@/lib/data/trips'
import { removeTrip } from '@/lib/services/income'
import type { Trip } from '@/lib/types'
import type { TripFilters } from '@/lib/data/trips'

/** Rides from the trips table. Pass them through withOldRides() before totalling. */
export function useTrips(filters?: TripFilters) {
  const cacheKey = `trips:${filters?.hustle_id ?? ''}:${filters?.date_from ?? ''}:${filters?.date_to ?? ''}`
  const [trips, setTrips] = useState<Trip[]>(() => getCached<Trip[]>(cacheKey) ?? [])
  const [loading, setLoading] = useState(() => !getCached<Trip[]>(cacheKey))

  const load = useCallback(async () => {
    const result = await fetchTrips(filters)
    setCached(cacheKey, result)
    setTrips(result)
    setLoading(false)
  }, [filters?.hustle_id, filters?.date_from, filters?.date_to, cacheKey]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load() }, [load])

  async function deleteTrip(id: string) {
    const result = await removeTrip(id)
    if (!result.ok) { toast.error(result.error); return false }
    clearEntryCaches()
    await load()
    return true
  }

  return { trips, loading, deleteTrip, refresh: load }
}
