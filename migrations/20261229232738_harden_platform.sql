-- Live points would let anyone link a profile to an unsigned report. Owner only.
revoke select (xp) on public.profiles from anon, authenticated;

-- Deleting a post must not give the hourly allowance back.
create table private.post_events (
  author_id  text not null references auth."user"(id) on delete cascade,
  kind       text not null,
  created_at timestamptz not null default now()
);
create index post_events_idx on private.post_events (author_id, kind, created_at desc);

create function private.count_post(who text, what text, per_hour int) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(who, 0));
  delete from private.post_events where author_id = who and created_at < now() - interval '1 day';
  if (select count(*) from private.post_events
       where author_id = who and kind = what and created_at > now() - interval '1 hour') >= per_hour then
    return false;
  end if;
  insert into private.post_events (author_id, kind) values (who, what);
  return true;
end $$;

create or replace function private.limit_report_rate() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not private.count_post(new.author_id, 'report', 10) then
    raise exception 'report_rate_limit';
  end if;
  return new;
end $$;

create or replace function private.on_reply() returns trigger
language plpgsql security definer set search_path = '' as $$
declare author text;
begin
  if tg_op = 'INSERT' then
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

-- Only real province codes, wherever a province is stored.
create domain public.province_code as text check (value in
  ('pri','art','hab','may','mtz','cfg','vcl','ssp','cav','cmg','ltu','hol','gra','scu','gtm','ijv'));
alter table public.profiles add constraint profiles_province check (province::public.province_code is not distinct from province);
alter table public.check_ins add constraint check_ins_province check (province::public.province_code = province);

-- One notification per person, event and report, so toggling cannot flood anyone.
alter table public.notifications add column actor text references auth."user"(id) on delete cascade;
create index notifications_actor_idx on public.notifications (actor);
create unique index notifications_once on public.notifications (user_id, kind, report_id, actor) nulls not distinct;
revoke select on public.notifications from authenticated;
grant select (id, user_id, kind, report_id, created_at, read_at) on public.notifications to authenticated;

create or replace function private.on_report_published() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then
    perform private.award(new.author_id, 'report', new.id::text, 10, 3);
    if tg_op = 'UPDATE' then
      insert into public.notifications (user_id, kind, report_id)
      values (new.author_id, 'published', new.id) on conflict do nothing;
    end if;
  end if;
  return new;
end $$;

create or replace function private.on_reaction() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r public.reactions := case when tg_op = 'DELETE' then old else new end;
  author text;
begin
  select author_id into author from public.reports where id = r.report_id and status = 'published';
  if tg_op = 'INSERT' then
    if author is null or (r.kind <> 'like' and author = r.user_id) then
      raise exception 'reaction_not_allowed';
    end if;
    delete from public.reactions where report_id = r.report_id and user_id = r.user_id
      and kind = case r.kind when 'confirm' then 'dispute' when 'dispute' then 'confirm' end;
  end if;
  update public.reports set
    confirmations = (select count(*) from public.reactions where report_id = r.report_id and kind = 'confirm'),
    disputes      = (select count(*) from public.reactions where report_id = r.report_id and kind = 'dispute'),
    likes         = (select count(*) from public.reactions where report_id = r.report_id and kind = 'like')
   where id = r.report_id;
  if tg_op = 'INSERT' and r.kind <> 'dispute' and author <> r.user_id then
    insert into public.notifications (user_id, kind, report_id, actor)
    values (author, r.kind, r.report_id, r.user_id) on conflict do nothing;
    if r.kind = 'confirm' then
      perform private.award(r.user_id, 'confirm', r.report_id::text, 5, 5);
    end if;
  end if;
  return r;
end $$;

create or replace function private.on_follow() returns trigger
language plpgsql security definer set search_path = '' as $$
declare f public.follows := case when tg_op = 'DELETE' then old else new end;
begin
  update public.profiles set followers =
    (select count(*) from public.follows where username = f.username) where username = f.username;
  if tg_op = 'INSERT' then
    insert into public.notifications (user_id, kind, actor)
    select user_id, 'follow', f.user_id from public.profiles where username = f.username and user_id <> f.user_id
    on conflict do nothing;
  end if;
  return f;
end $$;

-- Moderation notes and retry ids are not public.
revoke select (hold_reason, client_id) on public.reports from anon, authenticated;
revoke select (hold_reason) on public.replies from anon, authenticated;
create function public.hold_reasons() returns table (kind text, id bigint, hold_reason text)
language sql stable security definer set search_path = '' as $$
  select 'report', r.id, r.hold_reason from public.reports r
   where r.status = 'pending' and r.hold_reason is not null and private.is_editor()
  union all
  select 'reply', p.id, p.hold_reason from public.replies p
   where p.status = 'pending' and p.hold_reason is not null and private.is_editor()
$$;
revoke execute on function public.hold_reasons() from public;
grant execute on function public.hold_reasons() to authenticated;

-- Editors read a private submission without learning who sent it.
revoke select on public.submissions from authenticated;
grant select (id, kind, body, source_url, created_at) on public.submissions to authenticated;
