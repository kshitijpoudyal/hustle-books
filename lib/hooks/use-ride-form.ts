'use client'

import { useMemo, useState } from 'react'
import { useRates } from '@/lib/hooks/use-rates'
import { resolveSnapshot } from '@/lib/utils/rate-resolver'
import { calcOdometerMiles, calcRideCosts, calcRideTotal } from '@/lib/utils/calculations'
import type { RideCosts } from '@/lib/utils/calculations'
import type { RideInput } from '@/lib/services/income'
import type { RateSnapshot, Trip } from '@/lib/types'

export interface RideErrors { miles?: string; odometer?: string; tolls?: string }

export interface RideCostPreview extends RideCosts {
  tolls_parking: number
  total: number
  /** The rates behind the costs. null when none are saved for the date. */
  snapshot: RateSnapshot | null
  /** True when these are the costs already saved on the ride */
  saved: boolean
}

const num = (v: string) => (v.trim() === '' || !Number.isFinite(Number(v)) ? null : Number(v))

/** Miles, odometer and tolls for one ride, with what the ride cost on `date`. */
export function useRideForm(date: string, before: Trip | null = null) {
  const { snapshots, loading: ratesLoading } = useRates()
  const [miles, setMiles] = useState('')
  const [useOdometer, setUseOdometer] = useState(false)
  const [odometerStart, setOdometerStart] = useState('')
  const [odometerEnd, setOdometerEnd] = useState('')
  const [tolls, setTolls] = useState('')

  const rideMiles = useOdometer ? calcOdometerMiles(num(odometerStart), num(odometerEnd)) ?? 0 : num(miles) ?? 0
  const tollsAmount = num(tolls) ?? 0
  const hasRide = rideMiles > 0

  const preview = useMemo((): RideCostPreview | null => {
    if (!(rideMiles > 0) || !date || ratesLoading) return null
    let costs: RideCosts
    let snapshot: RateSnapshot | null
    const sameDate = before?.date === date
    const own = snapshots.find(s => s.id === before?.rate_snapshot_id) ?? null
    const saved = !!before && sameDate && Number(before.miles) === rideMiles
    if (saved) {
      costs = before
      snapshot = own
    } else {
      snapshot = (sameDate && own) || resolveSnapshot(snapshots, date)
      costs = calcRideCosts(rideMiles, snapshot)
    }
    const { gas_cost, wear_cost, upkeep_cost } = costs
    const ride = { gas_cost, wear_cost, upkeep_cost, tolls_parking: tollsAmount }
    return { ...ride, total: calcRideTotal(ride), snapshot, saved }
  }, [rideMiles, tollsAmount, date, snapshots, ratesLoading, before])

  function fill(trip: Pick<Trip, 'miles' | 'odometer_start' | 'odometer_end' | 'tolls_parking'> | null) {
    setMiles(trip ? String(Number(trip.miles)) : '')
    setUseOdometer(trip?.odometer_start != null)
    setOdometerStart(trip?.odometer_start != null ? String(Number(trip.odometer_start)) : '')
    setOdometerEnd(trip?.odometer_end != null ? String(Number(trip.odometer_end)) : '')
    setTolls(trip && Number(trip.tolls_parking) > 0 ? String(Number(trip.tolls_parking)) : '')
  }

  function toggleOdometer() {
    // Keep the miles worked out so far when going back to typing them
    if (useOdometer && rideMiles > 0) setMiles(String(rideMiles))
    setUseOdometer(v => !v)
  }

  function findErrors(): RideErrors {
    if (useOdometer && (odometerStart !== '' || odometerEnd !== '') && !hasRide) {
      return { odometer: 'Enter both readings. The end must be higher than the start.' }
    }
    if (!useOdometer && miles !== '' && !hasRide) return { miles: 'Enter miles above 0, or leave this empty' }
    if (tollsAmount < 0) return { tolls: "Tolls can't be below $0" }
    if (tollsAmount > 0 && !hasRide) return { tolls: 'Enter the miles for this ride too' }
    return {}
  }

  const ride: RideInput | null = hasRide
    ? {
        miles: rideMiles,
        odometer_start: useOdometer ? num(odometerStart) : null,
        odometer_end: useOdometer ? num(odometerEnd) : null,
        tolls_parking: tollsAmount,
      }
    : null

  return {
    miles, setMiles, useOdometer, toggleOdometer, odometerStart, setOdometerStart, odometerEnd, setOdometerEnd,
    tolls, setTolls, hasRide, rideMiles, ride, preview, fill, findErrors,
  }
}

export type RideForm = ReturnType<typeof useRideForm>
