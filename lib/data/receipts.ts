import { createClient } from '@/lib/supabase/client'

const BUCKET = 'receipts'

/** How long a link to a receipt photo keeps working. */
const LINK_SECONDS = 5 * 60

export async function uploadReceiptFile(path: string, file: File): Promise<string | null> {
  const { error } = await createClient().storage.from(BUCKET).upload(path, file)
  return error?.message ?? null
}

/** Returns a short-lived link to a receipt, or null if it can't be read. */
export async function createReceiptLink(path: string): Promise<string | null> {
  const { data } = await createClient().storage.from(BUCKET).createSignedUrl(path, LINK_SECONDS)
  return data?.signedUrl ?? null
}

export async function deleteReceiptFile(path: string): Promise<string | null> {
  const { error } = await createClient().storage.from(BUCKET).remove([path])
  return error?.message ?? null
}
