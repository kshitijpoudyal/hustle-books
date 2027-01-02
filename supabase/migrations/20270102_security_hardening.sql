-- Security review fixes. Safe to run more than once.
-- Run it after the matching app version is live: older versions show receipts
-- through public links, which stop working at step 1.

-- ── 1. Receipt photos are private ───────────────────────────────────────────
-- Files were readable by anyone with the link, forever. The app now asks for a
-- short-lived link, which "receipts_select_own" allows only for the owner.
UPDATE storage.buckets SET public = false WHERE id = 'receipts';

-- ── 2. No uploads from the demo account ─────────────────────────────────────
-- The demo account's sign-in is public, so anyone could use it to host images in
-- this project's storage. A restrictive policy is checked on top of the existing
-- "receipts_insert_own" policy, so every other account keeps uploading as before.
DROP POLICY IF EXISTS "receipts_no_demo_uploads" ON storage.objects;
CREATE POLICY "receipts_no_demo_uploads"
ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
WITH CHECK (
  bucket_id <> 'receipts'
  OR coalesce(auth.jwt() ->> 'email', '') <> 'demo@hustlebooks.app'
);

-- ── 3. Access rules for the main tables ─────────────────────────────────────
-- These tables were set up by hand, so their rules were missing from this folder
-- and a rebuild could have left them open. Each user reaches only their own rows.

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view own users" ON public.users;
CREATE POLICY "Users can view own users"
  ON public.users FOR SELECT USING (auth.uid() = id);
DROP POLICY IF EXISTS "Users can insert own users" ON public.users;
CREATE POLICY "Users can insert own users"
  ON public.users FOR INSERT WITH CHECK (auth.uid() = id);
DROP POLICY IF EXISTS "Users can update own users" ON public.users;
CREATE POLICY "Users can update own users"
  ON public.users FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
DROP POLICY IF EXISTS "Users can delete own users" ON public.users;
CREATE POLICY "Users can delete own users"
  ON public.users FOR DELETE USING (auth.uid() = id);

ALTER TABLE public.rate_snapshots ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view own rate_snapshots" ON public.rate_snapshots;
CREATE POLICY "Users can view own rate_snapshots"
  ON public.rate_snapshots FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can insert own rate_snapshots" ON public.rate_snapshots;
CREATE POLICY "Users can insert own rate_snapshots"
  ON public.rate_snapshots FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can update own rate_snapshots" ON public.rate_snapshots;
CREATE POLICY "Users can update own rate_snapshots"
  ON public.rate_snapshots FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can delete own rate_snapshots" ON public.rate_snapshots;
CREATE POLICY "Users can delete own rate_snapshots"
  ON public.rate_snapshots FOR DELETE USING (auth.uid() = user_id);

ALTER TABLE public.hustles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view own hustles" ON public.hustles;
CREATE POLICY "Users can view own hustles"
  ON public.hustles FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can insert own hustles" ON public.hustles;
CREATE POLICY "Users can insert own hustles"
  ON public.hustles FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can update own hustles" ON public.hustles;
CREATE POLICY "Users can update own hustles"
  ON public.hustles FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can delete own hustles" ON public.hustles;
CREATE POLICY "Users can delete own hustles"
  ON public.hustles FOR DELETE USING (auth.uid() = user_id);

ALTER TABLE public.income ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view own income" ON public.income;
CREATE POLICY "Users can view own income"
  ON public.income FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can insert own income" ON public.income;
CREATE POLICY "Users can insert own income"
  ON public.income FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can update own income" ON public.income;
CREATE POLICY "Users can update own income"
  ON public.income FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can delete own income" ON public.income;
CREATE POLICY "Users can delete own income"
  ON public.income FOR DELETE USING (auth.uid() = user_id);

ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view own expenses" ON public.expenses;
CREATE POLICY "Users can view own expenses"
  ON public.expenses FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can insert own expenses" ON public.expenses;
CREATE POLICY "Users can insert own expenses"
  ON public.expenses FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can update own expenses" ON public.expenses;
CREATE POLICY "Users can update own expenses"
  ON public.expenses FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can delete own expenses" ON public.expenses;
CREATE POLICY "Users can delete own expenses"
  ON public.expenses FOR DELETE USING (auth.uid() = user_id);

