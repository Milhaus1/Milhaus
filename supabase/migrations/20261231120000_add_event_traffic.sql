-- supabase/migrations/20261231120000_add_event_traffic.sql
-- How often the Events page and each event are opened, and how often
-- someone taps Organizer's website, Add to calendar or Directions (the
-- owner's side, 2026-12-31: "if it doesn't work, I'll stop doing it at some
-- point"). Shown in Admin → Events. Same rules as the ads' counter
-- (20261228120000_add_traffic_counter.sql): plain daily counts, nothing
-- about the visitor, admins' own visits left out.
--
-- A table of its own because events have no owner. Deleting an old event
-- keeps its counts (event_id becomes empty), so the totals stay true.
--
-- Run this in the Supabase SQL Editor BEFORE deploying the code.
-- Safe to run more than once.

create table if not exists public.event_traffic (
  day date not null,
  event_id uuid references public.events (id) on delete set null,
  -- true: the Events page itself; event_id is empty then.
  is_page boolean not null default false,
  views integer not null default 0,
  website integer not null default 0,
  calendar integer not null default 0,
  directions integer not null default 0
);

create unique index if not exists event_traffic_event_day
  on public.event_traffic (event_id, day) where event_id is not null;
create unique index if not exists event_traffic_page_day
  on public.event_traffic (day) where is_page;

alter table public.event_traffic enable row level security;
revoke all on public.event_traffic from anon, authenticated;
grant select on public.event_traffic to authenticated;
grant all on public.event_traffic to service_role;

drop policy if exists "event traffic: admins read all" on public.event_traffic;
create policy "event traffic: admins read all"
  on public.event_traffic for select to authenticated
  using (public.is_admin());

-- Adds one. p_id empty: the Events page. Only the site's server may call it
-- (src/app/api/track/route.ts).
create or replace function public.record_event_traffic(p_id uuid, p_event text, p_viewer uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_day date := (now() at time zone 'Europe/Berlin')::date;
begin
  if p_event not in ('view', 'website', 'calendar', 'directions') then
    return;
  end if;
  if p_viewer is not null and exists (
    select 1 from public.profiles where id = p_viewer and role::text in ('admin', 'owner')
  ) then
    return;
  end if;

  if p_id is null then
    if p_event = 'view' then
      insert into public.event_traffic as t (day, is_page, views) values (v_day, true, 1)
      on conflict (day) where is_page do update set views = t.views + 1;
    end if;
    return;
  end if;

  if not exists (select 1 from public.events where id = p_id and is_active) then
    return;
  end if;
  insert into public.event_traffic as t (day, event_id, views, website, calendar, directions)
  values (v_day, p_id, (p_event = 'view')::int, (p_event = 'website')::int, (p_event = 'calendar')::int, (p_event = 'directions')::int)
  on conflict (event_id, day) where event_id is not null do update set
    views = t.views + excluded.views, website = t.website + excluded.website,
    calendar = t.calendar + excluded.calendar, directions = t.directions + excluded.directions;
end;
$$;

revoke all on function public.record_event_traffic(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.record_event_traffic(uuid, text, uuid) to service_role;

-- The last p_days days (today included) and the same number before.
create or replace function public.event_traffic_totals(p_days integer)
returns table (
  first_day date, page_views bigint, event_views bigint, website bigint, calendar bigint, directions bigint,
  prev_page_views bigint, prev_event_views bigint, prev_clicks bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with today as (select (now() at time zone 'Europe/Berlin')::date as d),
  t as (select e.*, e.day > today.d - p_days as now_in, e.day <= today.d - p_days and e.day > today.d - 2 * p_days as before
        from public.event_traffic e cross join today)
  select
    min(day),
    coalesce(sum(views) filter (where now_in and is_page), 0),
    coalesce(sum(views) filter (where now_in and not is_page), 0),
    coalesce(sum(website) filter (where now_in), 0),
    coalesce(sum(calendar) filter (where now_in), 0),
    coalesce(sum(directions) filter (where now_in), 0),
    coalesce(sum(views) filter (where before and is_page), 0),
    coalesce(sum(views) filter (where before and not is_page), 0),
    coalesce(sum(website + calendar + directions) filter (where before), 0)
  from t
$$;

-- Each event since counting began: events are over quickly, so a period
-- would say little.
create or replace function public.event_traffic_per_event()
returns table (event_id uuid, views bigint, website bigint, calendar bigint, directions bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select e.event_id, sum(e.views), sum(e.website), sum(e.calendar), sum(e.directions)
  from public.event_traffic e
  where e.event_id is not null
  group by e.event_id
$$;

revoke all on function public.event_traffic_totals(integer) from public, anon;
revoke all on function public.event_traffic_per_event() from public, anon;
grant execute on function public.event_traffic_totals(integer) to authenticated;
grant execute on function public.event_traffic_per_event() to authenticated;

notify pgrst, 'reload schema';
