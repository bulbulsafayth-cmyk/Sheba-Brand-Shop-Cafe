-- Sheba Brand Shop Cafe — v1.47: Card Sale Report (card transit)
-- Run this ONCE in Supabase Dashboard → SQL Editor → New query → Run.
-- Why: the Card Sale Report needs the manual parts of the sheet Afia
-- sends her boss — the parts the app cannot know by itself:
--   (1) opening transit per showroom (money sitting in digital accounts
--       from before — after the first day it defaults to yesterday's
--       closing, so it only has to be typed once),
--   (2) the opening breakdown (which accounts the opening sits in,
--       e.g. "Bkash-5000 Nagad-10000"),
--   (3) the amount the bank credited (Credit Amount + Credit Date),
--   (4) the card sale charge deducted by the bank.
-- Today's card sales themselves come from the sales table (every sale
-- stores its payment method), so the report still shows the auto part
-- even before this SQL is run — only the manual columns stay empty.
-- Safe to run again: IF NOT EXISTS + DROP POLICY IF EXISTS + CREATE POLICY.

create table if not exists public.card_transit (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid,
  transit_date date not null,
  opening numeric not null default 0,
  opening_breakdown text not null default '',
  credit_amount numeric not null default 0,
  credit_date date,
  charge numeric not null default 0,
  created_at timestamptz default now(),
  unique(branch_id, transit_date)
);
alter table public.card_transit enable row level security;
drop policy if exists "Allow all" on public.card_transit;
create policy "Allow all" on public.card_transit
  for all using (true) with check (true);

-- Check it worked: should list the new table + its policy.
select tablename, policyname from pg_policies
where schemaname = 'public' and tablename = 'card_transit';
