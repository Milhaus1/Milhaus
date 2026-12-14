-- supabase/migrations/20261214150000_add_event_sections.sql
-- Events get the same titled sections as homes, cars and businesses
-- (Terry, 2026-12-14, following Charlie's layout email): About the event
-- (the existing `description`) | Location | Good to know. Both new
-- sections are optional, so existing events keep their text.
-- Buy & Sell items need no migration: they use the listings columns
-- added in 20261214120000 (features_text for "Details", good_to_know).
-- Safe to re-run.

alter table public.events add column if not exists location_details text;
alter table public.events add column if not exists good_to_know text;

alter table public.events drop constraint if exists events_section_lengths;
alter table public.events add constraint events_section_lengths check (
  coalesce(length(location_details), 0) <= 5000
  and coalesce(length(good_to_know), 0) <= 5000
);

notify pgrst, 'reload schema';
