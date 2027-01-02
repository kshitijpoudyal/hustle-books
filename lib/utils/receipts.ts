const PUBLIC_URL_MARKER = '/object/public/receipts/'

/**
 * Turns a stored receipt reference into its path in the receipts bucket.
 * New entries store the path itself. Entries saved before the bucket became
 * private store a full public URL, so the path is taken from that.
 */
export function receiptPath(stored: string): string {
  const at = stored.indexOf(PUBLIC_URL_MARKER)
  if (at === -1) return stored
  return decodeURIComponent(stored.slice(at + PUBLIC_URL_MARKER.length).split('?')[0])
}
