import { saveErrorMessage } from '@/lib/utils/errors'
import { createClient } from '@/lib/supabase/client'
import type { TaxYear } from '@/lib/types'

export async function fetchTaxYear(year: number): Promise<TaxYear | null> {
  const supabase = createClient()
  const { data } = await supabase
    .from('tax_years')
    .select('year, odometer_start, odometer_end, vehicle_in_service, commuting_miles, platform_hustle_id, form_1099_amount, platform_miles')
    .eq('year', year)
    .maybeSingle()
  return data as TaxYear | null
}

export async function saveTaxYear(userId: string, payload: TaxYear): Promise<string | null> {
  const supabase = createClient()
  const { error } = await supabase
    .from('tax_years')
    .upsert({ ...payload, user_id: userId, updated_at: new Date().toISOString() }, { onConflict: 'user_id,year' })
  return saveErrorMessage(error)
}
