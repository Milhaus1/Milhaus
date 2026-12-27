-- supabase/migrations/20261228120000_add_traffic_counter.sql
-- Traffic counter for everyone who posts (Charlie's side, 2026-12-28): how
-- often an ad was viewed and how often someone tapped WhatsApp, Email,
-- Call or Website on it, so dealers and landlords can see what Milhaus
-- brings them. Shown in My listings and, per seller, in Admin → Traffic.
--
-- One row per ad per day with plain counts. Nothing about the visitor is
-- stored: no IP address, no user, no time of day. `listings.view_count`
-- (the all-time total) stays as it is.
--
-- Counting goes through record_traffic(), which only the site's server may
-- call (src/app/api/track/route.ts). Reading follows Row Level Security:
-- owners see their own ads, admins see all.
--
-- Run this in the Supabase SQL Editor BEFORE deploying the code.
-- Safe to run more than once.

create table if not exists public.traffic_daily (
  day date not null,
  listing_id uuid references public.listings (id) on delete cascade,
  business_id uuid references public.businesses (id) on delete cascade,
  views integer not null default 0,
  whatsapp integer not null default 0,
  email integer not null default 0,
  phone integer not null default 0,
  website integer not null default 0,
  constraint traffic_daily_one_target check (num_nonnulls(listing_id, business_id) = 1)
);

create unique index if not exists traffic_daily_listing_day
  on public.traffic_daily (listing_id, day) where listing_id is not null;
create unique index if not exists traffic_daily_business_day
  on public.traffic_daily (business_id, day) where business_id is not null;

alter table public.traffic_daily enable row level security;

drop policy if exists "traffic: owners read their own" on public.traffic_daily;
create policy "traffic: owners read their own"
  on public.traffic_daily for select to authenticated
  using (
    exists (select 1 from public.listings l where l.id = listing_id and l.owner_id = auth.uid())
    or exists (select 1 from public.businesses b where b.id = business_id and b.owner_id = auth.uid())
  );

drop policy if exists "traffic: admins read all" on public.traffic_daily;
create policy "traffic: admins read all"
  on public.traffic_daily for select to authenticated
  using (public.is_admin());

grant select on public.traffic_daily to authenticated;
grant all on public.traffic_daily to service_role;

-- Adds one view or click. Ignores ads that aren't live, and the owner's or
-- an admin's own visits.
create or replace function public.record_traffic(p_kind text, p_id uuid, p_event text, p_viewer uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_owner uuid;
  v_day date := (now() at time zone 'Europe/Berlin')::date;
begin
  if p_event not in ('view', 'whatsapp', 'email', 'phone', 'website') then
    return;
  end if;

  if p_kind = 'listing' then
    select owner_id into v_owner from public.listings where id = p_id and status = 'active';
  elsif p_kind = 'business' then
    select owner_id into v_owner from public.businesses where id = p_id and status = 'active' and is_active;
  end if;
  if not found or p_kind not in ('listing', 'business') then
    return;
  end if;
  if p_viewer is not null and (
    p_viewer = v_owner
    or exists (select 1 from public.profiles where id = p_viewer and role::text in ('admin', 'owner'))
  ) then
    return;
  end if;

  if p_kind = 'listing' then
    insert into public.traffic_daily as d (day, listing_id, views, whatsapp, email, phone, website)
    values (v_day, p_id, (p_event = 'view')::int, (p_event = 'whatsapp')::int, (p_event = 'email')::int, (p_event = 'phone')::int, (p_event = 'website')::int)
    on conflict (listing_id, day) where listing_id is not null do update set
      views = d.views + excluded.views, whatsapp = d.whatsapp + excluded.whatsapp, email = d.email + excluded.email,
      phone = d.phone + excluded.phone, website = d.website + excluded.website;
  else
    insert into public.traffic_daily as d (day, business_id, views, whatsapp, email, phone, website)
    values (v_day, p_id, (p_event = 'view')::int, (p_event = 'whatsapp')::int, (p_event = 'email')::int, (p_event = 'phone')::int, (p_event = 'website')::int)
    on conflict (business_id, day) where business_id is not null do update set
      views = d.views + excluded.views, whatsapp = d.whatsapp + excluded.whatsapp, email = d.email + excluded.email,
      phone = d.phone + excluded.phone, website = d.website + excluded.website;
  end if;
end;
$$;

revoke all on function public.record_traffic(text, uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.record_traffic(text, uuid, text, uuid) to service_role;

-- Totals per ad for one seller: the last p_days days (today included) and
-- the same number of days before. Runs with the caller's own rights, so
-- the policies above decide what it can see.
create or replace function public.traffic_per_ad(p_owner uuid, p_days integer)
returns table (
  kind text, ad_id uuid, views bigint, whatsapp bigint, email bigint, phone bigint, website bigint,
  prev_views bigint, prev_contacts bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with today as (select (now() at time zone 'Europe/Berlin')::date as d)
  select
    case when t.listing_id is not null then 'listing' else 'business' end,
    coalesce(t.listing_id, t.business_id),
    coalesce(sum(t.views) filter (where t.day > today.d - p_days), 0),
    coalesce(sum(t.whatsapp) filter (where t.day > today.d - p_days), 0),
    coalesce(sum(t.email) filter (where t.day > today.d - p_days), 0),
    coalesce(sum(t.phone) filter (where t.day > today.d - p_days), 0),
    coalesce(sum(t.website) filter (where t.day > today.d - p_days), 0),
    coalesce(sum(t.views) filter (where t.day <= today.d - p_days), 0),
    coalesce(sum(t.whatsapp + t.email + t.phone + t.website) filter (where t.day <= today.d - p_days), 0)
  from public.traffic_daily t
  cross join today
  left join public.listings l on l.id = t.listing_id
  left join public.businesses b on b.id = t.business_id
  where t.day > today.d - 2 * p_days
    and coalesce(l.owner_id, b.owner_id) = p_owner
  group by t.listing_id, t.business_id
$$;

-- Admin → Traffic: totals per seller. Also under the caller's own rights:
-- anyone but an admin only ever gets their own row.
create or replace function public.traffic_per_seller(p_days integer)
returns table (
  owner_id uuid, ads bigint, views bigint, whatsapp bigint, email bigint, phone bigint, website bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    coalesce(l.owner_id, b.owner_id),
    count(distinct coalesce(t.listing_id, t.business_id)),
    sum(t.views), sum(t.whatsapp), sum(t.email), sum(t.phone), sum(t.website)
  from public.traffic_daily t
  left join public.listings l on l.id = t.listing_id
  left join public.businesses b on b.id = t.business_id
  where t.day > (now() at time zone 'Europe/Berlin')::date - p_days
    and coalesce(l.owner_id, b.owner_id) is not null
  group by 1
$$;

revoke all on function public.traffic_per_ad(uuid, integer) from public, anon;
revoke all on function public.traffic_per_seller(integer) from public, anon;
grant execute on function public.traffic_per_ad(uuid, integer) to authenticated;
grant execute on function public.traffic_per_seller(integer) to authenticated;

notify pgrst, 'reload schema';
