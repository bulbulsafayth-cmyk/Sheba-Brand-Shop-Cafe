-- Sheba Brand Shop Cafe — v1.27: let showroom managers Receive deliveries
-- Run this ONCE in Supabase Dashboard → SQL Editor → New query → Run.
-- Why: when a manager clicks Receive, the app must (1) create the product in
-- the manager's branch if it is not there yet (products INSERT/UPDATE) and
-- (2) record the purchase (the record_purchase RPC writes purchases + products).
-- The manager's account was blocked with "You do not have permission for this
-- action" (row-level security) on those writes, so Receive failed even though
-- the delivery itself arrived fine. This adds the same open policy the v1.18
-- showroom_receipts table already has, for the three tables Receive writes.
-- Safe to run again: DROP POLICY IF EXISTS + CREATE POLICY.
-- After running it, the manager logs in again and clicks Receive.

alter table public.products enable row level security;
drop policy if exists "Allow all" on public.products;
create policy "Allow all" on public.products
  for all using (true) with check (true);

alter table public.purchases enable row level security;
drop policy if exists "Allow all" on public.purchases;
create policy "Allow all" on public.purchases
  for all using (true) with check (true);

alter table public.sales enable row level security;
drop policy if exists "Allow all" on public.sales;
create policy "Allow all" on public.sales
  for all using (true) with check (true);

-- Check it worked: should show the three tables with their policy.
select tablename, policyname from pg_policies
where schemaname = 'public' and tablename in ('products', 'purchases', 'sales');
