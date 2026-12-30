-- supabase/migrations/20261230235000_add_party_event_type.sql
-- A new type of event, "Parties & nightlife" (the owner's side, 2026-12-30).
-- The list lives in src/lib/events.ts (EVENT_CATEGORIES); this CHECK must
-- match it. No event changes.
--
-- Run this in the Supabase SQL Editor BEFORE deploying the code.
-- Safe to run more than once.

alter table public.events drop constraint if exists events_category_check;
alter table public.events add constraint events_category_check
  check (category is null or category in (
    'sports', 'culture', 'festival', 'family', 'food', 'community', 'party', 'other'
  ));
