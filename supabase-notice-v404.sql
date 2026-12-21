-- ============================================================
-- Sheba Brand Shop Cafe: Notice — Text Notice + once-only receipt (v4.04)
-- Run this once in the CAFE Supabase project:
-- Dashboard -> SQL Editor -> New query -> paste everything -> Run.
--
-- It adds:
--   notice_type / body on cafe_voice_notices
--     so Admin can send a Text Notice as well as a Voice Notice
--     (audio_path becomes optional for text notices)
--   cafe_notice_receipts table
--     one row per user per finished notice. Once a manager listens
--     in full / reads and presses OK / I Understand, the receipt is
--     saved on the server, so that notice never blocks again on
--     any device.
--
-- Until this SQL is run, voice notices still work with the old
-- per-device read mark, but Text Notice cannot be sent and a
-- finished notice may show again on another device.
-- Safe to run again.
-- ============================================================

alter table public.cafe_voice_notices
  add column if not exists notice_type text not null default 'voice',
  add column if not exists body text not null default '';

alter table public.cafe_voice_notices
  alter column audio_path drop not null;

create table if not exists public.cafe_notice_receipts (
  notice_id uuid not null references public.cafe_voice_notices(id) on delete cascade,
  user_id uuid not null,
  branch_id uuid,
  acknowledged_at timestamptz not null default now(),
  primary key (notice_id, user_id)
);

alter table public.cafe_notice_receipts enable row level security;

drop policy if exists "cafe_notice_receipts authenticated all" on public.cafe_notice_receipts;
create policy "cafe_notice_receipts authenticated all"
  on public.cafe_notice_receipts
  for all
  to authenticated
  using (true)
  with check (true);

grant select, insert, update, delete on public.cafe_notice_receipts to authenticated;
grant all on public.cafe_notice_receipts to service_role;
