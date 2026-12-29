-- supabase/migrations/20261229160000_add_email_alerts.sql
-- Email alerts and "My Milhaus" (the owner's side, 2026-12-29).
--
-- - saved_searches: a search someone asked to be emailed about ("SUVs
--   under $25,000 near Stuttgart"). seen_ids are the ads already matching
--   when it was saved or already emailed, so nothing is sent twice.
--   emails_at is when they last switched it on: the proof they asked.
-- - email_settings: one row per person who switched any alert on.
--   unsubscribe_token is the secret in the unsubscribe links, so stopping
--   emails needs no sign-in. All it can do is stop emails.
-- - favorites.seen_price / seen_active: what a saved ad looked like at
--   the last daily check, to notice a lower price or an ad that's gone.
--
-- Security: people can read and delete their own rows, nothing else.
-- Everything is written by the server after checking who's signed in, so
-- nobody can put words, other people's ids or more than ten searches in
-- through the public API. Deleting an account deletes all of it.
--
-- Run this in the Supabase SQL Editor BEFORE deploying the code.
-- Safe to run more than once.

create table if not exists public.saved_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('rent', 'sale', 'temporary', 'car', 'product')),
  filters jsonb not null default '{}'::jsonb check (octet_length(filters::text) <= 4000),
  emails boolean not null default true,
  emails_at timestamptz not null default now(),
  seen_ids uuid[] not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists saved_searches_user_id_idx on public.saved_searches (user_id);

create table if not exists public.email_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  favorite_updates boolean not null default false,
  favorite_updates_at timestamptz,
  language text not null default 'en' check (language in ('en', 'de')),
  unsubscribe_token uuid not null unique default gen_random_uuid(),
  -- German dates: when this person was last looked at, and last emailed.
  checked_on date,
  sent_on date,
  created_at timestamptz not null default now()
);

alter table public.favorites
  add column if not exists seen_price numeric,
  add column if not exists seen_active boolean;

alter table public.saved_searches enable row level security;
alter table public.email_settings enable row level security;

revoke all on public.saved_searches from anon, authenticated;
revoke all on public.email_settings from anon, authenticated;
grant select (id, user_id, kind, filters, emails, created_at), delete on public.saved_searches to authenticated;
grant select (user_id, favorite_updates, language) on public.email_settings to authenticated;
grant all on public.saved_searches, public.email_settings to service_role;

drop policy if exists "saved searches: read own" on public.saved_searches;
create policy "saved searches: read own" on public.saved_searches
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "saved searches: delete own" on public.saved_searches;
create policy "saved searches: delete own" on public.saved_searches
  for delete to authenticated using (user_id = (select auth.uid()));
drop policy if exists "email settings: read own" on public.email_settings;
create policy "email settings: read own" on public.email_settings
  for select to authenticated using (user_id = (select auth.uid()));

-- Keeps the "last looked like" of saved ads up to date for everyone who
-- isn't emailed about them, so switching updates on never starts with a
-- pile of old news. For the others the daily job does it after sending.
create or replace function public.refresh_quiet_favorites()
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.favorites f
  set seen_price = l.price_eur_month, seen_active = (l.status = 'active')
  from public.listings l
  where l.id = f.listing_id
    and (f.seen_price is distinct from l.price_eur_month or f.seen_active is distinct from (l.status = 'active'))
    and not exists (
      select 1 from public.email_settings e where e.user_id = f.user_id and e.favorite_updates
    );
$$;
revoke all on function public.refresh_quiet_favorites() from public, anon, authenticated;
grant execute on function public.refresh_quiet_favorites() to service_role;

notify pgrst, 'reload schema';
