-- v3.76: Promo (company payback) on each sale line, separate from discount.
-- Run once in Cafe Supabase Dashboard -> SQL Editor.
alter table public.sales add column if not exists promo_amount numeric default 0;
alter table public.sales add column if not exists promo_company text;
