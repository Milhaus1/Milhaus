<!-- docs/car-feed.md -->
# Milhaus car feed: JSON format (draft)

**Status: a placeholder format. The import itself is not built yet.**
Bavarian Motor Cars asked Charlie (2026-12-01) whether they could list cars
automatically from a JSON feed. Terry asked for a placeholder format the
same day, and for it to be **open to any dealer** who wants to use it, not
just that one. This file is that format; the worked example is
[car-feed-example.json](./car-feed-example.json). Nothing on the site reads a
feed yet. Build the import once a dealer sends a real sample, and change
this file if their sample shows a better way.

## How it would work

- The dealer publishes one JSON file at a web address of their choosing
  and keeps it up to date. Milhaus fetches it (planned: a few times a day).
- Each car's `id` is the dealer's own stock number. It must never change:
  the same `id` updates the same ad.
- A car that is **no longer in the feed** is taken down as sold.
- Feed cars appear on the Cars page like any other car, under the dealer's
  Milhaus account.

## The file

| Field | Required | Notes |
|---|---|---|
| `dealer.name` | yes | As shown on Milhaus. |
| `dealer.website` | no | |
| `updated_at` | yes | When the file was last written (ISO 8601, e.g. `2026-12-02T09:00:00Z`). |
| `cars` | yes | List of cars; an empty list takes all of the dealer's feed cars down. |

## Each car

| Field | Required | Format |
|---|---|---|
| `id` | yes | Text. The dealer's stock number; unique and permanent. |
| `year` | yes | Number, e.g. `2026`. |
| `make` | yes | Text, e.g. `"BMW"`. |
| `model` | yes | Text, e.g. `"X3 xDrive30i"`. |
| `condition` | yes | `"new"` or `"used"`. |
| `mileage` | no | Whole number. |
| `mileage_unit` | with `mileage` | `"mi"` or `"km"`. Milhaus shows kilometres and converts miles. |
| `price` | yes | Asking price, whole US dollars, no symbol: `48990`. |
| `original_price` | no | List price before the discount (MSRP). Milhaus shows "Save $X" when it's higher than `price`. Don't send the saving itself. |
| `out_the_door_price` | no | Everything the buyer pays, fees and registration included. |
| `packages` | no | List of text, one package each: `["M Sport Package"]`. |
| `body_type` | no | One of `sedan`, `suv`, `truck`, `van`, `wagon`, `hatchback`, `coupe`, `convertible`, `sports_car`. |
| `transmission` | no | `"automatic"` or `"manual"`. |
| `spec` | no | `"us"` (US-spec) or `"eu"` (German/EU-spec). |
| `title` | no | Ad headline. Defaults to year + make + model. |
| `description` | no | Plain text; line breaks kept. |
| `photos` | no | List of `https://` image links (JPEG, PNG or WebP), first one is the main photo. Milhaus copies them, so later changes to the dealer's site don't break the ad. |
| `city` | yes | Town where the car is, e.g. `"Kaiserslautern"`. Used for the 30/50 km base filter. |
| `bases` | no | Which Milhaus bases to advertise at (names exactly as on the site: Stuttgart, Kaiserslautern, Ramstein, Landstuhl, Vogelweh, Sembach, Baumholder, Spangdahlem, Wiesbaden, Geilenkirchen, Grafenwöhr, Vilseck, Hohenfels, Ansbach, Garmisch). Leave it out to rely on distance from `city`. |
| `url` | no | The car's page on the dealer's website. |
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

- Posting fee: per feed car, or one monthly fee for the dealer?
- Whether feed cars skip the 30-day expiry (suggested: live while in the
  feed, down when they leave it).
- How many photos per car to copy (suggested: up to 20).
- Whether prices in euros should be accepted (cars on Milhaus are shown in
  US dollars today).
