import { fetchExpenses, insertExpense, updateExpense, deleteExpense } from '@/lib/data/expenses'
import { getAuthUserId } from '@/lib/data/auth'
import { removeReceipt, removeReplacedReceipt } from '@/lib/services/receipts'
import type { ExpenseEntry } from '@/lib/types'
import type { ExpenseFilters } from '@/lib/data/expenses'

export type { ExpenseFilters }

export async function getExpenses(filters?: ExpenseFilters): Promise<ExpenseEntry[]> {
  return fetchExpenses(filters)
}

export async function createExpense(
  data: {
    hustle_id?: string | null
    amount: number
    category: ExpenseEntry['category']
    description?: string
    is_recurring?: boolean
    date: string
    receipt_image_url?: string | null
  }
): Promise<{ ok: true } | { ok: false; error: string }> {
  const userId = await getAuthUserId()
  if (!userId) return { ok: false, error: "You've been signed out. Sign in again." }
  const error = await insertExpense(userId, data)
  if (error) return { ok: false, error }
  return { ok: true }
}

export async function editExpense(
  id: string,
  data: Partial<Pick<ExpenseEntry, 'amount' | 'category' | 'description' | 'hustle_id' | 'is_recurring' | 'date' | 'receipt_image_url'>>,
  currentEntry?: ExpenseEntry
): Promise<{ ok: true } | { ok: false; error: string }> {
  const error = await updateExpense(id, data)
  if (error) return { ok: false, error }
  await removeReplacedReceipt(currentEntry?.receipt_image_url, data.receipt_image_url)
  return { ok: true }
}

export async function removeExpense(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error, receipt } = await deleteExpense(id)
  if (error) return { ok: false, error }
  await removeReceipt(receipt)
  return { ok: true }
}
