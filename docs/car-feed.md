<!-- docs/car-feed.md -->
# Milhaus car file: JSON format

Bavarian Motor Cars asked Charlie (2026-12-01) whether they could list cars
automatically from a JSON feed. Terry asked for a format **open to any
dealer**, then (2026-12-07) for a way to upload many ads at once, "each ad
a separate charge". The worked example is
[public/car-feed-example.json](../public/car-feed-example.json), which the
upload page offers as a download.

## How the upload works (built 2026-12-07)

- **Post a car** has a button, "Upload many cars with JSON", to
  **/post-car/bulk** (code: `src/components/bulk-car-upload.tsx`,
  checks in `src/lib/car-feed.ts`, saving in
  `src/app/[locale]/post-car/bulk/actions.ts`).
- The dealer chooses their file, drags it onto the page, pastes the
  JSON text, or pastes an https:// link to the file (up to 20 MB; the
  server downloads it through `src/lib/safe-fetch.ts`). Every car is checked in the browser and listed as ready or
  with what to fix; only ready cars are posted.
- Photos can come from links in the file **and/or** from the dealer's
  computer: drop them all at once (a photo named after a car's stock
  number, e.g. `EM-10482-1.jpg`, goes to that car) or add them car by
  car. Each car's own photos go in file-name order with numbers counted
  properly (`-2` before `-10`), so name the main photo `-1`. Link photos
  come first on the ad. Re-uploading without new
  computer photos keeps the ones added before; adding new ones replaces
  them.
- Each **new** car is its own ad with its own posting fee: it waits in the
  cart as a draft and goes live when the cart is paid. Free while posting
  cars is free or Admin → Promotion covers cars. Ticking "I'm an
  individual" does **not** make a bulk upload free.
- Each car's `id` is the dealer's own stock number and must never change:
  uploading the same `id` again **updates** that ad, free of charge.
- Every ad still lasts 30 days and is renewed from My Listings.
- Photos are copied from the dealer's links into Milhaus' own storage
  (https only, JPEG/PNG/WebP, 10 MB each, first 20 per car).
- At most 500 cars per file.
- **DealerTeam exports work as they come** (2026-12-22, The Used Car
  Guys' feed via Michelle): a raw DealerTeam/Salesforce stock export
  (a list of `dealer__Vehicle_Inventory__c` records) is converted to
  this format by `src/lib/dealerteam-feed.ts`. Only cars whose status
  is **Retail Ready** and that are **not on Sales Hold**, at a location
  in Germany, are posted; sold cars, cars still in recon, held cars and
  the dealer's Italian lots are left out, and the page says how many.
  Stock number → `id`; the web description's intro → About this car,
  its bullet lists → Features & equipment, closing text → Good to know;
  the lot's town → base (Schönaich → Stuttgart). Nothing else from the
  export (purchase costs, holds, contracts) is read. A linked export may
  be up to 100 MB; it's converted on the server.

## Automatic import (2026-12-27; for several dealers since 2026-12-28)

For dealers set up in **Admin → Dealers**: paste the file's fixed link there
and switch the nightly import on. `/api/cron/import-cars` runs every 15
minutes between 03:00 and 06:00 UTC and works through the dealers one after
another (code: `src/lib/dealers.ts`, `src/lib/car-feed-import.ts`).

- Known stock numbers are updated, new cars go live. Always free, whatever
  the posting price: these dealers are billed directly.
- A live ad whose car is no longer in the file is archived. If the car
  comes back, the ad goes live again with the time it had left. Ads
  archived or marked sold by hand are left alone.
- Nothing is archived if the file can't be read, is empty, or would take
  down more than half of the live cars.
- A car priced under $500 is skipped, and its ad comes down until the
  file has a real price (`MIN_FEED_PRICE` in `src/lib/car-feed.ts`).
- An ad whose car is still in the file renews itself for another 30 days.
- A dealer without a link: "Upload a file" on their page opens the normal
  upload, saving to their account. Each upload gives its cars 30 days.
- Needs the migrations `20261227120000_add_feed_removed_at.sql` and
  `20261228130000_add_dealers.sql` run first.

## The file

| Field | Required | Notes |
|---|---|---|
| `dealer.name` | no | The dealer's name (only for the dealer's own reference today). |
| `dealer.website` | no | |
| `updated_at` | no | When the file was last written (ISO 8601, e.g. `2026-12-02T09:00:00Z`). |
| `cars` | yes | List of cars, up to 500. A bare list of cars works too. |

