'use client'

import { Calculator } from 'lucide-react'
import { useUserSettings } from '@/lib/context/user-settings-context'

/** Opens the calculator from an amount field. Hidden when the user turns it off in Settings. */
export default function CalculatorButton({ onClick, className = '' }: { onClick: () => void; className?: string }) {
  const { showCalculatorFab } = useUserSettings()
  if (!showCalculatorFab) return null

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Open calculator"
      className={`w-11 h-11 rounded-full flex items-center justify-center bg-[var(--surface-container-lowest)] text-[var(--secondary)] ${className}`}
    >
      <Calculator className="w-5 h-5" strokeWidth={1.5} />
    </button>
  )
}
