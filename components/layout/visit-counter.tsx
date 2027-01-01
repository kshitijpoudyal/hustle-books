'use client'

import Script from 'next/script'
import { usePathname } from 'next/navigation'

// Signed-in and account pages. Add new ones here. "/" (the dashboard) can't be
// listed: the script would read it as every page.
const SKIPPED_PAGES =
  '/auth /devpower /formulas /history /hustles /log /rates /settings /tax'

/**
 * Counts page views and data-count clicks for the private admin, without cookies.
 * Loads only on /login, the one public page. Signing in and out are full page
 * loads, so the script is never running on the dashboard.
 */
export default function VisitCounter() {
  const pathname = usePathname()
  if (pathname !== '/login') return null

  return (
    <Script
      src="https://admin.kshitijstudio.com/count.js"
      strategy="afterInteractive"
      data-skip={SKIPPED_PAGES}
    />
  )
}
