-- Free posts that are not about a service, a crisis or a right.
alter table public.reports drop constraint reports_category_check;
alter table public.reports add constraint reports_category_check check (category in (
  'general', 'electricity', 'water', 'internet', 'transport', 'supplies', 'health',
  'strike_damage', 'urgent_help', 'shelter', 'protest', 'detention', 'abuse', 'harassment'));

-- The board: debates that close by themselves.
-- public: anyone reads, signed-in people join and write.
-- request: the title is listed; only accepted members read and write.
-- invite: not listed; entry by private link or by the host's invitation.
create table public.debates (
  id          bigint generated always as identity primary key,
  host_id     text not null references auth."user"(id) on delete cascade,
  host_alias  text not null references public.profiles(username) on delete cascade,
  title       text not null check (char_length(btrim(title)) between 5 and 100),
  topic       text not null default '' check (char_length(topic) <= 300),
  visibility  text not null check (visibility in ('public', 'request', 'invite')),
  status      text not null check (status in ('published', 'pending', 'hidden')),
  closes_at   timestamptz not null,
  members     int not null default 0,
  messages    int not null default 0,
  screened_at timestamptz,
  hold_reason text,
  created_at  timestamptz not null default now()
);
create index debates_listed_idx on public.debates (created_at desc) where status = 'published';
create index debates_host_idx on public.debates (host_id);
create index debates_alias_idx on public.debates (host_alias);

create table public.debate_members (
  debate_id  bigint not null references public.debates(id) on delete cascade,
  user_id    text not null references auth."user"(id) on delete cascade,
  username   text not null references public.profiles(username) on delete cascade,
  state      text not null check (state in ('member', 'requested', 'invited', 'banned')),
  created_at timestamptz not null default now(),
  primary key (debate_id, user_id)
);
create index debate_members_user_idx on public.debate_members (user_id);
create index debate_members_alias_idx on public.debate_members (username);

-- Kept apart, so that no read of a debate can return its link.
create table public.debate_links (
  debate_id bigint primary key references public.debates(id) on delete cascade,
  token     uuid not null unique default gen_random_uuid()
);

create table public.debate_messages (
  id          bigint generated always as identity primary key,
  debate_id   bigint not null references public.debates(id) on delete cascade,
  author_id   text not null default auth.uid() references auth."user"(id) on delete cascade,
  username    text not null references public.profiles(username) on delete cascade,
  body        text not null check (char_length(btrim(body)) between 1 and 500),
  status      text not null check (status in ('published', 'pending', 'hidden')),
  screened_at timestamptz,
  hold_reason text,
  reported_at timestamptz,
  created_at  timestamptz not null default now()
);
create index debate_messages_debate_idx on public.debate_messages (debate_id, id);
create index debate_messages_author_idx on public.debate_messages (author_id);
create index debate_messages_alias_idx on public.debate_messages (username);

create function private.my_debate_state(debate bigint) returns text
language sql stable security definer set search_path = '' as $$
  select state from public.debate_members where debate_id = debate and user_id = auth.uid()
$$;
grant execute on function private.my_debate_state(bigint) to anon, authenticated;

-- Closed debates stay readable for a week.
grant select (id, host_alias, title, topic, visibility, status, closes_at, members, messages, created_at)
  on public.debates to anon, authenticated;
grant update (status, hold_reason) on public.debates to authenticated;
grant delete on public.debates to authenticated;
alter table public.debates enable row level security;
create policy "debates_read_listed" on public.debates for select to anon, authenticated
  using (status = 'published' and visibility in ('public', 'request')
         and closes_at > now() - interval '7 days');
create policy "debates_read_joined" on public.debates for select to authenticated
  using (closes_at > now() - interval '7 days'
         and private.my_debate_state(id) in ('member', 'requested', 'invited'));
-- Invitation-only debates are not the editor's business.
create policy "debates_read_editor" on public.debates for select to authenticated
  using (visibility <> 'invite' and (select private.is_editor()));
create policy "debates_review" on public.debates for update to authenticated
  using (visibility <> 'invite' and (select private.is_editor()))
  with check (visibility <> 'invite' and (select private.is_editor()));
create policy "debates_delete_host" on public.debates for delete to authenticated
  using (private.my_debate_state(id) = 'member' and host_alias = (select p.username from public.my_profile() p));

-- Memberships and links are only reachable through the functions below.
alter table public.debate_members enable row level security;
alter table public.debate_links enable row level security;

