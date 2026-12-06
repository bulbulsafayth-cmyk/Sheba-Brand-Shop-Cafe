-- Sheba Brand Shop Cafe — v1.18: showroom delivery receipts
-- Run this ONCE in Supabase Dashboard → SQL Editor → New query → Run.
-- It creates the table the app uses when Admin sells products to a showroom:
-- the sale creates one pending receipt row per product, the showroom manager
-- must Receive it on login, and Receive adds the stock + purchase history.
-- Safe to run again: CREATE TABLE IF NOT EXISTS + DROP POLICY IF EXISTS.

create table if not exists public.showroom_receipts (
  id uuid primary key default gen_random_uuid(),
  delivery_id uuid not null,
  from_branch_id uuid not null references public.branches(id),
  to_branch_id uuid not null references public.branches(id),
  product_name text not null,
  brand text not null default '',
  category text not null default 'Mobile',
  variant text not null default '',
  color text not null default '',
  imei text not null default '',
  quantity int not null check (quantity > 0),
  unit_price numeric not null default 0,
  sale_price numeric not null default 0,
  total numeric not null default 0,
  invoice_id uuid,
  created_at timestamptz not null default now(),
  received_at timestamptz,
  received_by text
);

alter table public.showroom_receipts enable row level security;
drop policy if exists "Allow all" on public.showroom_receipts;
create policy "Allow all" on public.showroom_receipts
  for all using (true) with check (true);

-- Check it worked: should show the empty table (0 rows).
select count(*) as receipts from public.showroom_receipts;
