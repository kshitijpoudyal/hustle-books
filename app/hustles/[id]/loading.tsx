/** Shown the moment a row or card is tapped, while the page loads. */
export default function Loading() {
  return (
    <div className="min-h-screen bg-[var(--surface)] max-w-lg lg:max-w-5xl mx-auto px-6 pt-6 pb-32 space-y-4 animate-pulse">
      <div className="h-8 w-40 rounded-full bg-[var(--surface-container-high)]" />
      <div className="h-36 squircle bg-[var(--surface-container-high)]" />
      {[1, 2, 3].map(i => <div key={i} className="h-16 squircle bg-[var(--surface-container-low)]" />)}
    </div>
  )
}
