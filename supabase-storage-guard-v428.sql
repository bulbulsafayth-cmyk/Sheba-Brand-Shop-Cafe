-- Cafe Storage Guard (v4.28): lets the Admin screen read the real
-- Supabase database size (and voice-notice audio size) for the
-- 350 MB warning / 400 MB action meter.
-- Run once in Supabase Dashboard -> SQL Editor. Safe to run again.
create or replace function public.cafe_storage_size()
returns jsonb
language sql
security definer
set search_path = public, storage
as $$
  select jsonb_build_object(
    'db_bytes', pg_database_size(current_database()),
    'voice_bytes', coalesce((
      select sum((metadata->>'size')::bigint)
      from storage.objects
      where bucket_id = 'cafe-voice-notices'
    ), 0)
  );
$$;

revoke all on function public.cafe_storage_size() from public;
grant execute on function public.cafe_storage_size() to authenticated;
