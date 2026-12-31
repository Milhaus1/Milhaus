-- supabase/migrations/20261231130000_add_weekly_events.sql
-- "Repeats every week" for events (the owner's side, 2026-12-31): a pub
-- quiz every Monday was saved as one event running all year, so it showed
-- under "Running all season, go any day you like". With this ticked it's on
-- the weekday of starts_at only, every week until the day of ends_at.
--
-- Run this in the Supabase SQL Editor BEFORE deploying the code.
-- Safe to run more than once.

alter table public.events add column if not exists repeats_weekly boolean not null default false;

notify pgrst, 'reload schema';
