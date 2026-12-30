-- A debate the editor took down is unreadable, also for its host and members.
create or replace function private.can_read_debate(debate bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.debates d
     where d.id = debate and d.status <> 'hidden' and d.closes_at > now() - interval '7 days'
       and coalesce(private.my_debate_state(d.id), '') <> 'banned'
       and ((d.visibility = 'public' and d.status = 'published')
            or private.my_debate_state(d.id) = 'member'))
$$;

drop policy "debates_read_joined" on public.debates;
create policy "debates_read_joined" on public.debates for select to authenticated
  using (status <> 'hidden' and closes_at > now() - interval '7 days'
         and private.my_debate_state(id) in ('member', 'requested', 'invited'));

create or replace function public.my_debates()
returns table (id bigint, title text, visibility text, status text, closes_at timestamptz,
               members int, messages int, state text, hosting boolean, requests int)
language sql stable security definer set search_path = '' as $$
  select d.id, d.title, d.visibility, d.status, d.closes_at, d.members, d.messages, m.state,
         d.host_id = auth.uid(),
         case when d.host_id = auth.uid() then
           (select count(*)::int from public.debate_members r where r.debate_id = d.id and r.state = 'requested')
         else 0 end
    from public.debate_members m join public.debates d on d.id = m.debate_id
   where m.user_id = auth.uid() and m.state <> 'banned' and d.status <> 'hidden'
     and d.closes_at > now() - interval '7 days'
   order by d.closes_at desc
   limit 50
$$;

-- A report the editor has looked at leaves the queue and does not come back.
alter table public.debate_messages add column reviewed_at timestamptz;

create or replace function public.reported_messages()
returns table (id bigint, body text)
language sql stable security definer set search_path = '' as $$
  select m.id, m.body from public.debate_messages m
   where m.status = 'published' and m.reported_at is not null and m.reviewed_at is null
     and private.is_editor()
   order by m.reported_at limit 50
$$;

create function public.dismiss_report(message bigint)
returns void language sql security definer set search_path = '' as $$
  update public.debate_messages m set reviewed_at = now()
   where m.id = message and m.reported_at is not null and private.is_editor()
$$;
revoke execute on function public.dismiss_report(bigint) from public, anon;
grant execute on function public.dismiss_report(bigint) to authenticated;
