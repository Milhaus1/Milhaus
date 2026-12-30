-- supabase/migrations/20261230120000_add_dealer_feed_options.sql
-- How a dealer's car file is read (Charlie, 2026-12-30: "make the JSON file
-- for UCG display the 'in recon' cars too … so we can put custom json
-- readers in their profile"). Set in Admin → Dealers; read by the nightly
-- import and the upload page (src/lib/dealerteam-feed.ts, FeedReaderOptions).
-- Today: { "dealerTeamInRecon": true } also loads DealerTeam cars that are
-- still In Recon. Empty: the default reader (Retail Ready only).
--
-- Run this in the Supabase SQL Editor BEFORE deploying the code.
-- Safe to run more than once.

alter table public.dealers add column if not exists feed_options jsonb not null default '{}'::jsonb;

notify pgrst, 'reload schema';
