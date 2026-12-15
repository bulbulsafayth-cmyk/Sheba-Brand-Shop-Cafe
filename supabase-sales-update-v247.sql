alter table public.sales enable row level security;
drop policy if exists "Allow all" on public.sales;
create policy "Allow all" on public.sales for all using (true) with check (true);
grant select, insert, update, delete on public.sales to anon, authenticated;
