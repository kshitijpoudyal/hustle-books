/** Moves focus to the first visible field marked aria-invalid, after React has rendered the errors. */
export function focusFirstInvalid() {
  setTimeout(() => {
    const fields = document.querySelectorAll<HTMLElement>('[aria-invalid="true"]')
    Array.from(fields).find(f => f.offsetParent !== null)?.focus()
  }, 0)
}
