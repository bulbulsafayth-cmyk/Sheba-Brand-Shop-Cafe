-- ============================================================
-- Sheba Brand Shop Cafe: Price Change History (v4.01)
-- Run this once in the CAFE Supabase project:
-- Dashboard -> SQL Editor -> New query -> paste everything -> Run.
--
-- Creates cafe_price_changes: one row every time Admin saves a
-- price change in Products & Stock -> Price Update (date, model,
-- old -> new purchase price, old -> new sale price).
-- Report -> Price History then shows these changes.
--
-- Until this SQL is run, price updates still save normally, but
-- the history log is not recorded and Price History shows a
-- setup notice. Safe to run again.
-- ============================================================

create table if not exists public.cafe_price_changes (
  id uuid primary key default gen_random_uuid(),
  brand text not null default '',
  model_name text not null default '',
  variant text not null default '',
  old_purchase numeric not null default 0,
  new_purchase numeric not null default 0,
  old_sale numeric not null default 0,
  new_sale numeric not null default 0,
  rows_updated integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.cafe_price_changes enable row level security;
drop policy if exists "cafe_price_changes authenticated all" on public.cafe_price_changes;
create policy "cafe_price_changes authenticated all"
  on public.cafe_price_changes
  for all
  to authenticated
  using (true)
  with check (true);

grant select, insert, update, delete on public.cafe_price_changes to authenticated;
grant all on public.cafe_price_changes to service_role;
