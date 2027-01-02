/** Inline validation message shown under a form field. */
export default function FieldError({ id, message, className = '' }: { id?: string; message?: string; className?: string }) {
  if (!message) return null
  return (
    <p id={id} role="alert" className={`text-sm mt-2 text-[var(--expense)] animate-in fade-in duration-200 ${className}`}>
      {message}
    </p>
  )
}
