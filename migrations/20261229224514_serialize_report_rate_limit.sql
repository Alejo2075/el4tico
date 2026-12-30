-- Parallel inserts could all count before any of them committed. Lock per author
-- first; the function is volatile, so the count then sees the committed rows.
create or replace function private.limit_report_rate() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.author_id, 0));
  if (select count(*) from public.reports
      where author_id = new.author_id and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'report_rate_limit';
  end if;
  return new;
end $$;
