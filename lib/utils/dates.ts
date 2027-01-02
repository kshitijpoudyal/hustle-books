/** YYYY-MM-DD for the user's own calendar day. toISOString() gives the UTC day, which is tomorrow on a US evening. */
export function localDateStr(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function yesterdayDateStr(): string {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  return localDateStr(d)
}
