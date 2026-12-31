<!-- CLAUDE.md -->
# Milhaus — Project Brief

Read this before changing anything. It's for any developer (or AI coding
assistant) working on the site: what Milhaus is, the rules that must not be
broken, and the decisions behind the way it works. [README.md](./README.md)
covers setup, the full data model and deployment.

## What this is

**Milhaus** (www.milhaus.de — always written with a capital M) is a
marketplace for Americans living in Germany: U.S. military members, DoD
civilians, their families and expats. It has six sections:

- **Homes** — for rent and for sale, posted by landlords and by families
  moving out (PCS). One Homes page with a For rent | For sale switch.
- **Cars** — often U.S.-spec cars sold before a move (prices in US dollars).
- **Services** — a directory of military-friendly local businesses.
- **Buy & Sell** — items people sell themselves (furniture, electronics,
  PCS move-out sales), at `/products`. Retired for Special Offers on
  2026-10-26 and brought back beside it on 2026-12-12 at the boss's
  request.
- **Special Offers** — paid promotion cards from local businesses.
- **Events** — what's on, by day. The owner adds events; anyone can send one
  in for free, and it appears once he approves it.

The site earns money from posting fees, 30-day renewals and ad spots (banner,
Cars sidebar, Special Offers), all priced by the owner in Admin → Pricing.

**Owner:** Charlie. He is non-technical and runs the site alone from `/admin`
— there's no routine approval queue, but he manages prices, ads, invoices,
businesses, consent, events and takedowns. Every admin tool must be usable without a
developer. Terry built the site and is handing it over; after that, Charlie
may hire someone else to change it.

## Rules that must not be broken

1. **No Housing Office affiliation — ever.** After a meeting with the on-base
   Housing Office (2026-11-04), nothing on the site may suggest the Housing
   Office lists, approves or endorses a home: no stamp, no "Housing Approved"
   badge or filter, no "housing office listing" label, no such wording in
   copy, metadata or `public/llms.txt`. The `listings.source` column and the
   `housing_office_partner` role still exist in the database for history, but
   every listing is `self_listed` and nothing may set or show the other value.
2. **No business is listed without its own consent.** Listing a business
   without the owner's permission is illegal in Germany. A business goes live
   only after the business itself confirms (email link) or Charlie records
   paper/verbal consent — payment alone is never enough. See
   `src/lib/businesses-queries.ts` (`tryActivateBusiness`).
3. **Every source file starts with a comment giving its own path**, e.g.
   `// src/app/[locale]/cars/page.tsx`. Hard requirement.
4. **Keep the "why" comments, and keep them true.** Comments record whose
   request a piece of code was, what was decided and what broke before (e.g.
   "Charlie's ask, 2026-11-04"). They're the project's memory for Terry, for
   anyone reading the code on GitHub, and for whoever maintains it next.
   Write them so a stranger can follow them; when code changes, update its
   comment; never strip them out in a clean-up.
5. **Never commit secrets.** Keys live in `.env.local` (git-ignored) and in
   Vercel's environment variables. `.env.example` documents them. Charlie's
   GitHub copy (Milhaus1/Milhaus, the one the live site deploys from) is
   public; Terry's copy (TerryL1971/Milhaus) was made private on 2026-12-11.
   Treat every commit as public either way: anything pushed to Charlie's
   copy can be read by anyone.
6. **Structured data goes through `jsonLdHtml`** (`src/lib/seo.ts`), never
   plain `JSON.stringify` in a `<script>`: it contains what visitors typed.

## How the site works (decisions to respect)

- **Payment is the gate, not review.** A listing goes live as soon as it's
  paid for, or immediately if posting is free (free category, a promotion
  Charlie runs from Admin → Promotion — all or some categories, with dates
  and its own banner text — or a user who ticked "I'm an individual").
  There is no manual approval step; Charlie takes down anything abusive
  afterwards. The green banner shows only while a promotion runs.
- **Every listing lasts 30 days.** A daily Vercel Cron job
  (`/api/cron/expire-listings`) takes it down, emails the owner 3 days
  before, and renewing costs the posting fee again. Charlie can grant a free
  30 days from Admin.
- **Homes for sale** are `type = 'rental'` listings with `offer_type =
  'sale'` — they share every home feature. They never show "Pet friendly" or
  "Available to" (anyone can buy a house). Homes for rent may be "US Military
  only" or "US Military & Expats".
