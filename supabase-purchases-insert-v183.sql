-- v1.83: allow managers to write purchase-history rows on delivery Receive.
-- Run once in Supabase Dashboard -> SQL Editor.
alter table public.purchases enable row level security;
drop policy if exists "Allow all" on public.purchases;
create policy "Allow all" on public.purchases
  for all to public using (true) with check (true);
grant select, insert, update, delete on public.purchases to anon, authenticated;
