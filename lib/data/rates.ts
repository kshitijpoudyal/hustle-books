import { saveErrorMessage } from '@/lib/utils/errors'
import { createClient } from '@/lib/supabase/client'
import type { RateSnapshot } from '@/lib/types'

export async function fetchRateSnapshots(): Promise<RateSnapshot[]> {
  const supabase = createClient()
  const { data } = await supabase
    .from('rate_snapshots')
    .select('*')
    .order('effective_date', { ascending: false })
  return (data ?? []) as RateSnapshot[]
}

/** How many entries use each set of rates. A ride and the payment it came with count once. */
export async function fetchLinkedEntryCounts(snapshotIds: string[]): Promise<Record<string, number>> {
  if (snapshotIds.length === 0) return {}
  const supabase = createClient()
  // A ride copied from an income entry keeps its id, so the two collapse into one below
  const [income, trips] = await Promise.all([
    supabase.from('income').select('id, rate_snapshot_id').in('rate_snapshot_id', snapshotIds),
    supabase.from('trips').select('id, rate_snapshot_id').in('rate_snapshot_id', snapshotIds),
  ])
  const users: Record<string, Set<string>> = {}
  for (const row of [...(income.data ?? []), ...(trips.data ?? [])] as { id: string; rate_snapshot_id: string }[]) {
    (users[row.rate_snapshot_id] ??= new Set()).add(row.id)
  }
  return Object.fromEntries(Object.entries(users).map(([id, entries]) => [id, entries.size]))
}

export async function insertRateSnapshot(
  userId: string,
  payload: Omit<RateSnapshot, 'id' | 'user_id' | 'created_at'>
): Promise<string | null> {
  const supabase = createClient()
  const { error } = await supabase.from('rate_snapshots').insert({ ...payload, user_id: userId })
  return saveErrorMessage(error)
}

export async function updateRateSnapshot(
  id: string,
  payload: Partial<Omit<RateSnapshot, 'id' | 'user_id' | 'created_at'>>
): Promise<string | null> {
  const supabase = createClient()
  const { error } = await supabase.from('rate_snapshots').update(payload).eq('id', id)
  return saveErrorMessage(error)
}

export async function deleteRateSnapshot(id: string): Promise<string | null> {
  const supabase = createClient()
  const { error } = await supabase.from('rate_snapshots').delete().eq('id', id)
  return saveErrorMessage(error)
}
