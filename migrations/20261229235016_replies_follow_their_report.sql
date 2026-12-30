-- A reply is only as visible as the report it answers.
drop policy "replies_read_published" on public.replies;
create policy "replies_read_published" on public.replies for select to anon, authenticated
  using (status = 'published' and exists (
    select 1 from public.reports r where r.id = replies.report_id and r.status = 'published'));

drop policy "replies_insert_own" on public.replies;
create policy "replies_insert_own" on public.replies for insert to authenticated
  with check ((select auth.uid()) = author_id and exists (
    select 1 from public.reports r where r.id = replies.report_id and r.status = 'published'));

-- A missing report and an unpublished one give the same answer.
create or replace function private.on_reply() returns trigger
language plpgsql security definer set search_path = '' as $$
declare author text;
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.reports where id = new.report_id and status = 'published') then
      raise exception 'reply_not_allowed';
    end if;
    if not private.count_post(new.author_id, 'reply', 20) then
      raise exception 'reply_rate_limit';
    end if;
    new.status := 'pending';
    return new;
  end if;
  update public.reports set replies = (select count(*) from public.replies
    where report_id = new.report_id and status = 'published') where id = new.report_id;
  if new.status = 'published' and old.status <> 'published' then
    select author_id into author from public.reports where id = new.report_id;
    if author <> new.author_id then
      insert into public.notifications (user_id, kind, report_id, actor)
      values (author, 'reply', new.report_id, new.author_id) on conflict do nothing;
    end if;
  end if;
  return new;
end $$;