create function private.can_read_debate(debate bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.debates d
     where d.id = debate and d.closes_at > now() - interval '7 days'
       and coalesce(private.my_debate_state(d.id), '') <> 'banned'
       and ((d.visibility = 'public' and d.status = 'published')
            or private.my_debate_state(d.id) = 'member'))
$$;
grant execute on function private.can_read_debate(bigint) to anon, authenticated;

create function private.is_listed_public(debate bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.debates where id = debate and visibility = 'public')
$$;
grant execute on function private.is_listed_public(bigint) to authenticated;

grant select (id, debate_id, username, body, status, created_at) on public.debate_messages to anon, authenticated;
grant insert (debate_id, body) on public.debate_messages to authenticated;
grant update (status, hold_reason) on public.debate_messages to authenticated;
grant delete on public.debate_messages to authenticated;
alter table public.debate_messages enable row level security;
create policy "messages_read" on public.debate_messages for select to anon, authenticated
  using (status = 'published' and private.can_read_debate(debate_id));
create policy "messages_read_own" on public.debate_messages for select to authenticated
  using ((select auth.uid()) = author_id);
-- Editors see public debates, and from closed ones only what a member reported.
create policy "messages_read_editor" on public.debate_messages for select to authenticated
  using ((select private.is_editor()) and (private.is_listed_public(debate_id) or reported_at is not null));
create policy "messages_review" on public.debate_messages for update to authenticated
  using ((select private.is_editor()) and (private.is_listed_public(debate_id) or reported_at is not null))
  with check ((select private.is_editor()));
create policy "messages_insert" on public.debate_messages for insert to authenticated
  with check ((select auth.uid()) = author_id and private.my_debate_state(debate_id) = 'member');
create policy "messages_delete_own" on public.debate_messages for delete to authenticated
  using ((select auth.uid()) = author_id);

create function private.prepare_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare d public.debates;
begin
  select * into d from public.debates where id = new.debate_id;
  -- One answer for a missing, closed or foreign debate.
  if d.id is null or d.closes_at <= now() or d.status = 'hidden'
     or coalesce(private.my_debate_state(d.id), '') <> 'member' then
    raise exception 'message_not_allowed';
  end if;
  if not private.count_post(new.author_id, 'message', 60) then
    raise exception 'message_rate_limit';
  end if;
  select username into new.username from public.profiles where user_id = new.author_id;
  -- Public text is screened like any post. Closed debates are between their members.
  new.status := case when d.visibility = 'public' then 'pending' else 'published' end;
  return new;
end $$;
create trigger debate_messages_prepare before insert on public.debate_messages
  for each row execute function private.prepare_message();

create function private.count_messages() returns trigger
language plpgsql security definer set search_path = '' as $$
declare d bigint := case when tg_op = 'DELETE' then old.debate_id else new.debate_id end;
begin
  update public.debates set messages =
    (select count(*) from public.debate_messages where debate_id = d and status = 'published') where id = d;
  return null;
end $$;
create trigger debate_messages_count after insert or delete or update of status on public.debate_messages
  for each row execute function private.count_messages();

create function private.count_members() returns trigger
language plpgsql security definer set search_path = '' as $$
declare d bigint := case when tg_op = 'DELETE' then old.debate_id else new.debate_id end;
begin
  update public.debates set members =
    (select count(*) from public.debate_members where debate_id = d and state = 'member') where id = d;
  return null;
end $$;
create trigger debate_members_count after insert or delete or update on public.debate_members
  for each row execute function private.count_members();

-- Notifications about debates.
alter table public.notifications add column debate_id bigint references public.debates(id) on delete cascade;
create index notifications_debate_idx on public.notifications (debate_id);
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in
  ('confirm', 'like', 'reply', 'follow', 'published', 'join_request', 'invited', 'accepted'));
drop index public.notifications_once;
create unique index notifications_once
  on public.notifications (user_id, kind, report_id, debate_id, actor) nulls not distinct;
grant select (debate_id) on public.notifications to authenticated;

create function private.notify_debate(who text, what text, debate bigint) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, kind, debate_id, actor)
  select who, what, debate, auth.uid() where who <> auth.uid() on conflict do nothing
$$;

create function private.my_alias() returns text
language plpgsql security definer set search_path = '' as $$
declare alias text;
begin
  select username into alias from public.profiles where user_id = auth.uid();
  if alias is null then raise exception 'alias_required'; end if;
  return alias;
end $$;

