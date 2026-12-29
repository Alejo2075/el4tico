-- Editors
create table public.editors (
  user_id text primary key references auth."user"(id) on delete cascade
);
grant select on public.editors to authenticated;
alter table public.editors enable row level security;
create policy "editors_read_self" on public.editors for select to authenticated
  using ((select auth.uid()) = user_id);

create function private.is_editor() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.editors where user_id = auth.uid())
$$;
grant usage on schema private to anon, authenticated;
grant execute on function private.is_editor() to authenticated;

-- Profiles: optional, only shown on reports the author chooses to sign.
create table public.profiles (
  username   text primary key check (username ~ '^[a-z0-9_]{3,20}$'),
  user_id    text not null unique default auth.uid() references auth."user"(id) on delete cascade,
  province   text,
  xp         int not null default 0,
  followers  int not null default 0,
  created_at timestamptz not null default now()
);

-- Reports: one-tap reports carry no text; free text waits for screening or review.
alter table public.reports alter column body drop not null;
alter table public.reports
  add column condition     text check (condition in ('out', 'back')),
  add column signature     text references public.profiles(username) on delete set null,
  add column confirmations int not null default 0,
  add column disputes      int not null default 0,
  add column likes         int not null default 0,
  add column replies       int not null default 0,
  add column screened_at   timestamptz,
  add column hold_reason   text,
  add column client_id     uuid unique,
  add constraint reports_text_or_condition check (
    body is not null or (condition is not null and category in
      ('electricity', 'water', 'internet', 'transport', 'supplies', 'health')));

create or replace function private.prepare_report() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.lat := round(new.lat / 0.02) * 0.02;
  new.lng := round(new.lng / 0.02) * 0.02;
  if new.category in ('protest', 'detention', 'abuse', 'harassment') then
    new.lat := null;
    new.lng := null;
    new.signature := null;
  end if;
  -- A signature can only be the author's own profile.
  if new.signature is not null then
    select username into new.signature from public.profiles
     where username = new.signature and user_id = new.author_id;
  end if;
  new.status := case when new.body is null then 'published' else 'pending' end;
  return new;
end $$;

grant select (condition, signature, confirmations, disputes, likes, replies, hold_reason, client_id)
  on public.reports to anon, authenticated;
grant insert (condition, signature, client_id) on public.reports to authenticated;
grant update (status, hold_reason) on public.reports to authenticated;

create policy "reports_read_own" on public.reports for select to authenticated
  using ((select auth.uid()) = author_id);
create policy "reports_read_editor" on public.reports for select to authenticated
  using ((select private.is_editor()));
create policy "reports_review" on public.reports for update to authenticated
  using ((select private.is_editor())) with check ((select private.is_editor()));
grant delete on public.reports to authenticated;
create policy "reports_delete_own" on public.reports for delete to authenticated
  using ((select auth.uid()) = author_id);

-- Trust is derived, never stored.
create view public.report_feed with (security_invoker = true) as
select id, category, body, condition, province, lat, lng, status, created_at, signature,
       confirmations, disputes, likes, replies,
       case
         when disputes >= 2 and disputes >= confirmations then 'disputed'
         when now() - created_at > case
                when category in ('electricity', 'water', 'internet', 'transport') then interval '12 hours'
                when category = 'protest' then interval '6 hours'
                else interval '7 days' end then 'stale'
         when confirmations >= 3 then 'high'
         when confirmations >= 1 then 'confirming'
         else 'unverified'
       end as trust
  from public.reports;
grant select on public.report_feed to anon, authenticated;

-- Experience points: one ledger row per rewarded fact.
create table public.xp_ledger (
  user_id text not null references auth."user"(id) on delete cascade,
  reason  text not null,
  ref     text not null,
  xp      int not null,
  day     date not null default (now() at time zone 'America/Havana')::date,
  primary key (user_id, reason, ref)
);
grant select on public.xp_ledger to authenticated;
alter table public.xp_ledger enable row level security;
create policy "xp_read_own" on public.xp_ledger for select to authenticated
  using ((select auth.uid()) = user_id);

create function private.award(who text, why text, what text, points int, daily int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.xp_ledger where user_id = who and reason = why
      and day = (now() at time zone 'America/Havana')::date) >= daily then
    return;
  end if;
  insert into public.xp_ledger (user_id, reason, ref, xp) values (who, why, what, points)
    on conflict do nothing;
  if found then update public.profiles set xp = xp + points where user_id = who; end if;
end $$;

