// src/lib/car-feed.ts
// Reads and checks a dealer's car file for the bulk upload page
// (/post-car/bulk — Terry, 2026-12-07: "for anyone wanting to use JSON to
// enter mass numbers of ads … each ad is a separate charge"). The format
// is written up for dealers in docs/car-feed.md, with a worked example in
// public/car-feed-example.json.
//
// Plain functions with no server or browser code, on purpose: the upload
// page runs them in the browser to show the "ready / needs fixing" table
// before anything is saved, and the server action runs the very same
// checks again on every car it saves, since a browser can be bypassed.
//
// Problems come back as message keys (BulkCarUpload.problems.* in
// messages/en.json and de.json) so the table can show them in either
// language.

import { BASE_NAMES } from "@/lib/bases";
import { CAR_BODY_TYPE_KEYS } from "@/lib/car-body-types";
import { type DealerTeamSummary, type FeedReaderOptions, convertDealerTeam, isDealerTeamExport } from "@/lib/dealerteam-feed";
import { type MileageUnit, toKm } from "@/lib/mileage";

/** Most cars one file may hold. Was 100 until 2026-12-19, when the first
 * real dealer file (from Michelle, via Charlie) had more than 100 cars.
 * The cars are saved one at a time, so the file size doesn't matter to
 * the server; 500 just keeps the check-and-review table usable. The cart
 * groups its Stripe lines when there are over 100 (Stripe's limit per
 * checkout; see src/app/cart/actions.ts). Raised to 2,000 on 2026-12-30:
 * Bavarian Motors' file will hold 700+ cars (Charlie). */
export const MAX_FEED_CARS = 2000;
/** Most photos copied per car; any beyond this are ignored. */
export const MAX_FEED_PHOTOS = 20;

const FUEL_TYPES = ["petrol", "diesel", "hybrid", "plug_in_hybrid", "electric"] as const;
const CO2_CLASSES = ["A", "B", "C", "D", "E", "F", "G"] as const;

export type FeedProblem = { key: string; values?: Record<string, string | number> };

/** One car, checked and turned into what Milhaus stores. */
export type FeedCar = {
  feedId: string;
  title: string;
  description: string;
  /** "Features & equipment", one per line, and "Good to know" — the car
   * page's second and third sections (2026-12-14). */
  featuresText: string | null;
  goodToKnow: string | null;
  year: number;
  make: string;
  model: string;
  condition: "new" | "used";
  mileageKm: number | null;
  /** The unit the file gave. Ads always show miles (converted from km
   * when needed); see src/lib/mileage.ts. */
  mileageUnit: MileageUnit;
  price: number;
  originalPrice: number | null;
  outTheDoorPrice: number | null;
  packages: string[];
  bodyType: string | null;
  transmission: "automatic" | "manual" | null;
  usSpec: boolean | null;
  photos: string[];
  city: string;
  bases: string[];
};

export type FeedRow = {
  /** Position in the file, from 1. */
  position: number;
  /** The car's stock number as given, for the table (may be missing). */
  id: string | null;
  /** "2026 BMW X3" or whatever the file gave, for the table. */
  label: string;
  car: FeedCar | null;
  problems: FeedProblem[];
  /** The entry exactly as the file gave it — what the page sends to the
   * server, which checks it again itself. */
  raw: unknown;
};

export type FeedFile = {
  dealerName: string | null;
  rows: FeedRow[];
  /** Set when the file as a whole can't be used. */
  fileProblem: FeedProblem | null;
  /** Set when the file was a DealerTeam export, converted on the way in
   * (src/lib/dealerteam-feed.ts) — the page says how many of the
   * dealer's cars were left out. */
  dealerTeam: DealerTeamSummary | null;
};

type Raw = Record<string, unknown>;

