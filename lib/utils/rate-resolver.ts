import type { RateSnapshot } from '@/lib/types'

// The most recent snapshot in force on a YYYY-MM-DD date. Both sides are plain dates, so
// they compare as text. Turning them into Date objects shifts them by the time zone.
export function resolveSnapshot<T extends RateSnapshot>(snapshots: T[], targetDate: string): T | null {
  return snapshots
    .filter(s => s.effective_date <= targetDate)
    .sort((a, b) => b.effective_date.localeCompare(a.effective_date))[0] ?? null
}

// Check if a snapshot can be edited (not locked AND no entries reference it)
export function canEditSnapshot(
  snapshot: RateSnapshot,
  linkedEntryCount: number
): boolean {
  return !snapshot.is_locked && linkedEntryCount === 0
}

// Check if a snapshot can be deleted (no entries reference it at all)
export function canDeleteSnapshot(linkedEntryCount: number): boolean {
  return linkedEntryCount === 0
}
