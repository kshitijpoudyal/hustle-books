import { saveTaxYear } from '@/lib/data/tax-years'
import { getAuthUserId } from '@/lib/data/auth'
import type { TaxYear } from '@/lib/types'

export async function storeTaxYear(taxYear: TaxYear): Promise<{ ok: true } | { ok: false; error: string }> {
  const userId = await getAuthUserId()
  if (!userId) return { ok: false, error: "You've been signed out. Sign in again." }
  const error = await saveTaxYear(userId, taxYear)
  return error ? { ok: false, error } : { ok: true }
}