## Each car

| Field | Required | Format |
|---|---|---|
| `id` | yes | Text. The dealer's stock number; unique and permanent. |
| `year` | yes | Number, e.g. `2026`. |
| `make` | yes | Text, e.g. `"BMW"`. |
| `model` | yes | Text, e.g. `"X3 xDrive30i"`. |
| `condition` | yes | `"new"` or `"used"`. |
| `mileage` | yes | Whole number, in the unit given in `mileage_unit`. |
| `mileage_unit` | yes | `"mi"` or `"km"`. Cars are listed in **miles** on Milhaus: km is converted to miles, miles are shown exactly as given (the car's page adds km in brackets). |
| `price` | yes | Asking price, whole US dollars, no symbol: `48990`. Cars under $500 are not loaded. |
| `original_price` | no | List price before the discount (MSRP). Milhaus shows "Save $X" when it's higher than `price`. Don't send the saving itself. |
| `out_the_door_price` | no | Everything the buyer pays, fees and registration included. |
| `packages` | no | List of text, one package each: `["M Sport Package"]`. |
| `body_type` | no | One of `sedan`, `suv`, `truck`, `van`, `wagon`, `hatchback`, `coupe`, `convertible`, `sports_car`. |
| `transmission` | no | `"automatic"` or `"manual"`. |
| `spec` | no | `"us"` (US-spec) or `"eu"` (German/EU-spec). |
| `title` | no | Ad headline. Defaults to year + make + model. |
| `description` | no | Plain text; line breaks kept. Shown as **About this car**. |
| `features` | no | List of text, one feature each (`["Heated seats", "Apple CarPlay"]`), or one text with a feature per line. Shown as **Features & equipment**, in two columns. |
| `good_to_know` | no | Plain text: payments, warranty, registration, delivery. Shown as **Good to know**. |
| `photos` | no | List of `https://` image links (JPEG, PNG or WebP), first one is the main photo. Milhaus copies them, so later changes to the dealer's site don't break the ad. |
| `city` | yes | Town where the car is, e.g. `"Kaiserslautern"`. Used for the 30/50 km base filter. |
| `bases` | no | Which Milhaus bases to advertise at (names exactly as on the site: Stuttgart, Kaiserslautern, Ramstein, Landstuhl, Vogelweh, Sembach, Baumholder, Spangdahlem, Wiesbaden, Geilenkirchen, Grafenwöhr, Vilseck, Hohenfels, Ansbach, Garmisch). Leave it out to rely on distance from `city`. |
| `energy` | **yes for new cars** | See below; `null` for used cars. |

### `energy`: required for new cars

German law (Pkw-EnVKV) requires an ad for a **new** car to state its
consumption, CO₂ emissions and CO₂ class. A new car without them will be
refused, not listed.

| Field | Format |
|---|---|
| `fuel_type` | `petrol`, `diesel`, `hybrid`, `plug_in_hybrid` or `electric`. |
| `consumption_combined_l_100km` | Number, litres per 100 km (`null` for electric). |
| `consumption_combined_kwh_100km` | Number, kWh per 100 km (electric and plug-in hybrids). |
| `co2_combined_g_km` | Number, grams per km. |
| `co2_class` | `A` to `G`. |

## Still to decide (Charlie)

- A lower price per car for big uploads? Today each car pays the normal
  car posting price from Admin → Pricing.
- Whether prices in euros should be accepted (cars on Milhaus are shown in
  US dollars today).