-- Notifications
create table public.notifications (
  id         bigint generated always as identity primary key,
  user_id    text not null references auth."user"(id) on delete cascade,
  kind       text not null check (kind in ('confirm', 'like', 'reply', 'follow', 'published')),
  report_id  bigint references public.reports(id) on delete cascade,
  created_at timestamptz not null default now(),
  read_at    timestamptz
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
alter table public.notifications enable row level security;
create policy "notifications_own_select" on public.notifications for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "notifications_own_update" on public.notifications for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "notifications_own_delete" on public.notifications for delete to authenticated
  using ((select auth.uid()) = user_id);

create function private.on_report_published() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then
    perform private.award(new.author_id, 'report', new.id::text, 10, 3);
    if tg_op = 'UPDATE' then
      insert into public.notifications (user_id, kind, report_id)
      values (new.author_id, 'published', new.id);
    end if;
  end if;
  return new;
end $$;
create trigger reports_published after insert or update of status on public.reports
  for each row execute function private.on_report_published();

-- Reactions: confirm, dispute, like. Each person sees only their own.
create table public.reactions (
  report_id bigint not null references public.reports(id) on delete cascade,
  user_id   text not null default auth.uid() references auth."user"(id) on delete cascade,
  kind      text not null check (kind in ('confirm', 'dispute', 'like')),
  primary key (report_id, user_id, kind)
);
grant select, delete on public.reactions to authenticated;
grant insert (report_id, kind) on public.reactions to authenticated;
alter table public.reactions enable row level security;
create policy "reactions_own_select" on public.reactions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "reactions_own_insert" on public.reactions for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "reactions_own_delete" on public.reactions for delete to authenticated
  using ((select auth.uid()) = user_id);

create function private.on_reaction() returns trigger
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
    insert into public.notifications (user_id, kind, report_id) values (author, r.kind, r.report_id);
    if r.kind = 'confirm' then
      perform private.award(r.user_id, 'confirm', r.report_id::text, 5, 5);
    end if;
  end if;
  return r;
end $$;
create trigger reactions_count after insert or delete on public.reactions
  for each row execute function private.on_reaction();

-- Replies are free text, so they are screened like reports.
create table public.replies (
  id          bigint generated always as identity primary key,
  report_id   bigint not null references public.reports(id) on delete cascade,
  author_id   text not null default auth.uid() references auth."user"(id) on delete cascade,
  body        text not null check (char_length(btrim(body)) between 2 and 280),
  status      text not null default 'pending' check (status in ('published', 'pending', 'hidden')),
  screened_at timestamptz,
  hold_reason text,
  created_at  timestamptz not null default now()
);
create index replies_report_idx on public.replies (report_id, created_at);
create index replies_author_idx on public.replies (author_id, created_at desc);
grant select (id, report_id, body, status, hold_reason, created_at) on public.replies to anon, authenticated;
grant insert (report_id, body) on public.replies to authenticated;
grant update (status, hold_reason) on public.replies to authenticated;
alter table public.replies enable row level security;
create policy "replies_read_published" on public.replies for select to anon, authenticated
  using (status = 'published');
create policy "replies_read_editor" on public.replies for select to authenticated
  using ((select private.is_editor()));
create policy "replies_insert_own" on public.replies for insert to authenticated
  with check ((select auth.uid()) = author_id);
create policy "replies_review" on public.replies for update to authenticated
  using ((select private.is_editor())) with check ((select private.is_editor()));

create function private.on_reply() returns trigger
language plpgsql security definer set search_path = '' as $$
declare author text;
begin
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtextextended(new.author_id, 1));
    if (select count(*) from public.replies where author_id = new.author_id
        and created_at > now() - interval '1 hour') >= 20 then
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
      insert into public.notifications (user_id, kind, report_id) values (author, 'reply', new.report_id);
    end if;
  end if;
  return new;
end $$;
create trigger replies_prepare before insert on public.replies
  for each row execute function private.on_reply();
create trigger replies_count after update of status on public.replies
  for each row execute function private.on_reply();

-- Profiles and follows
grant select (username, province, xp, followers, created_at) on public.profiles to anon, authenticated;
grant insert (username, province) on public.profiles to authenticated;
grant update (province) on public.profiles to authenticated;
alter table public.profiles enable row level security;
create policy "profiles_read" on public.profiles for select to anon, authenticated using (true);
create policy "profiles_insert_own" on public.profiles for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "profiles_update_own" on public.profiles for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create function public.my_profile() returns table (username text, province text, xp int, followers int)
language sql stable security definer set search_path = '' as $$
  select username, province, xp, followers from public.profiles where user_id = auth.uid()
$$;
revoke execute on function public.my_profile() from public;
grant execute on function public.my_profile() to authenticated;

create table public.follows (
  user_id  text not null default auth.uid() references auth."user"(id) on delete cascade,
  username text not null references public.profiles(username) on delete cascade,
  primary key (user_id, username)
);
grant select, delete on public.follows to authenticated;
grant insert (username) on public.follows to authenticated;
alter table public.follows enable row level security;
create policy "follows_own_select" on public.follows for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "follows_own_insert" on public.follows for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "follows_own_delete" on public.follows for delete to authenticated
  using ((select auth.uid()) = user_id);

