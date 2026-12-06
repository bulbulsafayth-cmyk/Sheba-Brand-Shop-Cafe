-- Sheba Brand Shop Cafe — v1.31: Daily Account Status (paper sheet)
-- Run this ONCE in Supabase Dashboard → SQL Editor → New query → Run.
-- Why: the Report tab is now the paper daily sheet, which needs three things
-- the app did not store before:
--   (1) the MANUAL memo number typed at sale time (paper memo book number,
--       e.g. 21291) — a column on sales; the app writes it after the sale
--       is saved, so a missing column never breaks the sale itself.
--   (2) daily expenses per branch (the "Daily Expend Status" table).
--   (3) daily cash per branch: opening balance + office deposit, so the
--       sheet can show Total / Net / Closing cash.
-- Safe to run again: IF NOT EXISTS + DROP POLICY IF EXISTS + CREATE POLICY.
-- The app works without this SQL, but the Memo column, the expense table
-- and the cash inputs stay empty until it is run.

alter table public.sales add column if not exists memo_no text;

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid,
  expense_date date not null,
  particular text not null,
  amount numeric not null default 0,
  created_at timestamptz default now()
);
alter table public.expenses enable row level security;
drop policy if exists "Allow all" on public.expenses;
create policy "Allow all" on public.expenses
  for all using (true) with check (true);

create table if not exists public.daily_cash (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid,
  cash_date date not null,
  opening_balance numeric not null default 0,
  office_deposit numeric not null default 0,
  created_at timestamptz default now(),
  unique(branch_id, cash_date)
);
alter table public.daily_cash enable row level security;
drop policy if exists "Allow all" on public.daily_cash;
create policy "Allow all" on public.daily_cash
  for all using (true) with check (true);

-- Check it worked: should show memo_no on sales, and the two new tables.
select column_name from information_schema.columns
where table_schema = 'public' and table_name = 'sales' and column_name = 'memo_no';
select tablename, policyname from pg_policies
where schemaname = 'public' and tablename in ('expenses', 'daily_cash');
