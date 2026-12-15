create table if not exists public.charge_rates (
  method text primary key,
  rate numeric not null default 0
);
alter table public.charge_rates enable row level security;
drop policy if exists "Allow all" on public.charge_rates;
create policy "Allow all" on public.charge_rates for all using (true) with check (true);
grant select, insert, update, delete on public.charge_rates to anon, authenticated;
insert into public.charge_rates (method, rate) values
('MTB Pos',1.5),('City Bank Pos',1.5),('Dutch Bangla Bank Pos',1.5),('Ucbl Sheba Bs Cafe Pos',1.5),('Brac Bank Pos',1.5),
('Bkash to One Bank',0.3),('Bkash to Ucbl Sheba Bs Cafe',1.5),('Bkash to Dbbl Sheba Bs Cafe',1.5),
('Nagad to One Bank',0.3),('Nagad to Ucbl Sheba Bs Cafe',1.5),('Nagad to Dbbl Sheba Bs Cafe',1.5),
('Bangla QR One Bank',0.3),('Bangla QR UCBL Sheba BS Cafe',1.5),('Bangla QR DBBL Sheba BS Cafe',1.5),('Bangla QR Brac Bank',1.5)
on conflict (method) do update set rate = excluded.rate;