create function public.create_debate(title text, topic text, visibility text, hours int)
returns bigint language plpgsql security definer set search_path = '' as $$
declare alias text := private.my_alias(); made bigint;
begin
  if hours not in (24, 72, 168) then raise exception 'debate_duration'; end if;
  if not private.count_post(auth.uid(), 'debate', 3) then raise exception 'debate_rate_limit'; end if;
  -- No scheduler on this plan: old debates and their messages are removed here.
  delete from public.debates d where d.closes_at < now() - interval '7 days';
  insert into public.debates (host_id, host_alias, title, topic, visibility, status, closes_at)
  values (auth.uid(), alias, btrim(create_debate.title), btrim(create_debate.topic), create_debate.visibility,
          case when create_debate.visibility = 'invite' then 'published' else 'pending' end,
          now() + make_interval(hours => hours))
  returning id into made;
  insert into public.debate_members (debate_id, user_id, username, state) values (made, auth.uid(), alias, 'member');
  insert into public.debate_links (debate_id) values (made);
  return made;
end $$;

-- Joins, asks to join or accepts an invitation. Returns the resulting state.
create function public.join_debate(debate bigint, link uuid default null)
returns text language plpgsql security definer set search_path = '' as $$
declare alias text := private.my_alias(); d public.debates; mine text; outcome text; linked boolean;
begin
  select * into d from public.debates where id = debate;
  mine := private.my_debate_state(debate);
  linked := exists (select 1 from public.debate_links l where l.debate_id = debate and l.token = link);
  if d.id is null or d.closes_at <= now() or d.status = 'hidden' or mine = 'banned' then
    raise exception 'join_not_allowed';
  end if;
  if mine = 'member' then return mine; end if;
  if mine = 'invited' or linked or (d.visibility = 'public' and d.status = 'published') then
    outcome := 'member';
  elsif d.visibility = 'request' and d.status = 'published' then
    outcome := 'requested';
  else
    raise exception 'join_not_allowed';
  end if;
  if mine = outcome then return mine; end if;
  if not private.count_post(auth.uid(), 'join', 30) then raise exception 'join_rate_limit'; end if;
  insert into public.debate_members (debate_id, user_id, username, state) values (debate, auth.uid(), alias, outcome)
  on conflict (debate_id, user_id) do update set state = excluded.state;
  if outcome = 'requested' then perform private.notify_debate(d.host_id, 'join_request', debate); end if;
  return outcome;
end $$;

create function private.require_host(debate bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.debates where id = debate and host_id = auth.uid()) then
    raise exception 'host_only';
  end if;
end $$;

create function public.invite_to_debate(debate bigint, username text)
returns void language plpgsql security definer set search_path = '' as $$
declare who text; outcome text;
begin
  perform private.require_host(debate);
  if not private.count_post(auth.uid(), 'invite', 30) then raise exception 'invite_rate_limit'; end if;
  select user_id into who from public.profiles p where p.username = lower(invite_to_debate.username);
  if who is null then raise exception 'no_such_alias'; end if;
  insert into public.debate_members (debate_id, user_id, username, state)
  values (debate, who, lower(invite_to_debate.username), 'invited')
  on conflict (debate_id, user_id) do update set state =
    case debate_members.state when 'member' then 'member' when 'requested' then 'member' else 'invited' end
  returning state into outcome;
  perform private.notify_debate(who, case when outcome = 'member' then 'accepted' else 'invited' end, debate);
end $$;

-- approve a request, remove a person (they may ask again) or ban them.
create function public.decide_member(debate bigint, username text, decision text)
returns void language plpgsql security definer set search_path = '' as $$
declare who text;
begin
  perform private.require_host(debate);
  select m.user_id into who from public.debate_members m
   where m.debate_id = debate and m.username = decide_member.username and m.user_id <> auth.uid();
  if who is null then raise exception 'no_such_member'; end if;
  if decision = 'approve' then
    update public.debate_members m set state = 'member'
     where m.debate_id = debate and m.user_id = who and m.state = 'requested';
    if found then perform private.notify_debate(who, 'accepted', debate); end if;
  elsif decision = 'remove' then
    delete from public.debate_members m where m.debate_id = debate and m.user_id = who;
  elsif decision = 'ban' then
    update public.debate_members m set state = 'banned' where m.debate_id = debate and m.user_id = who;
  else
    raise exception 'no_such_decision';
  end if;
end $$;

create function public.leave_debate(debate bigint)
returns void language sql security definer set search_path = '' as $$
  delete from public.debate_members m
   where m.debate_id = debate and m.user_id = auth.uid() and m.state <> 'banned'
     and not exists (select 1 from public.debates d where d.id = debate and d.host_id = auth.uid())