create function private.on_follow() returns trigger
language plpgsql security definer set search_path = '' as $$
declare f public.follows := case when tg_op = 'DELETE' then old else new end;
begin
  update public.profiles set followers =
    (select count(*) from public.follows where username = f.username) where username = f.username;
  if tg_op = 'INSERT' then
    insert into public.notifications (user_id, kind)
    select user_id, 'follow' from public.profiles where username = f.username and user_id <> f.user_id;
  end if;
  return f;
end $$;
create trigger follows_count after insert or delete on public.follows
  for each row execute function private.on_follow();

-- "Estoy bien": readable only by someone who has the private link.
create table public.check_ins (
  token      uuid primary key default gen_random_uuid(),
  user_id    text not null unique default auth.uid() references auth."user"(id) on delete cascade,
  state      text not null check (state in ('safe', 'help')),
  province   text not null,
  updated_at timestamptz not null default now()
);
grant select, delete on public.check_ins to authenticated;
grant insert (state, province), update (state, province) on public.check_ins to authenticated;
alter table public.check_ins enable row level security;
create policy "check_ins_own_select" on public.check_ins for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "check_ins_own_insert" on public.check_ins for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "check_ins_own_update" on public.check_ins for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "check_ins_own_delete" on public.check_ins for delete to authenticated
  using ((select auth.uid()) = user_id);
create function private.touch() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger check_ins_touch before update on public.check_ins
  for each row execute function private.touch();

create function public.read_check_in(link uuid)
returns table (state text, province text, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select state, province, updated_at from public.check_ins where token = link
$$;
grant execute on function public.read_check_in(uuid) to anon, authenticated;

-- Official alerts, published by editors with a source.
create table public.alerts (
  id         bigint generated always as identity primary key,
  title      text not null check (char_length(title) between 5 and 120),
  body       text not null check (char_length(body) between 5 and 600),
  source_url text not null check (source_url ~ '^https://'),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);
grant select on public.alerts to anon, authenticated;
grant insert (title, body, source_url), update (active) on public.alerts to authenticated;
alter table public.alerts enable row level security;
create policy "alerts_read" on public.alerts for select to anon, authenticated using (active);
create policy "alerts_read_editor" on public.alerts for select to authenticated
  using ((select private.is_editor()));
create policy "alerts_insert" on public.alerts for insert to authenticated
  with check ((select private.is_editor()));
create policy "alerts_update" on public.alerts for update to authenticated
  using ((select private.is_editor())) with check ((select private.is_editor()));

-- Officials registry: editors only write; every public entry has a source.
create table public.officials (
  id          bigint generated always as identity primary key,
  full_name   text not null check (char_length(full_name) between 3 and 120),
  role        text not null check (char_length(role) between 3 and 120),
  institution text not null check (char_length(institution) between 3 and 160),
  allegation  text not null check (char_length(allegation) between 10 and 1000),
  alleged_by  text not null check (char_length(alleged_by) between 3 and 160),
  source_url  text not null check (source_url ~ '^https://'),
  published   boolean not null default false,
  created_at  timestamptz not null default now()
);
grant select on public.officials to anon, authenticated;
grant insert (full_name, role, institution, allegation, alleged_by, source_url, published),
      update (full_name, role, institution, allegation, alleged_by, source_url, published),
      delete on public.officials to authenticated;
alter table public.officials enable row level security;
create policy "officials_read" on public.officials for select to anon, authenticated using (published);
create policy "officials_editor" on public.officials for all to authenticated
  using ((select private.is_editor())) with check ((select private.is_editor()));

-- Private tips and correction requests. Only editors read them.
create table public.submissions (
  id         bigint generated always as identity primary key,
  user_id    text not null default auth.uid() references auth."user"(id) on delete cascade,
  kind       text not null check (kind in ('tip', 'correction')),
  body       text not null check (char_length(btrim(body)) between 10 and 1500),
  source_url text check (source_url ~ '^https://'),
  created_at timestamptz not null default now()
);
grant select, delete on public.submissions to authenticated;
grant insert (kind, body, source_url) on public.submissions to authenticated;
alter table public.submissions enable row level security;
create policy "submissions_insert" on public.submissions for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "submissions_editor_read" on public.submissions for select to authenticated
  using ((select private.is_editor()));
create policy "submissions_editor_delete" on public.submissions for delete to authenticated
  using ((select private.is_editor()));
create function private.limit_submissions() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id, 2));
  if (select count(*) from public.submissions where user_id = new.user_id
      and created_at > now() - interval '1 day') >= 5 then
    raise exception 'submission_rate_limit';
  end if;
  return new;
end $$;
create trigger submissions_limit before insert on public.submissions
  for each row execute function private.limit_submissions();

create function public.whoami() returns text language sql stable set search_path = '' as $$
  select auth.uid()
$$;
grant execute on function public.whoami() to authenticated;
