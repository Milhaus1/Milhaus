-- supabase/migrations/20261230160000_add_quote_partners.sql
-- "Get pre-approved", "Get an insurance quote" and "Get a cost estimate" on
-- a car's page (the owner's side, 2026-12-30): a short form that goes
-- straight to a bank or insurer the owner works with.
--
-- - quote_partners: those companies, kept in Admin → Finance & insurance.
-- - quote_requests: that a request was sent, for the counts there and to
--   stop floods. On purpose NOT who sent it: name, email and phone go to
--   the company and are never stored here. contact_hash only tells whether
--   the same address asked before, and can't be turned back into one.
--
-- Only server code reads or writes these (service role, after its own
-- admin check), so a partner's address never reaches the public API.
--
-- Run this in the Supabase SQL Editor BEFORE deploying the code.
-- Safe to run more than once.

create table if not exists public.quote_partners (
  id uuid primary key default gen_random_uuid(),
  service text not null check (service in ('finance', 'insurance', 'cost')),
  name text not null check (char_length(name) between 1 and 120),
  email text not null check (char_length(email) <= 200),
  whatsapp text check (char_length(whatsapp) <= 40),
  -- One line under the name on the form, e.g. "Answers within one day".
  note text check (char_length(note) <= 200),
  privacy_url text check (char_length(privacy_url) <= 500),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.quote_requests (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.quote_partners(id) on delete cascade,
  listing_id uuid references public.listings(id) on delete set null,
  contact_hash text not null,
  created_at timestamptz not null default now()
);
create index if not exists quote_requests_created_at_idx on public.quote_requests (created_at);
create index if not exists quote_requests_contact_idx on public.quote_requests (contact_hash, created_at);

alter table public.quote_partners enable row level security;
alter table public.quote_requests enable row level security;
revoke all on public.quote_partners, public.quote_requests from anon, authenticated;
grant all on public.quote_partners, public.quote_requests to service_role;

notify pgrst, 'reload schema';
