'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { invalidateCache, invalidateCachePrefix } from '@/lib/utils/query-cache'
import { createEntry, editEntry, removeIncome, removeTrip } from '@/lib/services/income'
import { fetchLastIncomeEntry } from '@/lib/data/income'
import { fetchTrip } from '@/lib/data/trips'
import { oldRide } from '@/lib/utils/rides'
import type { Entry, EntryInput } from '@/lib/services/income'

/** A payment and its ride show up on several pages, so a change to either clears them all. */
export function clearEntryCaches() {
  invalidateCachePrefix('income:')
  invalidateCachePrefix('trips:')
  invalidateCache('dashboard:raw', 'rate_snapshots')
}

const newIds = () => ({ income: crypto.randomUUID(), trip: crypto.randomUUID() })

/** Saving and deleting a payment together with its ride. */
export function useEntry() {
  // Kept until a save succeeds, so a retry updates the same rows instead of adding more
  const [ids, setIds] = useState(newIds)

  async function finish(work: Promise<{ ok: true } | { ok: false; error: string }>) {
    const result = await work
    clearEntryCaches()
    if (!result.ok) { toast.error(result.error); return false }
    setIds(newIds())
    return true
  }

  return {
    createEntry: (data: EntryInput) => finish(createEntry(data, ids)),
    updateEntry: (before: Entry, data: EntryInput) => finish(editEntry(before, data, ids.income)),
    deleteEntry: (entry: Entry) =>
      entry.income ? finish(removeIncome(entry.income.id)) : entry.trip ? finish(removeTrip(entry.trip.id)) : Promise.resolve(false),
  }
}

/** The last payment saved and its ride, for "Repeat last entry". */
export function useLastEntry(): Entry | null {
  const [last, setLast] = useState<Entry | null>(null)
  useEffect(() => {
    let cancelled = false
    async function load() {
      const income = await fetchLastIncomeEntry()
      if (!income) return
      const trip = income.trip_id ? await fetchTrip(income.trip_id) : oldRide(income)
      if (!cancelled) setLast({ income, trip })
    }
    load()
    return () => { cancelled = true }
  }, [])
  return last
}
