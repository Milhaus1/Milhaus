-- supabase/migrations/20261231110000_add_event_german_title.sql
-- An event's German name, shown small and gray under its English title (the
-- owner's side, 2026-12-31): "Spring Festival" alone doesn't tell people
-- it's the Frühlingsfest, a name many Americans here know. Optional.
--
-- Run this in the Supabase SQL Editor BEFORE deploying the code.
-- Safe to run more than once.

alter table public.events add column if not exists title_german text;

notify pgrst, 'reload schema';
