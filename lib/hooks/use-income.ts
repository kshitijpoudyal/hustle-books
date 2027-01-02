'use client'

import { useState, useEffect, useCallback } from 'react'
import { toast } from 'sonner'
import { getCached, setCached } from '@/lib/utils/query-cache'
import { clearEntryCaches } from '@/lib/hooks/use-entry'
import { getIncome, removeIncome } from '@/lib/services/income'
import type { IncomeEntry } from '@/lib/types'
import type { IncomeFilters } from '@/lib/services/income'

export type { IncomeFilters }

export function useIncome(filters?: IncomeFilters) {
  const cacheKey = `income:${filters?.hustle_id ?? ''}:${filters?.date_from ?? ''}:${filters?.date_to ?? ''}`
  const [entries, setEntries] = useState<IncomeEntry[]>(() => getCached<IncomeEntry[]>(cacheKey) ?? [])
  const [loading, setLoading] = useState(() => !getCached<IncomeEntry[]>(cacheKey))

  const load = useCallback(async () => {
    const result = await getIncome(filters)
    setCached(cacheKey, result)
    setEntries(result)
    setLoading(false)
  }, [filters?.hustle_id, filters?.date_from, filters?.date_to, cacheKey]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load() }, [load])

  async function deleteIncomeHandler(id: string) {
    const result = await removeIncome(id)
    clearEntryCaches()
    await load()
    if (!result.ok) { toast.error(result.error); return false }
    return true
  }

  return { entries, loading, deleteIncome: deleteIncomeHandler, refresh: load }
}