-- ── 4. Nightly reset of the demo account ────────────────────────────────────
-- Anyone can sign in to the demo account and change what the next visitor sees.
-- Put its data back every night. Dates are relative to the day it runs, so the
-- dashboard always has recent activity. Entries from the last week never fall
-- before the 1st, so the current month has numbers even when it has just begun.
-- This touches only the demo account.
CREATE OR REPLACE FUNCTION public.reset_demo_account()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  demo uuid;
  snapshot uuid;
BEGIN
  SELECT id INTO demo FROM auth.users WHERE email = 'demo@hustlebooks.app';
  IF demo IS NULL THEN
    RETURN;
  END IF;

  DELETE FROM goals WHERE user_id = demo;
  DELETE FROM income WHERE user_id = demo;
  DELETE FROM expenses WHERE user_id = demo;
  DELETE FROM hustles WHERE user_id = demo;
  DELETE FROM rate_snapshots WHERE user_id = demo;
  DELETE FROM feature_flag_users WHERE user_id = demo;

  INSERT INTO users (id, full_name, user_group, settings)
  VALUES (demo, 'Demo User', 'public', '{
    "mileage_method": "actual",
    "currency": "USD",
    "dark_mode": false,
    "include_depreciation_in_profit": true,
    "include_tax_in_profit": true,
    "show_calculator_fab": true,
    "goal_animations": true,
    "onboarding_complete": true,
    "vehicle": {
      "year": 2021,
      "make_model": "Toyota Camry",
      "purchase_price": 28000,
      "salvage_value": 5000,
      "expected_total_miles": 150000,
      "current_odometer": 42000
    }
  }'::jsonb)
  ON CONFLICT (id) DO UPDATE
    SET full_name = EXCLUDED.full_name,
        user_group = EXCLUDED.user_group,
        settings = EXCLUDED.settings;

  INSERT INTO rate_snapshots
    (user_id, label, gas_price, mpg, irs_rate, tax_rate, depreciation_per_mile, effective_date, is_locked, notes)
  VALUES
    (demo, 'Current Rates', 3.89, 32, 0.725, 25, 0.08, '2024-01-01', false, 'Demo rates')
  RETURNING id INTO snapshot;

  INSERT INTO hustles (user_id, name, color, icon, is_active, category) VALUES
    (demo, 'DoorDash', '#FF3008', '🚗', true, 'on_demand_services'),
    (demo, 'eBay Flipping', '#E53238', '📦', true, 'reselling_and_flipping'),
    (demo, 'Freelance Design', '#2ca6a4', '💻', true, 'digital_products');

  INSERT INTO income
    (user_id, hustle_id, amount, description, mileage, cogs, is_taxable, date,
     rate_snapshot_id, fuel_cost_at_log, depreciation_cost_at_log)
  SELECT demo, h.id, v.amount, v.description, v.mileage, v.cogs, true, CASE WHEN v.days_ago <= 7
           THEN greatest(current_date - v.days_ago, date_trunc('month', current_date)::date)
           ELSE current_date - v.days_ago END,
         CASE WHEN v.mileage IS NOT NULL THEN snapshot END,
         round(v.mileage * 3.89 / 32, 2),
         round(v.mileage * 0.08, 2)
  FROM (VALUES
    ('DoorDash', 142.50, 'DoorDash weekend rush', 87, NULL, 2),
    ('DoorDash', 98.75, 'Dinner shift', 61, NULL, 5),
    ('DoorDash', 167.20, 'Fri + Sat double shift', 104, NULL, 9),
    ('DoorDash', 85.00, 'Lunch rush', 52, NULL, 13),
    ('DoorDash', 210.00, 'Holiday weekend', 130, NULL, 17),
    ('DoorDash', 122.50, 'Standard weeknight', 76, NULL, 21),
    ('DoorDash', 175.00, 'Saturday marathon', 109, NULL, 26),
    ('DoorDash', 93.25, 'Short evening run', 58, NULL, 30),
    ('DoorDash', 155.00, 'Mid-week grind', 96, NULL, 38),
    ('DoorDash', 190.00, 'Big week', 118, NULL, 45),
    ('DoorDash', 112.75, 'Rainy day bonus surge', 70, NULL, 52),
    ('DoorDash', 198.50, 'Super Bowl weekend', 124, NULL, 60),
    ('eBay Flipping', 340.00, 'Vintage camera lot', NULL, 120.00, 3),
    ('eBay Flipping', 89.99, 'Nintendo DS bundle', NULL, 25.00, 7),
    ('eBay Flipping', 220.00, 'Thrift store electronics', NULL, 65.00, 11),
    ('eBay Flipping', 155.00, 'Canon lens lot', NULL, 50.00, 16),
    ('eBay Flipping', 475.00, 'MacBook Air refurb', NULL, 280.00, 22),
    ('eBay Flipping', 62.00, 'Vintage denim jacket', NULL, 12.00, 27),
    ('eBay Flipping', 310.00, 'Sony headphones (x3)', NULL, 135.00, 34),
    ('eBay Flipping', 145.00, 'Polaroid camera + film', NULL, 40.00, 40),
    ('eBay Flipping', 780.00, 'iPad Pro 2022 lot (2 units)', NULL, 480.00, 48),
    ('eBay Flipping', 95.00, 'Air Jordan retro pair', NULL, 45.00, 55),
    ('Freelance Design', 1200.00, 'Logo + brand guide', NULL, NULL, 4),
    ('Freelance Design', 800.00, 'Website redesign — 50% deposit', NULL, NULL, 12),
    ('Freelance Design', 800.00, 'Website redesign — final', NULL, NULL, 1),
    ('Freelance Design', 450.00, 'Social media graphics pack', NULL, NULL, 25),
    ('Freelance Design', 2500.00, 'App UI design project', NULL, NULL, 50),
    ('Freelance Design', 350.00, 'Pitch deck design', NULL, NULL, 33)
  ) AS v (hustle, amount, description, mileage, cogs, days_ago)
  JOIN hustles h ON h.user_id = demo AND h.name = v.hustle;

  INSERT INTO expenses (user_id, hustle_id, amount, category, description, is_recurring, date)
  SELECT demo, h.id, v.amount, v.category, v.description, v.is_recurring, CASE WHEN v.days_ago <= 7
           THEN greatest(current_date - v.days_ago, date_trunc('month', current_date)::date)
           ELSE current_date - v.days_ago END
  FROM (VALUES
    ('DoorDash', 68.40, 'fuel', 'Gas fill-up', false, 3),
    ('DoorDash', 71.20, 'fuel', 'Gas fill-up', false, 18),
    ('DoorDash', 65.80, 'fuel', 'Gas fill-up', false, 35),
    ('DoorDash', 14.99, 'phone', 'Phone mount', false, 10),
    ('DoorDash', 12.50, 'supplies', 'Insulated delivery bag', false, 20),
    ('DoorDash', 72.00, 'maintenance', 'Oil change', false, 40),
    ('DoorDash', 18.00, 'maintenance', 'Car wash', false, 25),
    ('eBay Flipping', 29.95, 'fees', 'eBay final value fees', false, 5),
    ('eBay Flipping', 41.20, 'fees', 'eBay fees — MacBook lot', false, 23),
    ('eBay Flipping', 18.40, 'supplies', 'Bubble wrap + boxes', false, 15),
    ('eBay Flipping', 24.50, 'supplies', 'Packing tape + poly bags', false, 36),
    ('eBay Flipping', 22.75, 'fees', 'PayPal processing fees', false, 30),
    ('eBay Flipping', 15.00, 'other', 'Thrift store gas trip', false, 42),
    ('Freelance Design', 54.99, 'other', 'Adobe CC monthly', true, 7),
    ('Freelance Design', 54.99, 'other', 'Adobe CC monthly', true, 37),
    ('Freelance Design', 12.00, 'other', 'Figma pro', true, 7),
    (NULL, 120.00, 'phone', 'Phone bill — business use', true, 6),
    (NULL, 120.00, 'phone', 'Phone bill — business use', true, 36)
  ) AS v (hustle, amount, category, description, is_recurring, days_ago)
  LEFT JOIN hustles h ON h.user_id = demo AND h.name = v.hustle;
END;
$$;

-- Supabase lets every role call new functions through the API. Only the nightly
-- job and scripts/seed-demo.mjs (service role) may run this one.
REVOKE EXECUTE ON FUNCTION public.reset_demo_account() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_demo_account() TO service_role;

-- 09:00 UTC is the middle of the night in the US. Scheduling the same job name
-- again replaces it.
CREATE EXTENSION IF NOT EXISTS pg_cron;
SELECT cron.schedule('reset-demo-account', '0 9 * * *', 'SELECT public.reset_demo_account()');
