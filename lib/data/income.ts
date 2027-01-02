import { saveErrorMessage } from '@/lib/utils/errors'
import { createClient } from '@/lib/supabase/client'
import type { IncomeEntry } from '@/lib/types'

export interface IncomeFilters {
  hustle_id?: string
  date_from?: string
  date_to?: string
}

export async function fetchIncome(filters?: IncomeFilters): Promise<IncomeEntry[]> {
  const supabase = createClient()
  let query = supabase
    .from('income')
    .select('*, hustle:hustles(id, name, color, icon, category)')
    .order('date', { ascending: false })
    .order('created_at', { ascending: false })

  if (filters?.hustle_id) query = query.eq('hustle_id', filters.hustle_id)
  if (filters?.date_from) query = query.gte('date', filters.date_from)
  if (filters?.date_to) query = query.lte('date', filters.date_to)

  const { data } = await query
  return (data ?? []) as IncomeEntry[]
}

export async function fetchIncomeEntry(id: string): Promise<IncomeEntry | null> {
  const supabase = createClient()
  const { data } = await supabase.from('income').select('*').eq('id', id).maybeSingle()
  return data as IncomeEntry | null
}

/** The entry saved most recently, for "Repeat last entry". */
export async function fetchLastIncomeEntry(): Promise<IncomeEntry | null> {
  const supabase = createClient()
  const { data } = await supabase
    .from('income')
    .select('*, hustle:hustles(id, name, color, icon, category)')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  return data as IncomeEntry | null
}

export interface IncomePayload {
  hustle_id: string
  amount: number
  description: string | null
  cogs: number | null
  date: string
  is_taxable: boolean
  receipt_image_url: string | null
  /** Left out when there is no ride, so a plain income entry needs no trips table */
  trip_id?: string | null
}

/** Creates the entry, or replaces it when the id exists, so retrying a save never makes a second one. */
export async function saveIncome(payload: IncomePayload & { id: string; user_id: string }): Promise<string | null> {
  const supabase = createClient()
  const { error } = await supabase.from('income').upsert(payload)
  return saveErrorMessage(error)
}

export async function updateIncome(
  id: string,
  payload: Record<string, unknown>
): Promise<string | null> {
  const supabase = createClient()
  const { error } = await supabase.from('income').update(payload).eq('id', id)
  return saveErrorMessage(error)
}

/** Deletes the entry and returns the receipt it pointed to, so the file can be deleted too. */
export async function deleteIncome(id: string): Promise<{ error: string | null; receipt: string | null }> {
  const supabase = createClient()
  const { data, error } = await supabase
    .from('income')
    .delete()
    .eq('id', id)
    .select('receipt_image_url')
    .maybeSingle()
  return { error: saveErrorMessage(error), receipt: data?.receipt_image_url ?? null }
}