function text(value: unknown): string | null {
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

/** Cars below this aren't loaded from a file (Charlie's side, 2026-12-28):
 * the first dealer file had a car at $1, a placeholder and not a price. */
export const MIN_FEED_PRICE = 500;

function wholeNumber(value: unknown): number | null {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

function decimal(value: unknown): number | null {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : null;
}

const present = (value: unknown) => value !== undefined && value !== null && value !== "";

/** The Pkw-EnVKV line added to a new car's description: German law
 * (2026-11-09 legal pass) requires consumption, CO₂ and CO₂ class in an
 * ad for a new car. The single-car form asks the dealer to type it into
 * the description; a file gives it as fields, so it's written out here
 * the same way. Null plus a problem if anything required is missing. */
function energyLine(raw: unknown, problems: FeedProblem[]): string | null {
  const energy = (raw && typeof raw === "object" ? raw : null) as Raw | null;
  if (!energy) {
    problems.push({ key: "newCarEnergy" });
    return null;
  }
  const fuel = text(energy.fuel_type);
  const litres = decimal(energy.consumption_combined_l_100km);
  const kwh = decimal(energy.consumption_combined_kwh_100km);
  const co2 = decimal(energy.co2_combined_g_km);
  const co2Class = text(energy.co2_class)?.toUpperCase() ?? null;
  const ok =
    fuel !== null &&
    (FUEL_TYPES as readonly string[]).includes(fuel) &&
    (litres !== null || kwh !== null) &&
    co2 !== null &&
    co2Class !== null &&
    (CO2_CLASSES as readonly string[]).includes(co2Class);
  if (!ok) {
    problems.push({ key: "newCarEnergy" });
    return null;
  }
  const consumption = [litres !== null ? `${litres} l/100 km` : null, kwh !== null ? `${kwh} kWh/100 km` : null]
    .filter(Boolean)
    .join(" + ");
  return `Fuel/energy consumption (combined): ${consumption} · CO₂ emissions (combined): ${co2} g/km · CO₂ class: ${co2Class}`;
}

/** Check one car from the file. */
export function checkFeedCar(input: unknown, position: number): FeedRow {
  const raw = (input && typeof input === "object" && !Array.isArray(input) ? input : {}) as Raw;
  const problems: FeedProblem[] = [];
  const missing = (field: string) => problems.push({ key: "missingField", values: { field } });
  const bad = (field: string) => problems.push({ key: "badValue", values: { field } });

  const feedId = text(raw.id);
  const year = wholeNumber(raw.year);
  const make = text(raw.make);
  const model = text(raw.model);
  const label = [year ?? text(raw.year), make, model].filter(Boolean).join(" ") || `#${position}`;

  if (!feedId) missing("id");
  else if (feedId.length > 100) bad("id");
  if (!present(raw.year)) missing("year");
  else if (year === null || year < 1900 || year > 2100) bad("year");
  if (!make) missing("make");
  if (!model) missing("model");

  const conditionText = text(raw.condition)?.toLowerCase() ?? null;
  const condition = conditionText === "new" || conditionText === "used" ? conditionText : null;
  if (!conditionText) missing("condition");
  else if (!condition) bad("condition");

  // Stored as km plus the unit given; every ad shows miles (Terry,
  // 2026-12-07), so km is converted and miles stay exactly as given.
  let mileageKm: number | null = null;
  let mileageUnit: MileageUnit = "km";
  // Both required (Terry, 2026-12-07) — a car ad without its mileage
  // isn't much use to a buyer.
  if (!present(raw.mileage)) missing("mileage");
  else {
    const mileage = wholeNumber(raw.mileage);
    const unit = text(raw.mileage_unit)?.toLowerCase() ?? null;
    if (mileage === null) bad("mileage");
    else if (unit === "mi" || unit === "km") {
      mileageUnit = unit;
      mileageKm = toKm(mileage, unit);
    } else if (!unit) missing("mileage_unit");
    else bad("mileage_unit");
  }

  const price = wholeNumber(raw.price);
  if (!present(raw.price)) missing("price");
  else if (price === null || price === 0) bad("price");
  else if (price < MIN_FEED_PRICE) problems.push({ key: "priceTooLow", values: { price: `$${price}`, min: `$${MIN_FEED_PRICE}` } });

  const originalPrice = present(raw.original_price) ? wholeNumber(raw.original_price) : null;
  if (present(raw.original_price) && originalPrice === null) bad("original_price");
  const outTheDoorPrice = present(raw.out_the_door_price) ? wholeNumber(raw.out_the_door_price) : null;
  if (present(raw.out_the_door_price) && outTheDoorPrice === null) bad("out_the_door_price");

  let packages: string[] = [];
  if (present(raw.packages)) {
    if (Array.isArray(raw.packages)) packages = raw.packages.map(text).filter((p): p is string => !!p).slice(0, 30);
    else bad("packages");
  }

  const bodyText = text(raw.body_type)?.toLowerCase() ?? null;
  const bodyType = bodyText && (CAR_BODY_TYPE_KEYS as readonly string[]).includes(bodyText) ? bodyText : null;
  if (bodyText && !bodyType) bad("body_type");

  const transmissionText = text(raw.transmission)?.toLowerCase() ?? null;
  const transmission = transmissionText === "automatic" || transmissionText === "manual" ? transmissionText : null;
  if (transmissionText && !transmission) bad("transmission");

  const specText = text(raw.spec)?.toLowerCase() ?? null;
  const usSpec = specText === "us" ? true : specText === "eu" ? false : null;
  if (specText && usSpec === null) bad("spec");

  let photos: string[] = [];
  if (present(raw.photos)) {
    if (!Array.isArray(raw.photos)) bad("photos");
    else {
      const links = raw.photos.map(text).filter((p): p is string => !!p);
      if (links.some((link) => !/^https:\/\/[^\s]+$/i.test(link))) bad("photos");
      photos = links.filter((link) => /^https:\/\/[^\s]+$/i.test(link)).slice(0, MAX_FEED_PHOTOS);
    }
  }

  const city = text(raw.city);
  if (!city) missing("city");

  const bases: string[] = [];
  if (present(raw.bases)) {
    if (!Array.isArray(raw.bases)) bad("bases");
    else {
      const names = raw.bases.map(text).filter((b): b is string => !!b);
      for (const name of names) {
        // Matches "grafenwohr" or "Grafenwöhr" alike — dealers' systems
        // often drop the umlaut.
        const match = BASE_NAMES.find(
          (base) =>
            base.toLowerCase() === name.toLowerCase() ||
            base.toLowerCase().replace("ö", "o") === name.toLowerCase().replace("ö", "o"),
        );
        if (match) {
          if (!bases.includes(match)) bases.push(match);
        } else problems.push({ key: "unknownBase", values: { base: name } });
      }
    }
  }

  // Optional sections (Charlie's layout email, 2026-12-14). Features may
  // be a list or one text with a feature per line.
  let featuresText: string | null = null;
  if (present(raw.features)) {
    if (Array.isArray(raw.features)) {
      featuresText = raw.features.map(text).filter((f): f is string => !!f).slice(0, 200).join("\n") || null;
    } else if (typeof raw.features === "string") featuresText = text(raw.features);
    else bad("features");
  }
  const goodToKnow = text(raw.good_to_know);

  let description = text(raw.description) ?? "";
  if (condition === "new") {
    const line = energyLine(raw.energy, problems);
    if (line) description = description ? `${description}\n\n${line}` : line;
  }

  const title = text(raw.title) ?? `${year ?? ""} ${make ?? ""} ${model ?? ""}`.trim();

  const car: FeedCar | null =
    problems.length === 0
      ? {
          feedId: feedId!,
          title: title.slice(0, 200),
          description: description.slice(0, 5000),
          featuresText: featuresText?.slice(0, 10000) ?? null,
          goodToKnow: goodToKnow?.slice(0, 5000) ?? null,
          year: year!,
          make: make!,
          model: model!,
          condition: condition!,
          mileageKm,
          mileageUnit,
          price: price!,
          originalPrice,
          outTheDoorPrice,
          packages,
          bodyType,
          transmission,
          usSpec,
          photos,
          city: city!,
          bases,
        }
      : null;

  return { position, id: feedId, label, car, problems, raw: input };
}

/** Check a whole file: `{ "cars": [...] }` (the documented format), a
 * bare list of cars, or a DealerTeam stock export (2026-12-22), which is
 * converted first, using the dealer's reader settings when an admin set
 * some (Admin → Dealers). Two cars with the same stock number are both
 * flagged — the second would silently overwrite the first. */
export function checkFeedFile(fileText: string, options: FeedReaderOptions = {}): FeedFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(fileText);
  } catch {
    return { dealerName: null, rows: [], fileProblem: { key: "notJson" }, dealerTeam: null };
  }
  if (isDealerTeamExport(parsed)) parsed = convertDealerTeam(parsed, options);
  const root = (parsed && typeof parsed === "object" ? parsed : {}) as Raw;
  const list = Array.isArray(parsed) ? parsed : Array.isArray(root.cars) ? root.cars : null;
  // Kept by the "paste a link" action, which converts on the server.
  const converted = (root.converted_from && typeof root.converted_from === "object" ? root.converted_from : null) as Raw | null;
  const dealerTeam: DealerTeamSummary | null =
    converted?.system === "DealerTeam"
      ? { inFile: wholeNumber(converted.inFile) ?? 0, forSale: wholeNumber(converted.forSale) ?? 0 }
      : null;
  if (!list || list.length === 0) {
    return { dealerName: null, rows: [], fileProblem: { key: dealerTeam ? "noCarsForSale" : "noCars" }, dealerTeam };
  }
  if (list.length > MAX_FEED_CARS) {
    return { dealerName: null, rows: [], fileProblem: { key: "tooManyCars", values: { max: MAX_FEED_CARS } }, dealerTeam };
  }

  const dealer = (root.dealer && typeof root.dealer === "object" ? root.dealer : {}) as Raw;
  const rows = list.map((item, index) => checkFeedCar(item, index + 1));

  const counts = new Map<string, number>();
  for (const row of rows) if (row.id) counts.set(row.id, (counts.get(row.id) ?? 0) + 1);
  for (const row of rows) {
    if (row.id && (counts.get(row.id) ?? 0) > 1) {
      row.problems.push({ key: "duplicateId", values: { id: row.id } });
      row.car = null;
    }
  }

  return { dealerName: text(dealer.name), rows, fileProblem: null, dealerTeam };
}
