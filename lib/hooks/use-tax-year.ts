'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { fetchTaxYear } from '@/lib/data/tax-years'
import { storeTaxYear } from '@/lib/services/tax-years'
import { saveMilesEstimate } from '@/lib/services/income'
import { clearEntryCaches } from '@/lib/hooks/use-entry'
import type { TaxYear } from '@/lib/types'

const emptyYear = (year: number): TaxYear => ({
  year, odometer_start: null, odometer_end: null, vehicle_in_service: null, commuting_miles: null,
  platform_hustle_id: null, form_1099_amount: null, platform_miles: null,
})

/** The once-a-year figures for a tax return. */
export function useTaxYear(year: number) {
  const [taxYear, setTaxYear] = useState<TaxYear | null>(null)

  useEffect(() => {
    let cancelled = false
    fetchTaxYear(year).then(found => { if (!cancelled) setTaxYear(found ?? emptyYear(year)) })
    return () => { cancelled = true }
  }, [year])

  const save = useCallback(async (next: TaxYear) => {
    const result = await storeTaxYear(next)
    if (!result.ok) { toast.error(result.error); return false }
    setTaxYear(next)
    return true
  }, [])

  /** Adds the app's yearly miles as one ride. `id` replaces an earlier estimate. */
  async function saveEstimate(hustleId: string, miles: number, id: string) {
    const result = await saveMilesEstimate(year, hustleId, miles, id)
    if (!result.ok) { toast.error(result.error); return false }
    clearEntryCaches()
    return true
  }

  return { taxYear, loading: taxYear?.year !== year, save, saveEstimate }
}
