-- Transfer Request (Cafe v2.01, 2026-12-15)
-- Manager requests a showroom-to-showroom transfer; Admin approves.
create table if not exists public.transfer_requests (
  id uuid primary key default gen_random_uuid(),
  from_branch_id uuid not null,
  to_branch_id uuid not null,
  product_id uuid not null,
  product_name text,
  imei text,
  quantity int not null default 1,
  note text,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
alter table public.transfer_requests enable row level security;
drop policy if exists "Allow all" on public.transfer_requests;
create policy "Allow all" on public.transfer_requests
  for all using (true) with check (true);
grant select, insert, update, delete on public.transfer_requests to anon, authenticated;
