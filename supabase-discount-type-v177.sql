-- v1.77: discount type (Reference / Promo) on each sale line.
-- Run once in Supabase Dashboard -> SQL Editor.
alter table public.sales add column if not exists discount_type text;
