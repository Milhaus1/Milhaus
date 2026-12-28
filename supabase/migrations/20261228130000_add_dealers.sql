-- supabase/migrations/20261228130000_add_dealers.sql
-- Dealers run from the admin account (Charlie's side, 2026-12-28): he sets
-- up a larger dealer in Admin → Dealers, with their name, picture and
-- contact details, and their inventory comes in from their JSON file. Each
-- one is an ordinary account of its own (a profiles row), so visitors see
-- the dealer as the seller and enquiries go straight to them. This table
-- holds what only admins may see or set.
--
-- Not readable by the dealer: the file's address can lead to purchase
-- costs and the like. Written by the server only (service role), after its
-- own admin check in src/app/admin/dealers/actions.ts.
--
-- Run this in the Supabase SQL Editor BEFORE deploying the code.
-- Safe to run more than once.

create table if not exists public.dealers (
  id uuid primary key references public.profiles (id) on delete cascade,
  -- The inventory file's fixed https address, and whether to load it nightly.
  feed_url text,
  import_on boolean not null default false,
  -- Off: the account can't sign in (it's banned in Supabase Auth).
  can_sign_in boolean not null default false,
  -- The dealer's OK to publish their cars, photos, logo and contact
  -- details: where it's recorded, when it was ticked and by whom.
  permission_note text not null,
  permission_at timestamptz not null default now(),
  permission_by uuid references public.profiles (id) on delete set null,
  -- The last import. running_until is a lock, so two never overlap.
  import_running_until timestamptz,
  import_tried_at timestamptz,
  import_ok_at timestamptz,
  import_result jsonb,
  created_at timestamptz not null default now(),
  constraint dealers_import_needs_url check (not import_on or feed_url is not null)
);

alter table public.dealers enable row level security;

drop policy if exists "dealers: admins read all" on public.dealers;
create policy "dealers: admins read all"
  on public.dealers for select to authenticated
  using (public.is_admin());

grant select on public.dealers to authenticated;
grant all on public.dealers to service_role;

-- A seller's WhatsApp number when it isn't their phone number (a dealer
-- with a landline). Empty: a mobile phone number is used, as before.
alter table public.profiles add column if not exists contact_whatsapp text;

-- Marks a dealer's import as running for p_seconds and returns the file's
-- address, or null if there's none or an import is already running. One
-- statement, so two starting at once can't both get it.
create or replace function public.claim_dealer_import(p_dealer uuid, p_seconds integer)
returns text
language sql
set search_path = ''
as $$
  update public.dealers
  set import_running_until = now() + make_interval(secs => p_seconds), import_tried_at = now()
  where id = p_dealer
    and feed_url is not null
    and (import_running_until is null or import_running_until < now())
  returning feed_url
$$;

revoke all on function public.claim_dealer_import(uuid, integer) from public, anon, authenticated;
grant execute on function public.claim_dealer_import(uuid, integer) to service_role;

notify pgrst, 'reload schema';