- **Temporary living** (2026-11-25) is the third Homes tab: `offer_type =
  'temporary'`, furnished short stays priced **per night** (still stored in
  `price_eur_month`), with `max_guests` / `min_nights`, its own posting price
  and a Guests filter. Built for the many temporary-living companies near the
  bases; "Copy" on My Listings starts a new home from an existing one. Never
  label these "TLA approved" (rule 1).
- **Base filter on Homes = distance** (2026-11-25): a home shows under a base
  when it's within 30 or 50 km (visitor's choice, 50 default) or its lister
  picked that base. Homes are placed on the map from their address via
  OpenStreetMap (`src/lib/geocode.ts`) after each save, with a daily cron
  catch-up; base positions live in `src/lib/bases.ts`.
- **A home's address** (the owner's side, 2026-12-31): postal code and city
  are required, the street isn't: without it the page and its Google map
  (`src/components/place-map.tsx`, in the Location section) show only the
  area. A postal code typed into the wrong field is moved
  (`src/lib/home-address.ts`).
- **Homes filters are like Cars'** (the owner's side, 2026-12-31): For rent |
  For sale | Temporary with counts (never a 0) in the same white bar as the filters,
  every choice works at once, shows as a chip and lives in the address.
  Shared pieces: `src/components/filter-parts.tsx`. The header is a drawn
  evening street (`public/homes/header-evening.svg`), like Cars' and Events'. A price filter never
  hides "price on request"; those come after the ones with a price.
