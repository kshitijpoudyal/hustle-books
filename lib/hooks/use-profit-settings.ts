'use client'

import { useMemo } from 'react'
import { useRates } from '@/lib/hooks/use-rates'
import { useUserSettings } from '@/lib/context/user-settings-context'
import { resolveSnapshot } from '@/lib/utils/rate-resolver'
import { localDateStr } from '@/lib/utils/dates'
import { DEFAULT_TAX_RATE } from '@/lib/utils/constants'
import type { ProfitSettings } from '@/lib/utils/calculations'

/** The user's tax rate in force today plus their profit switches, for summarizeProfit(). */
export function useProfitSettings(): { profitSettings: ProfitSettings; loading: boolean } {
  const { snapshots, loading: ratesLoading } = useRates()
  const { includeDeprInProfit, includeTaxInProfit, rideCostsFrom, loading: settingsLoading } = useUserSettings()

  const profitSettings = useMemo(() => ({
    taxRate: resolveSnapshot(snapshots, localDateStr())?.tax_rate ?? DEFAULT_TAX_RATE,
    includeTax: includeTaxInProfit,
    includeDepreciation: includeDeprInProfit,
    rideCostsFrom,
  }), [snapshots, includeTaxInProfit, includeDeprInProfit, rideCostsFrom])

  return { profitSettings, loading: ratesLoading || settingsLoading }
}
