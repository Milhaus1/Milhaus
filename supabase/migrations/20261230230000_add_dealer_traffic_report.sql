-- supabase/migrations/20261230230000_add_dealer_traffic_report.sql
-- Traffic report for a dealer (the owner's side, 2026-12-30): a private
-- link, made in Admin → Dealers, that shows a dealer the views and contact
-- clicks on their ads without signing in, so they see what Milhaus brings
-- them. Whoever has the link can read those numbers and nothing else; a new
-- link makes the old one stop working. Empty: no link.
--
-- Run this in the Supabase SQL Editor BEFORE deploying the code.
-- Safe to run more than once.

alter table public.dealers add column if not exists report_token uuid;
create unique index if not exists dealers_report_token on public.dealers (report_token) where report_token is not null;

-- The report is read by the site's server, after it has checked the link.
grant execute on function public.traffic_per_ad(uuid, integer) to service_role;

notify pgrst, 'reload schema';
