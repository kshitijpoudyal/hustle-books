import { getAuthUserId } from '@/lib/data/auth'
import { createReceiptLink, deleteReceiptFile, uploadReceiptFile } from '@/lib/data/receipts'
import { receiptPath } from '@/lib/utils/receipts'

/** Uploads a photo to the user's own folder and returns the path to store on the entry. */
export async function addReceipt(
  file: File
): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  const userId = await getAuthUserId()
  if (!userId) return { ok: false, error: 'Not authenticated' }
  const ext = /\.([a-z0-9]{1,5})$/i.exec(file.name)?.[1].toLowerCase() ?? 'jpg'
  const path = `${userId}/${crypto.randomUUID()}.${ext}`
  const error = await uploadReceiptFile(path, file)
  if (error) return { ok: false, error }
  return { ok: true, path }
}

export async function getReceiptLink(stored: string): Promise<string | null> {
  return createReceiptLink(receiptPath(stored))
}

/**
 * Deletes a receipt photo. The entry has already been saved by now, so a failure
 * is logged rather than shown: the file is private and no longer linked.
 */
export async function removeReceipt(stored: string | null | undefined): Promise<void> {
  if (!stored) return
  const error = await deleteReceiptFile(receiptPath(stored))
  if (error) console.error('[receipts] could not delete file:', error)
}

/** After an edit, deletes the old photo if it was removed or swapped for another. */
export async function removeReplacedReceipt(
  before: string | null | undefined,
  after: string | null | undefined
): Promise<void> {
  // undefined means the edit didn't touch the receipt
  if (after === undefined || before === after) return
  await removeReceipt(before)
}