- **All sections look alike** (the owner's side, 2026-12-31): Buy & Sell,
  Special Offers and Services got the look of Cars, Homes and Events: a
  drawn evening scene as header, low on purpose (`src/components/page-hero.tsx`,
  `public/<section>/header-evening.svg`), categories as navy tiles
  (`src/components/type-tiles.tsx`, `category-icons.tsx`; no 0 on a tile)
  and the same instant filter bar. Special Offers has no tiles or bar while
  there are few ads, but a light strip ("Tell them Milhaus sent you"), so its banners
  don't touch the picture. All headers have the same size. Services shows only kinds that have a business, and
  its rating and "English friendly" filters only once a business has one.
- **Map of all homes: later** (the owner's side, 2026-12-31): a "List | Map"
  switch on Homes was previewed and liked, but put off until there are more
  homes: with 33, nearly all near Ramstein and without a price, it would
  look empty. Suggested: from about 80 to 100, at least 20 of them around
  Stuttgart. Plan: MapLibre with OpenFreeMap (free, no key), loaded after a
  tap; nearby homes grouped, prices on the pins, the bases marked, a circle
  instead of a pin for homes without a street. Positions are already there
  (`listings.latitude` / `longitude`).
- **Bulk car upload** (2026-12-07): `/post-car/bulk`, linked from Post a
  car, takes a JSON file of cars (format: `docs/car-feed.md`). Each new
  car is its own ad and its own charge (the "I'm an individual" free pass
  doesn't apply); re-uploading a stock number updates that ad for free.
  Photos are copied from the dealer's https links into our storage.
  A raw DealerTeam stock export (link or file) is read directly
  (2026-12-22): only Retail Ready cars not on Sales Hold are posted
  (`src/lib/dealerteam-feed.ts`).
- **Dealers run by Charlie** (2026-12-28): in Admin → Dealers he sets up a
  larger dealer (profile, contact details, their written OK) and loads
  their inventory from a JSON link every night, or from a file. Each dealer
  is a normal account of its own, so ads show the dealer and enquiries go
  to them. Their ads are free (billed directly). They can only sign in once
  he allows it, and then see just their own My listings
  (`src/lib/dealers.ts`, `src/app/admin/dealers/`).
  Logo and banner are uploaded there too (2026-12-30), made smaller in the
  browser first (`src/components/dealer-picture-field.tsx`). Dealers' logos
  are square with rounded corners like the businesses'; people stay round
  (`src/components/avatar.tsx`).
- **Cars page order** (2026-12-28): sellers are mixed at random on every
  visit, one car per seller per round, so no dealer owns the first row
  (`src/lib/mix-sellers.ts`). A visitor's favorites still come first, and
  picking a base still sorts nearest first.
  A visitor can also sort by price, newest ad, year or mileage
  (2026-12-29, `src/lib/sort-cars.ts`); then that order alone counts.
- **Cars page filters** (the owner's side, 2026-12-30): a drawn evening scene as header,
  types as navy tiles with a cream side view and an edge in the type's color
  (`src/components/car-type-icon.tsx`), one bar with "New & used | New |
  Used", and no "Apply": every choice works at once, shows as a chip and
  lives in the address (`src/components/cars-grid.tsx`). A car that doesn't
  say new or used counts as used. Dealers often send no body type, so
  well-known models are recognized for filtering only (`bodyTypeOf`).
- **A car's, home's and item's page** (the owner's side, 2026-12-30: "needs
  a bit more life") share `src/components/detail-page.tsx`:
  large photos to swipe (`src/components/photo-showcase.tsx`), up to nine
  facts with icons, text with check marks (`rich-text.tsx`), similar ads
  (`src/lib/similar-listings.ts`). A car's power, fuel, drive and warranty are read from the seller's own title and
  text (`src/lib/car-highlights.ts`); only what's literally there is shown.
  On a phone, price and a contact button stay at the bottom.
- **Finance & insurance requests** (the owner's side, 2026-12-30): on a
  car's page, "Get pre-approved" and "Get an insurance quote" open a short form
  (`/cars/[id]/finance|insurance`; a third, "cost estimate", was dropped) that
  emails the buyer's name, age and contact details and the ad's facts
  (`src/lib/quote-message.ts`) to a company from Admin → Finance &
  insurance, or opens WhatsApp. A button shows only while there's a company
  for it. The buyer must tick their consent, and **who asked is never
  stored** (`quote_requests` has only counts). Milhaus gives no rates or
  advice: arranging loans or insurance needs a licence in Germany.
- **Traffic counter** (2026-12-28): every seller sees views and contact
  clicks (WhatsApp, Email, Phone, Website) on their live ads in My
  listings, admins per seller in Admin → Traffic. Daily counts only, in
  `traffic_daily`; nothing about the visitor is stored, on our side or
  theirs. Everyone counts except those who declined on the cookie banner
  (2026-12-30; before, only those who accepted), as the privacy policy (2.6)
  and the banner say. A dealer can get their numbers by a private link from
  Admin → Dealers (`/traffic-report/[token]`), no sign-in. Mark a new contact link with `data-contact`
  (`src/components/traffic-tracker.tsx`).
- **Events are counted too** (2026-12-31): the Events page, each event and
  its links, in `event_traffic`, shown in Admin → Events
  (`src/lib/event-traffic.ts`). Deleting an event keeps its counts in the total.
- **Post sections** (Charlie's layout email, 2026-12-14): pages show
  titled sections instead of one block of text. Homes: About the home |
  Location | Good to know. Cars: About this car | Features & equipment
  (one per line, two columns) | Good to know. Businesses: About us |
  Services | How to book. Buy & Sell items: About this item | Details |
  Good to know. Events (Admin → Events): About the event | Location |
  Good to know. The first is the old `description`, so older
  posts show just that; the rest are optional (`src/components/post-sections.tsx`).
  A home can also have a WhatsApp number ("Message on WhatsApp") and a
  link to the same home on the lister's own website.
- **Detail-page layout** (from Charlie's mockups, 2026-12-14): every detail
  page (home, car, item, business, event) has the title, then a sticky
  sidebar on the right with price/key facts and the contact buttons
  (WhatsApp, Email, Call, Website), then boxed facts with icons, then the
  sections. On a phone the sidebar comes straight after the title. Cars
  show an "Also advertised at" box of bases; businesses show "More
  military-friendly businesses near {base}". Shared pieces live in
  `src/components/detail-layout.tsx` and `src/components/listing-contact.tsx`.
- **One homepage row for all homes** (the owner's side, 2026-12-29):
  "Homes & Temporary Living", one line, with at least one for rent, one short
  stay and one for sale. Temporary
  living had its own row from 2026-12-14. The navy button still says
  "Homes". The businesses row is headed "Services", like its button.
  Every row's heading links to its section (2026-12-30).
- **New look** (the owner's side, 2026-12-29): calm cards everywhere — photo
  with at most one white label (`src/components/card-photo.tsx`), price,
  name and facts as plain text; no "Available" badge. The homepage has one
  headline, one search box, six navy category buttons
  (`src/components/category-links.tsx`; the header's own section links are
  left out on the homepage only, `src/components/header-links.tsx`) and rows that swipe sideways on a
  phone (`src/components/home-row.tsx`). Homes posted at €0 or €1 say
  "Price on request" (`src/lib/home-price.ts`).
- **My Milhaus** (2026-12-29): `/favorites`, the visitor's own page: saved
  ads (the heart), email alerts, stop all emails, delete it all. Signed
  out, a heart leads to sign-in.
- **Email alerts** (2026-12-29): "Email me new matches" on Homes, Cars and
  Buy & Sell saves the search as filtered; saved ads can report a lower
  price or that they're gone. Always switched on by the person, never by
  default (German law). One email a day at most, only when something is
  new (`src/lib/alerts.ts`, cron `/api/cron/email-alerts`), to the
  confirmed sign-in address only. Every email can be stopped without
  signing in (`/unsubscribe`, and Gmail's own button via
  `/api/unsubscribe`). At most 80 a day so Resend's free 100 isn't used
  up; raise `ALERT_EMAILS_PER_DAY` on a paid plan. The filter pages and
  alerts share `src/lib/saved-search.ts`. Preview in Admin → Email check.
- **Photos on Instagram / Facebook** (the owner's side, 2026-12-29): Terms
  12.3 lets Milhaus advertise with an ad's photos unless the poster ticks
  "Don't use my photos" (`src/components/social-photo-note.tsx`, saved as
  `listings.social_ok`). Null means never asked: not allowed. A dealer's
  written OK is noted in Admin → Dealers (`dealers.social_note`). Only ads in
  Admin → Instagram photos may be used.
- **My base** (2026-12-29): picked once, kept in a cookie; what's near it
  comes first on the homepage, Homes, Cars and Buy & Sell. Order only,
  nothing is hidden (`src/lib/my-base.ts`).
- **Events page** (the owner's side, 2026-12-29): a list by day.
  Longer than 7 days = "Running all season", not in the daily list; a shorter
  one is listed once, on its first day. Time of day is optional
  (`time_known`). Rules: `src/lib/event-list.ts`. Color is only
  a marker for the type (2026-12-30, "less like a kindergarten"): navy tiles
  with a cream pictogram and a colored edge, the same color as dots in the
  month calendar (`src/components/event-calendar.tsx`) and as the frame of
  each event's picture (`src/components/event-icon.tsx`); other filters sit in one bar. "Add your event" appears
  once, in the header, and never says "free". An event with a place has a
  Google map that loads only after a tap (`src/components/place-map.tsx`).
  An event's page must look right with only title, date, place and link. "Add your event"
  (`/post-event`) is free, needs no account, and waits in Admin → Events
  (`pending`) until approved.
- **Weekly events and calendar dots** (the owner's side, 2026-12-31):
  "Repeats every week" (`events.repeats_weekly`, `"repeats": "weekly"` in the
  file) puts a pub quiz on its weekday only, until its last day. In the
  calendar every event has a dot on each day it's on, long ones too, and a
  picked day lists everything on it.
- **Event files** (the owner's side, 2026-12-29): Admin → Events → Upload a
  file takes JSON with many events, written by any Claude account from the
  text on that page. Events already there are skipped, likely repeats are
  left unticked, and they wait for an OK unless he picks "online now".
  Pictures are never in the file (`src/lib/event-upload.ts`).
- **An event's German name** (the owner's side, 2026-12-31): optional
  (`events.title_german`, `titleGerman` in the file), small and gray under the
  English title everywhere, because translations like "Spring Festival" hide
  the name people know. Search finds both.
- **Card highlights:** a lister stars up to **3** features / what's-nearby
  items, and only as many as fit one line on the narrowest card. The form
  enforces it; cards never show half a label.
- **Homepage rows** show 4 cards (`CARDS_PER_ROW`, Terry 2026-11-10 — was 3); Which ads they show changes on every visit, sellers taking turns (2026-12-29); a star in Admin only adds the "Featured" label there. Every row (Homes, Cars, Buy & Sell, Businesses, Special Offers) fills empty spots with "Your … could be here" cards, never demo listings.
- **Special Offers are banners** (the owner's side, 2026-12-31; spots are to
  be sold monthly): wide 2:1, two in a row on `/offers` (a filter by
  industry appears from 12 ads on), three on the homepage, in a new order on every visit. Each is
  put together from logo, photo, colors, one sentence and a button
  (`src/components/banner-form.tsx`, in Admin → Ads and My ads; parts in
  `ad_slots.banner`, look in `src/components/ad-banner.tsx`), or uploaded
  finished at 1200 × 600. They replaced tall 5:6 posters.
- **Ads:** businesses buy spots on `/advertise` (cart + Stripe Checkout), or
  Charlie emails an itemized Stripe invoice from Admin → Ad orders. A bought
  spot's time starts when it first goes live with artwork.
- **"New" on a home** (the owner's side, 2026-12-31): every home has it by itself
  for 7 days after the first posting (`NEW_BADGE_DAYS` in
  `src/lib/listings.ts`); before, the lister had to tick it. Admin's lists show when everything was posted
  (`src/components/posted-date.tsx`).
- **Main picture** (the owner's side, 2026-12-30): in every post and edit form
  the lister taps the photo that should be the main picture
  (`src/components/photo-picker.tsx`). It's saved first in
  `listings.photos`; the first photo is the main one everywhere.
- **Photo uploads go through the server** (signed upload URLs or the
  service-role client after an ownership check). The live `listing-photos`
  storage policy refuses users' direct uploads.
- **No pop-ups** (Charlie's preference) — use an on-page message or banner.
  The one exception is the "Milhaus Service" sign-up pop-up Charlie asked
  for on 2026-11-09 (`src/components/service-popup.tsx`: after 30 seconds,
  once per visit, never over forms or legal pages). Don't add others.
- **On phones, scale elements in place** rather than moving them elsewhere
  in the layout, and check every change at phone width.

## Tech stack

- **Next.js 16** (App Router, TypeScript), React 19 — Server Components by
  default; `"use client"` only where interactivity needs it.
- **Supabase** — Postgres with Row Level Security, Auth, Storage. Security
  lives in RLS and triggers; server code uses the service-role client only
  after its own permission check.
- **Stripe** — Checkout (cart) and Invoices (ads), with Stripe's own receipts.
- **Resend** — transactional email (consent, expiry warnings, ad emails),
  best-effort: email failures never block a save.
- **Tailwind CSS v4** — theme in `src/app/globals.css`.
- **next-intl** — English (unprefixed) and German (`/de`). Every message key
  must exist in both `messages/en.json` and `messages/de.json`. `/admin`,
  `/cart` and `/consent` are English-only and live outside `[locale]`.
- **Vercel** hosting + Cron; **Sentry** errors; Vercel Analytics (only after
  cookie consent).

## Design

Colours come from Charlie's spec (Milaus_Layout-Frontpage.pdf, 2026-10-08):
navy, red and cream. They're defined once in `src/app/globals.css`:

```
--ink:         #101842   navy — header, headings, dark UI
--ink-soft:    #2C345E   softer navy — secondary text
--canvas:      #F8F7F2   cream — page background
--canvas-deep: #E6E1D2   borders, section backgrounds
--paper:       #FBFAF6   card backgrounds
--charcoal:    #22201B   body text
--olive:       #6B7353   supporting accent (status chips, focus rings)
--olive-deep:  #545A41
--brass / --rust: #7B101A   red — primary buttons and CTAs (two legacy names, one colour)
--brass-deep:  #5C0C14   red hover
```

Font: **Montserrat** for the whole site (Terry, 2026-11-21), loaded once in
`src/app/fonts.ts` and used by every root layout. The `font-display`,
`font-body` and `font-mono` classes all point at it (in `globals.css`), so
headings, text, listings and small labels share one font. It replaced
Charlie's original pairing: Libre Baskerville headings, Work Sans text and
IBM Plex Mono labels.

`design-reference/milhaus-landing-mockup.html` is the original mockup — kept
for history; the live site and Charlie's spec have moved on from it.

## Working on it

- **Database changes:** add a new, additive migration in
  `supabase/migrations/` (safe to re-run: `if not exists`, `drop … if
  exists`). The Supabase access token is not available, so migration SQL is
  pasted into the Supabase SQL Editor by hand — and code that needs a new
  column must not be deployed before that SQL has run.
- **Checks before committing:** `npx tsc --noEmit`, `npm run lint` (clean),
  and the change tried in a real browser at desktop and phone width.
- **Commits:** small, working, and pushed to `main` (Vercel deploys it).
  Progress is followed by a non-technical owner.
- **Demo content** (accounts and businesses marked "(demo)", demo listings,
  demo ads) must be removed before launch — see README → Demo data.
- **Flag, don't guess,** anything that needs a real decision from Charlie or
  Terry: prices, legal wording, domain/DNS, account settings, new copy.
