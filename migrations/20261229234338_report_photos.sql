-- One optional photo per report. The file lives in private storage.
alter table public.reports add column photo text
  check (photo ~ '^photos/[0-9a-f-]{36}\.jpg$');
create unique index reports_photo_idx on public.reports (photo) where photo is not null;
grant select (photo), insert (photo) on public.reports to authenticated;
grant select (photo) on public.reports to anon;

create or replace function private.prepare_report() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.lat := round(new.lat / 0.02) * 0.02;
  new.lng := round(new.lng / 0.02) * 0.02;
  if new.category in ('protest', 'detention', 'abuse', 'harassment') then
    new.lat := null;
    new.lng := null;
    new.signature := null;
    -- Faces and places in a photo could identify someone.
    new.photo := null;
  end if;
  if new.signature is not null then
    select username into new.signature from public.profiles
     where username = new.signature and user_id = new.author_id;
  end if;
  -- Text and pictures wait for review.
  new.status := case when new.body is null and new.photo is null then 'published' else 'pending' end;
  return new;
end $$;

create or replace view public.report_feed with (security_invoker = true) as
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
       end as trust,
       photo
  from public.reports;

-- Upload allowance, spent by the server before it stores a file.
create function public.take_photo_slot(who text) returns boolean
language sql security definer set search_path = '' as $$
  select private.count_post(who, 'photo', 5)
$$;
revoke execute on function public.take_photo_slot(text) from public, anon, authenticated;
grant execute on function public.take_photo_slot(text) to service_role;
