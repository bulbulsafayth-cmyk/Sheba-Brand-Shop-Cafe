-- Sheba Brand Shop Cafe — add Varient + Color columns to the products table.
-- Run ONCE in Supabase Dashboard → SQL Editor (project mzmzpijqxxqkfwkthopt),
-- then press Run. Safe to run again: IF NOT EXISTS skips existing columns.
alter table public.products add column if not exists variant text;
alter table public.products add column if not exists color text;
