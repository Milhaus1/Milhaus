-- supabase/migrations/20261229140000_event_submissions.sql
-- The new Events page (the owner's side, 2026-12-29):
--
-- - venue: the short place shown in the list ("Haus des Waldes"), next to
--   the town (city). Optional.
-- - time_known: the time of day is optional now. When false, starts_at is
--   midnight (German time) of the first day and no time is shown.
-- - pending: sent in by a visitor with "Add your event" and not approved
--   yet. Always hidden (is_active = false) until an admin approves it in
--   Admin → Events. Visitors' events are written by the server only
--   (service role); the table's rules still let nobody but admins write.
--
-- Run this in the Supabase SQL Editor BEFORE deploying the code.
-- Safe to run more than once.

alter table public.events
  add column if not exists venue text,
  add column if not exists time_known boolean not null default true,
  add column if not exists pending boolean not null default false;

alter table public.events drop constraint if exists events_pending_is_hidden;
alter table public.events add constraint events_pending_is_hidden check (not (pending and is_active));

alter table public.events drop constraint if exists events_venue_length;
alter table public.events add constraint events_venue_length check (coalesce(length(venue), 0) <= 200);

notify pgrst, 'reload schema';
