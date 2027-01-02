/** Turns a database error into a message people can act on. The raw error goes to the console. */
export function saveErrorMessage(error: { message: string } | null): string | null {
  if (!error) return null
  console.error('[HustleBooks]', error.message)
  return "Couldn't save your change. Check your connection and try again."
}
