import { FeatureReleaseStage } from '@/lib/feature-flags'

export interface Profile {
  id: string
  full_name: string | null
  user_group: 'internal' | 'public'
  settings: {
    mileage_method: 'actual' | 'irs'
    currency: string
    dark_mode: boolean
    include_depreciation_in_profit: boolean
    include_tax_in_profit: boolean
    show_calculator_fab: boolean
    /** Whether to show milestone animations (confetti, toasts, glow) on goal progress */
    goal_animations: boolean
    /** Set to true once the user completes or dismisses the onboarding wizard */
    onboarding_complete?: boolean
    /** First YYYY-MM-DD date on which a ride's full car cost counts against profit. See RIDE_COSTS_DEFAULT_START. */
    ride_costs_from?: string
    vehicle: {
      year: number | null
      make_model: string | null
      purchase_price: number | null
      salvage_value: number | null
      expected_total_miles: number | null
      current_odometer: number | null
    }
  }
  created_at: string
  updated_at: string
}

/** A feature flag definition row from the `feature_flags` table */
export interface FeatureFlag {
  id: string
  key: string
  release_stage: 'beta' | 'production' | 'disabled'
  created_at: string
}

export interface RateSnapshot {
  id: string
  user_id: string
  label: string | null
  gas_price: number
  mpg: number
  irs_rate: number
  tax_rate: number
  depreciation_per_mile: number
  /** Oil, tires and repairs per mile. 0 means not set. */
  upkeep_per_mile: number
  effective_date: string // ISO date string YYYY-MM-DD
  is_locked: boolean
  notes: string | null
  created_at: string
  // Virtual field — populated by join or separate count query
  linked_entry_count?: number
}

export interface Hustle {
  id: string
  user_id: string
  name: string
  color: string
  icon: string
  is_active: boolean
  category: import('@/lib/utils/constants').HustleCategory | null
  created_at: string
}

export interface IncomeEntry {
  id: string
  user_id: string
  hustle_id: string
  amount: number
  description: string | null
  /** The ride this payment came from. Its miles and costs are on the trip. */
  trip_id?: string | null
  // Before rides had their own table, miles and costs were saved here. Read them through withOldRides() only.
  mileage: number | null
  rate_snapshot_id: string | null
  fuel_cost_at_log: number | null
  depreciation_cost_at_log: number | null
  cogs: number | null
  is_taxable: boolean
  receipt_image_url: string | null
  date: string
  created_at: string
  updated_at: string
  // Joined fields
  hustle?: Hustle
  rate_snapshot?: RateSnapshot
}

/** One ride. Costs are worked out when it is saved and never recalculated. null means never known. */
export interface Trip {
  id: string
  user_id: string
  hustle_id: string
  date: string
  miles: number
  odometer_start: number | null
  odometer_end: number | null
  tolls_parking: number
  purpose: string | null
  /** estimate: a yearly figure from a delivery app, not a mileage log */
  source: 'logged' | 'copied' | 'estimate'
  gas_cost: number | null
  wear_cost: number | null
  upkeep_cost: number | null
  rate_snapshot_id: string | null
  created_at: string
  updated_at: string
  // Joined fields
  hustle?: Hustle
}

/** Figures a tax return needs that are not in any single entry. */
export interface TaxYear {
  year: number
  odometer_start: number | null
  odometer_end: number | null
  /** The day the car was first used for work */
  vehicle_in_service: string | null
  commuting_miles: number | null
  platform_hustle_id: string | null
  form_1099_amount: number | null
  platform_miles: number | null
}

export interface ExpenseEntry {
  id: string
  user_id: string
  hustle_id: string | null
  amount: number
  category: 'fuel' | 'fees' | 'supplies' | 'maintenance' | 'phone' | 'other'
  description: string | null
  is_recurring: boolean
  receipt_image_url: string | null
  date: string
  created_at: string
  updated_at: string
  // Joined fields
  hustle?: Hustle
}

export type TransactionEntry =
  | (IncomeEntry & { entry_type: 'income'; trip?: Trip | null })
  | (Trip & { entry_type: 'trip' })
  | (ExpenseEntry & { entry_type: 'expense' })

export interface Goal {
  id: string
  user_id: string
  /** null = global goal spanning all hustles */
  hustle_id: string | null
  title: string
  target_amount: number
  type: 'hustle' | 'global'
  timeframe_start: string | null  // ISO date YYYY-MM-DD
  timeframe_end: string | null    // ISO date YYYY-MM-DD
  created_at: string
  updated_at: string
  /** Virtual: populated by hook from income aggregation */
  current_amount?: number
}
