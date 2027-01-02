-- Rides get their own table, and each tax year gets a record. Safe to run more than once.
--
-- Run this BEFORE the matching app version goes live. The version that is live now
-- keeps working after it: nothing here is deleted or changed for existing entries,
-- except that each one with miles is linked to its new ride.
--
-- The last statement shows a one-row check. "before" and "after" figures must match.

BEGIN;

-- ── 1. Rides ────────────────────────────────────────────────────────────────
-- Costs are worked out once from the rates in force on the ride's date and kept.
-- NULL means the cost was never known, which is different from $0.
CREATE TABLE IF NOT EXISTS public.trips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  hustle_id uuid NOT NULL REFERENCES public.hustles(id) ON DELETE CASCADE,
  date date NOT NULL,
  miles numeric NOT NULL CHECK (miles > 0),
  odometer_start numeric CHECK (odometer_start >= 0),
  odometer_end numeric,
  tolls_parking numeric NOT NULL DEFAULT 0 CHECK (tolls_parking >= 0),
  purpose text,
  -- logged: entered by the user. copied: came from an income entry below.
  -- estimate: a yearly figure from a delivery app, not a mileage log.
  source text NOT NULL DEFAULT 'logged' CHECK (source IN ('logged', 'copied', 'estimate')),
  gas_cost numeric CHECK (gas_cost >= 0),
  wear_cost numeric CHECK (wear_cost >= 0),
  upkeep_cost numeric CHECK (upkeep_cost >= 0),
  rate_snapshot_id uuid REFERENCES public.rate_snapshots(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT trips_odometer_order CHECK (odometer_end >= odometer_start)
);

CREATE INDEX IF NOT EXISTS trips_user_id_date_idx ON public.trips (user_id, date DESC);
CREATE INDEX IF NOT EXISTS trips_hustle_id_idx ON public.trips (hustle_id);
CREATE INDEX IF NOT EXISTS trips_rate_snapshot_id_idx ON public.trips (rate_snapshot_id);

ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trips TO authenticated, service_role;

DROP POLICY IF EXISTS "Users can view own trips" ON public.trips;
CREATE POLICY "Users can view own trips" ON public.trips
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "Users can insert own trips" ON public.trips;
CREATE POLICY "Users can insert own trips" ON public.trips
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id
    AND EXISTS (SELECT 1 FROM public.hustles h WHERE h.id = hustle_id AND h.user_id = (SELECT auth.uid())));
DROP POLICY IF EXISTS "Users can update own trips" ON public.trips;
CREATE POLICY "Users can update own trips" ON public.trips
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id
    AND EXISTS (SELECT 1 FROM public.hustles h WHERE h.id = hustle_id AND h.user_id = (SELECT auth.uid())));
DROP POLICY IF EXISTS "Users can delete own trips" ON public.trips;
CREATE POLICY "Users can delete own trips" ON public.trips
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- Which ride a payment came from. One ride can have several payments, or none.
ALTER TABLE public.income ADD COLUMN IF NOT EXISTS trip_id uuid
  REFERENCES public.trips(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS income_trip_id_idx ON public.income (trip_id);

-- Oil, tires and repairs per mile, beside gas and depreciation. 0 means not set.
ALTER TABLE public.rate_snapshots ADD COLUMN IF NOT EXISTS upkeep_per_mile numeric
  NOT NULL DEFAULT 0 CHECK (upkeep_per_mile >= 0);

-- ── 2. Tax years ────────────────────────────────────────────────────────────
-- Figures a tax return needs that are not in any single entry.
CREATE TABLE IF NOT EXISTS public.tax_years (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  year integer NOT NULL CHECK (year BETWEEN 2000 AND 2100),
  odometer_start numeric CHECK (odometer_start >= 0),
  odometer_end numeric,
  vehicle_in_service date,
  commuting_miles numeric CHECK (commuting_miles >= 0),
  platform_hustle_id uuid REFERENCES public.hustles(id) ON DELETE SET NULL,
  form_1099_amount numeric CHECK (form_1099_amount >= 0),
  platform_miles numeric CHECK (platform_miles >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tax_years_one_per_year UNIQUE (user_id, year),
  CONSTRAINT tax_years_odometer_order CHECK (odometer_end >= odometer_start)
);
CREATE INDEX IF NOT EXISTS tax_years_platform_hustle_id_idx ON public.tax_years (platform_hustle_id);

ALTER TABLE public.tax_years ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tax_years TO authenticated, service_role;

DROP POLICY IF EXISTS "Users can view own tax_years" ON public.tax_years;
CREATE POLICY "Users can view own tax_years" ON public.tax_years
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "Users can insert own tax_years" ON public.tax_years;
CREATE POLICY "Users can insert own tax_years" ON public.tax_years
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "Users can update own tax_years" ON public.tax_years;
CREATE POLICY "Users can update own tax_years" ON public.tax_years
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "Users can delete own tax_years" ON public.tax_years;
CREATE POLICY "Users can delete own tax_years" ON public.tax_years
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── 3. Copy the rides already logged ────────────────────────────────────────
-- Miles and saved costs are copied as they are. The ride takes the entry's id, so
-- running this again never makes a second copy. The old columns stay.
INSERT INTO public.trips
  (id, user_id, hustle_id, date, miles, purpose, source, gas_cost, wear_cost, rate_snapshot_id, created_at)
SELECT i.id, i.user_id, i.hustle_id, i.date, i.mileage, i.description, 'copied',
       i.fuel_cost_at_log, i.depreciation_cost_at_log, i.rate_snapshot_id, coalesce(i.created_at, now())
FROM public.income i
WHERE i.trip_id IS NULL AND i.mileage > 0
ON CONFLICT (id) DO NOTHING;

UPDATE public.income i SET trip_id = i.id
WHERE i.trip_id IS NULL AND i.mileage > 0
  AND EXISTS (SELECT 1 FROM public.trips t WHERE t.id = i.id);

-- ── 4. Demo account ─────────────────────────────────────────────────────────
-- Its nightly reset clears everything else, rides included. Clear this table too.
DO $do$
BEGIN
  IF to_regnamespace('cron') IS NOT NULL THEN
    PERFORM cron.schedule('reset-demo-tax-years', '0 9 * * *',
      $$DELETE FROM public.tax_years WHERE user_id = (SELECT id FROM auth.users WHERE email = 'demo@hustlebooks.app')$$);
  END IF;
END
$do$;

COMMIT;

-- ── 5. Check ────────────────────────────────────────────────────────────────
-- "gas_cost_to_check" lists rides whose saved gas cost equals the full IRS rate,
-- which already includes wear. They were saved under the old IRS method.
SELECT
  count(*) AS rides_before,
  count(t.id) AS rides_after,
  sum(i.mileage) AS miles_before,
  sum(t.miles) AS miles_after,
  sum(i.fuel_cost_at_log) AS gas_before,
  sum(t.gas_cost) AS gas_after,
  sum(i.depreciation_cost_at_log) AS wear_before,
  sum(t.wear_cost) AS wear_after,
  string_agg(i.date::text || ' (' || i.mileage || ' mi)', ', ' ORDER BY i.date)
    FILTER (WHERE r.irs_rate > 0 AND abs(i.fuel_cost_at_log - i.mileage * r.irs_rate) < 0.011) AS gas_cost_to_check
FROM public.income i
LEFT JOIN public.trips t ON t.id = i.trip_id AND t.source = 'copied'
LEFT JOIN public.rate_snapshots r ON r.id = i.rate_snapshot_id
WHERE i.mileage > 0;