$$;

create function public.close_debate(debate bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_host(debate);
  update public.debates d set closes_at = now() where d.id = debate and d.closes_at > now();
end $$;

-- The host's private link. Asking with renew invalidates the old one.
create function public.debate_link(debate bigint, renew boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare link uuid;
begin
  perform private.require_host(debate);
  if renew then update public.debate_links l set token = gen_random_uuid() where l.debate_id = debate; end if;
  select token into link from public.debate_links l where l.debate_id = debate;
  return link;
end $$;

-- What a link holder sees before joining.
create function public.debate_by_link(link uuid)
returns table (id bigint, title text, host_alias text, closes_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select d.id, d.title, d.host_alias, d.closes_at from public.debates d
    join public.debate_links l on l.debate_id = d.id
   where l.token = link and d.closes_at > now() and d.status <> 'hidden'
$$;

create function public.my_debates()
returns table (id bigint, title text, visibility text, status text, closes_at timestamptz,
               members int, messages int, state text, hosting boolean, requests int)
language sql stable security definer set search_path = '' as $$
  select d.id, d.title, d.visibility, d.status, d.closes_at, d.members, d.messages, m.state,
         d.host_id = auth.uid(),
         case when d.host_id = auth.uid() then
           (select count(*)::int from public.debate_members r where r.debate_id = d.id and r.state = 'requested')
         else 0 end
    from public.debate_members m join public.debates d on d.id = m.debate_id
   where m.user_id = auth.uid() and m.state <> 'banned' and d.closes_at > now() - interval '7 days'
   order by d.closes_at desc
   limit 50
$$;

-- Members see each other; only the host sees requests, invitations and bans.
create function public.debate_people(debate bigint)
returns table (username text, state text)
language sql stable security definer set search_path = '' as $$
  select m.username, m.state from public.debate_members m
    join public.debates d on d.id = m.debate_id
   where m.debate_id = debate
     and (d.host_id = auth.uid() or (m.state = 'member' and private.my_debate_state(debate) = 'member'))
   order by m.state desc, m.username
   limit 200
$$;

create function public.report_message(message bigint)
returns void language sql security definer set search_path = '' as $$
  update public.debate_messages m set reported_at = now()
   where m.id = message and m.reported_at is null and m.author_id <> auth.uid()
     and m.status = 'published' and private.can_read_debate(m.debate_id)
     and private.count_post(auth.uid(), 'flag', 10)
$$;

revoke execute on function
  public.create_debate(text, text, text, int), public.join_debate(bigint, uuid),
  public.invite_to_debate(bigint, text), public.decide_member(bigint, text, text),
  public.leave_debate(bigint), public.close_debate(bigint), public.debate_link(bigint, boolean),
  public.debate_by_link(uuid), public.my_debates(), public.debate_people(bigint), public.report_message(bigint)
  from public, anon;
grant execute on function
  public.create_debate(text, text, text, int), public.join_debate(bigint, uuid),
  public.invite_to_debate(bigint, text), public.decide_member(bigint, text, text),
  public.leave_debate(bigint), public.close_debate(bigint), public.debate_link(bigint, boolean),
  public.my_debates(), public.debate_people(bigint), public.report_message(bigint)
  to authenticated;
grant execute on function public.debate_by_link(uuid) to anon, authenticated;

-- The editor's queue also covers the board.
create or replace function public.hold_reasons() returns table (kind text, id bigint, hold_reason text)
language sql stable security definer set search_path = '' as $$
  select 'report', r.id, r.hold_reason from public.reports r
   where r.status = 'pending' and r.hold_reason is not null and private.is_editor()
  union all
  select 'reply', p.id, p.hold_reason from public.replies p
   where p.status = 'pending' and p.hold_reason is not null and private.is_editor()
  union all
  select 'debate', d.id, d.hold_reason from public.debates d
   where d.status = 'pending' and d.hold_reason is not null and d.visibility <> 'invite' and private.is_editor()
  union all
  select 'message', m.id, m.hold_reason from public.debate_messages m
   where m.status = 'pending' and m.hold_reason is not null and private.is_editor()
$$;

create function public.reported_messages()
returns table (id bigint, body text)
language sql stable security definer set search_path = '' as $$
  select m.id, m.body from public.debate_messages m
   where m.status = 'published' and m.reported_at is not null and private.is_editor()
   order by m.reported_at limit 50
$$;
revoke execute on function public.reported_messages() from public, anon;
grant execute on function public.reported_messages() to authenticated;
