-- Authors are not readable, so a person's own reports come from this function.
create function public.my_reports()
returns table (id bigint, category text, body text, condition text, province text, status text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select id, category, body, condition, province, status, created_at
    from public.reports
   where author_id = auth.uid()
   order by created_at desc
   limit 30
$$;
revoke execute on function public.my_reports() from public;
grant execute on function public.my_reports() to authenticated;
