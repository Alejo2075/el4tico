-- Community reports. Safety rules are enforced here so no client can skip them.
create schema private;

create table public.reports (
  id         bigint generated always as identity primary key,
  author_id  text not null default auth.uid() references auth."user"(id) on delete cascade,
  category   text not null check (category in (
               'electricity', 'water', 'internet', 'transport', 'supplies', 'health',
               'strike_damage', 'urgent_help', 'shelter',
               'protest', 'detention', 'abuse', 'harassment')),
  body       text not null check (char_length(btrim(body)) between 5 and 500),
  province   text not null check (province in (
               'pri', 'art', 'hab', 'may', 'mtz', 'cfg', 'vcl', 'ssp',
               'cav', 'cmg', 'ltu', 'hol', 'gra', 'scu', 'gtm', 'ijv')),
  lat        numeric(5, 2) check (lat between 19 and 24),
  lng        numeric(5, 2) check (lng between -86 and -73),
  status     text not null default 'published' check (status in ('published', 'pending', 'hidden')),
  created_at timestamptz not null default now(),
  check ((lat is null) = (lng is null))
);

create index reports_feed_idx on public.reports (created_at desc) where status = 'published';
create index reports_author_idx on public.reports (author_id, created_at desc);

-- Rounds the location to a grid of about 2 km and decides what needs review.
create function private.prepare_report() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.lat := round(new.lat / 0.02) * 0.02;
  new.lng := round(new.lng / 0.02) * 0.02;
  if new.category in ('protest', 'detention', 'abuse', 'harassment') then
    new.lat := null;
    new.lng := null;
    new.status := 'pending';
  elsif new.category = 'strike_damage' then
    new.status := 'pending';
  end if;
  return new;
end $$;

-- Definer: the author column is not readable by the role that inserts.
create function private.limit_report_rate() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.reports
      where author_id = new.author_id and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'report_rate_limit';
  end if;
  return new;
end $$;

create trigger reports_prepare before insert on public.reports
  for each row execute function private.prepare_report();
create trigger reports_rate_limit before insert on public.reports
  for each row execute function private.limit_report_rate();

alter table public.reports enable row level security;

create policy "reports_read_published" on public.reports for select
  to anon, authenticated using (status = 'published');
create policy "reports_insert_own" on public.reports for insert
  to authenticated with check ((select auth.uid()) = author_id);

-- Column grants: nobody can read the author, and nobody can choose status or time.
grant select (id, category, body, province, lat, lng, status, created_at)
  on public.reports to anon, authenticated;
grant insert (category, body, province, lat, lng) on public.reports to authenticated;
