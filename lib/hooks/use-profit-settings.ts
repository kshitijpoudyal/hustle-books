'use client'

import { useMemo } from 'react'
import { useRates } from '@/lib/hooks/use-rates'
import { useUserSettings } from '@/lib/context/user-settings-context'
import { resolveSnapshot } from '@/lib/utils/rate-resolver'
import { DEFAULT_TAX_RATE } from '@/lib/utils/constants'
import type { ProfitSettings } from '@/lib/utils/calculations'

/** The user's tax rate in force today plus their profit switches, for summarizeProfit(). */
export function useProfitSettings(): { profitSettings: ProfitSettings; loading: boolean } {
  const { snapshots, loading: ratesLoading } = useRates()
  const { includeDeprInProfit, includeTaxInProfit, loading: settingsLoading } = useUserSettings()

  const profitSettings = useMemo(() => ({
    taxRate: resolveSnapshot(snapshots, new Date())?.tax_rate ?? DEFAULT_TAX_RATE,
    includeTax: includeTaxInProfit,
    includeDepreciation: includeDeprInProfit,
  }), [snapshots, includeTaxInProfit, includeDeprInProfit])

  return { profitSettings, loading: ratesLoading || settingsLoading }
}
