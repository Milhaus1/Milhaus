-- supabase/migrations/20261227120000_add_feed_removed_at.sql
-- Automatic car import (2026-12-27; src/lib/car-feed-import.ts): a car
-- that drops out of the dealer's file is archived. This records that the
-- import did it, so a car that comes back (e.g. its Sales Hold ended) can
-- go live again, while one the dealer or Charlie archived by hand stays
-- down.
--
-- Run this in the Supabase SQL Editor BEFORE deploying the code.
-- Safe to run more than once.

alter table public.listings
  add column if not exists feed_removed_at timestamptz;
