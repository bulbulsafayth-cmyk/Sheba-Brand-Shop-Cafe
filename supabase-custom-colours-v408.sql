-- Cafe custom colours (v4.08): typed "Other" colours saved here so they
-- appear in the colour list on every device and showroom.
-- Run once in Supabase Dashboard -> SQL Editor.
create table if not exists public.cafe_custom_colours (
  name text primary key,
  created_at timestamptz not null default now()
);
alter table public.cafe_custom_colours enable row level security;
drop policy if exists "Allow all" on public.cafe_custom_colours;
create policy "Allow all" on public.cafe_custom_colours
  for all using (true) with check (true);
