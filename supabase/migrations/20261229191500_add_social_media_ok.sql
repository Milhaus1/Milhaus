-- supabase/migrations/20261229191500_add_social_media_ok.sql
-- May Milhaus show an ad's photos on its own Instagram and Facebook? (the
-- owner's side, 2026-12-29; Terms 12.3)
--
-- - listings.social_ok: null = never asked (every ad from before this),
--   true = posted or saved with the note next to the photos and the "Don't
--   use my photos" box left empty, false = they ticked it, or said no later.
--   social_ok_at is when, as proof.
-- - dealers.social_note: where a dealer's written OK is saved. Their cars
--   come from a file, so nobody sees the form; empty means not asked.
--
-- Not a public secret and no other rights depend on it: people set it on
-- their own ads through the rules the table already has.
--
-- Run this in the Supabase SQL Editor BEFORE deploying the code.
-- Safe to run more than once.

alter table public.listings
  add column if not exists social_ok boolean,
  add column if not exists social_ok_at timestamptz;

alter table public.dealers
  add column if not exists social_note text,
  add column if not exists social_note_at timestamptz;

notify pgrst, 'reload schema';
