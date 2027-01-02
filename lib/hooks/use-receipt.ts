'use client'

import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { getAuthEmail } from '@/lib/data/auth'
import { addReceipt, getReceiptLink, removeReceipt } from '@/lib/services/receipts'
import { DEMO_EMAIL } from '@/lib/utils/auth'

/** Link, upload and discard for the receipt photo on one entry form. */
export function useReceipt(stored: string | null) {
  const [link, setLink] = useState<{ stored: string; url: string | null } | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadsBlocked, setUploadsBlocked] = useState(false)
  // Photos uploaded from this form and not yet saved on an entry
  const unsaved = useRef(new Set<string>())

  useEffect(() => {
    let cancelled = false
    void getAuthEmail().then(email => {
      if (!cancelled) setUploadsBlocked(email === DEMO_EMAIL)
    })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (!stored) return
    let cancelled = false
    void getReceiptLink(stored).then(url => {
      if (!cancelled) setLink({ stored, url })
    })
    return () => { cancelled = true }
  }, [stored])

  async function upload(file: File): Promise<string | null> {
    setUploading(true)
    const result = await addReceipt(file)
    setUploading(false)
    if (!result.ok) { toast.error('Upload failed: ' + result.error); return null }
    unsaved.current.add(result.path)
    return result.path
  }

  /**
   * Deletes a photo that was uploaded here but never saved. One already saved on
   * an entry is deleted when the edit is saved, so leaving the page keeps it.
   */
  function discard(path: string) {
    if (unsaved.current.delete(path)) void removeReceipt(path)
  }

  return {
    url: link && link.stored === stored ? link.url : null,
    uploading,
    uploadsBlocked,
    upload,
    discard,
  }
}
