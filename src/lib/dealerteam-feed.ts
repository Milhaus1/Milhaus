// src/lib/dealerteam-feed.ts
// Reads a DealerTeam stock export and turns it into the Milhaus car file
// format (docs/car-feed.md), so the bulk upload can take it as it comes.
//
// Why (Terry, 2026-12-22): the first real dealer link Charlie got from
// Michelle (The Used Car Guys GmbH) wasn't a Milhaus file at all but the
// dealer's whole DealerTeam (Salesforce) inventory: 52 MB, 1,545 cars,
// 95 technical fields each, sold cars included. Terry chose to read it
// directly and post only cars whose status is "Retail Ready" and that
// aren't on "Sales Hold" (probably mid-sale) — 93 cars that day.
//
// Per dealer (Charlie, 2026-12-30: "make the JSON file for UCG display the
// 'in recon' cars too"): Admin → Dealers has a tick box that also loads
// cars whose status is "In Recon" — still being prepared, often without
// photos yet — and their ads say so under Good to know. Saved with the
// dealer (dealers.feed_options) and passed in as FeedReaderOptions.
//
// Also left out: cars at a location outside Germany (the dealer has lots
// in Aviano and Vicenza, Italy) and at locations the dealer marked
// "DO NOT USE". The export also holds the dealer's internal figures
// (what they paid for each car, holds, service contracts); none of that
// is read — only the fields mapped below go into an ad.
//
// Plain functions, no server or browser code: checkFeedFile
// (src/lib/car-feed.ts) calls this for a chosen or pasted file, and the
// "paste a link" action calls it on the server so the browser gets the
// small converted file instead of the 52 MB original.

import { BASE_NAMES } from "@/lib/bases";

type Raw = Record<string, unknown>;

/** A dealer's reader settings (dealers.feed_options, Admin → Dealers).
 * Kept as one object so other dealers' readers can add theirs. */
export type FeedReaderOptions = {
  /** DealerTeam: also load "In Recon" cars (Charlie, 2026-12-30, for UCG). */
  dealerTeamInRecon?: boolean;
};

/** Shown under Good to know on an In Recon car, in English like the
 * dealer's own text. */
const IN_RECON_NOTE =
  "Coming soon: the dealer is still preparing this car, so photos and details may follow. Contact them for its current status.";

/** What the conversion left out, shown above the list of cars. */
export type DealerTeamSummary = {
  /** Cars in the dealer's export. */
  inFile: number;
  /** Cars read into the Milhaus file. */
  forSale: number;
};

export type DealerTeamFile = {
  dealer: { name: string | null };
  cars: Raw[];
  converted_from: { system: "DealerTeam" } & DealerTeamSummary;
};

/** True when parsed JSON is a DealerTeam export: a list of
 * dealer__Vehicle_Inventory__c records. */
export function isDealerTeamExport(parsed: unknown): parsed is Raw[] {
  if (!Array.isArray(parsed) || parsed.length === 0) return false;
  const first = parsed[0] as Raw | null;
  const attributes = (first && typeof first === "object" ? first.attributes : null) as Raw | null;
  return attributes?.type === "dealer__Vehicle_Inventory__c";
}

/** Quick look at the start of a downloaded file, before parsing it. */
export function looksLikeDealerTeam(text: string): boolean {
  return /"type"\s*:\s*"dealer__Vehicle_Inventory__c"/.test(text.slice(0, 2000));
}

function str(value: unknown): string | null {
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

/** German states as DealerTeam spells them — "BA" (not the official BY)
 * is what the dealer's Grafenwöhr lot uses. A location with no state is
 * kept; one with any other state (Italy's PN, VI…) is outside Germany. */
const GERMAN_STATES = new Set([
  "BW", "BY", "BA", "BE", "BB", "HB", "HH", "HE", "MV", "NI", "NW", "NRW", "RP", "RLP", "RL", "SL", "SN", "ST", "SH", "TH",
]);

/** Towns near a base that aren't a base's own name. Schönaich is where
 * the dealer's Stuttgart lot is. Add towns here as other dealers appear. */
const TOWN_TO_BASE: Record<string, string> = {
  schönaich: "Stuttgart",
  böblingen: "Stuttgart",
  sindelfingen: "Stuttgart",
  vaihingen: "Stuttgart",
  "landstuhl-kirchberg": "Landstuhl",
  weilerbach: "Ramstein",
  "ramstein-miesenbach": "Ramstein",
};

/** "Grafenwoehr" → "grafenwöhr": dealers' systems often spell out umlauts. */
function normalTown(town: string): string {
  return town.toLowerCase().replace(/oe/g, "ö").replace(/ae/g, "ä").replace(/ue/g, "ü");
}

function baseFor(city: string | null): string | null {
  if (!city) return null;
  const town = normalTown(city);
  return BASE_NAMES.find((base) => base.toLowerCase() === town) ?? TOWN_TO_BASE[town] ?? null;
}

function bodyTypeFor(...values: unknown[]): string | null {
  for (const value of values) {
    const v = str(value)?.toLowerCase();
    if (!v) continue;
    if (/suv|crossover/.test(v)) return "suv";
    if (/wagon|estate|touring|kombi/.test(v)) return "wagon";
    if (/hatch/.test(v)) return "hatchback";
    if (/sedan|saloon|limousine/.test(v)) return "sedan";
    if (/coupe/.test(v)) return "coupe";
    if (/convertible|cabrio|roadster/.test(v)) return "convertible";
    if (/van|bus/.test(v)) return "van";
    if (/truck|pickup|pick-up/.test(v)) return "truck";
  }
  return null;
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function plain(html: string): string {
  return decodeEntities(html.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, ""))
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

/** The dealer's web description is HTML: an intro, then headed bullet
 * lists ("Core Highlights", "Technology & Infotainment"…). The intro
 * becomes "About this car", the bullets "Features & equipment" (one per
 * line, repeats dropped), and any other closing text "Good to know". The
 * list headings themselves are dropped — the features show as one list. */
function splitDescription(html: string | null): { description: string; features: string | null; goodToKnow: string | null } {
  if (!html) return { description: "", features: null, goodToKnow: null };
  if (!/<[a-z]/i.test(html)) return { description: plain(html), features: null, goodToKnow: null };

  const blocks: { kind: "text" | "item" | "rule"; text: string }[] = [];
  const pattern = /<li\b[^>]*>([\s\S]*?)<\/li>|<hr\b[^>]*>|<(p|h[1-6])\b[^>]*>([\s\S]*?)<\/\2>/gi;
  for (const match of html.matchAll(pattern)) {
    if (match[0].toLowerCase().startsWith("<hr")) blocks.push({ kind: "rule", text: "" });
    else if (match[1] !== undefined) blocks.push({ kind: "item", text: plain(match[1]) });
    else blocks.push({ kind: "text", text: plain(match[3] ?? "") });
  }
  const filled = blocks.filter((block) => block.kind === "rule" || block.text);
  if (filled.length === 0) return { description: plain(html), features: null, goodToKnow: null };

  const intro: string[] = [];
  const features: string[] = [];
  const closing: string[] = [];
  let introDone = false;
  filled.forEach((block, index) => {
    if (block.kind === "rule") {
      if (intro.length) introDone = true;
      return;
    }
    if (block.kind === "item") {
      introDone = true;
      if (!features.some((f) => f.toLowerCase() === block.text.toLowerCase())) features.push(block.text);
      return;
    }
    if (!introDone) {
      intro.push(block.text);
      return;
    }
    const next = filled.slice(index + 1).find((b) => b.kind !== "rule");
    if (next?.kind === "item") return; // a list heading
    closing.push(block.text);
  });

  return {
    description: intro.join("\n\n"),
    features: features.slice(0, 200).join("\n") || null,
    goodToKnow: closing.join("\n\n") || null,
  };
}

function photosFor(record: Raw): string[] {
  const images = Array.isArray(record.dealer__Inventory_Images__r) ? (record.dealer__Inventory_Images__r as Raw[]) : [];
  return images
    .filter((image) => image && image.dealer__Publish__c !== false)
    .sort((a, b) => Number(a.dealer__Sequence_Number__c ?? 0) - Number(b.dealer__Sequence_Number__c ?? 0))
    .map((image) => str(image.dealer__CDNURL__c) ?? str(image.dealer__Image_URL__c))
    .filter((link): link is string => !!link && link.startsWith("https://"));
}

/** One DealerTeam record as a Milhaus car (still checked by checkFeedCar
 * afterwards, like any other file). */
function toMilhausCar(record: Raw): Raw {
  const location = (record.dealer__Store_Location__r ?? {}) as Raw;
  const year = str(record.dealer__Year__c);
  const make = str(record.dealer__Make__c);
  const model = str(record.dealer__Model__c);
  // A short trim ("Style", "xDrive40i") reads well in the title; some
  // dealers put a list of extras there instead ("- Apple CarPlay - …").
  const trim = str(record.dealer__Trim_Level__c);
  const title = [year, make, model, trim && !trim.startsWith("-") && trim.length <= 40 ? trim : null]
    .filter(Boolean)
    .join(" ");

  const comments = str(record.dealer__Web_Comments__c);
  const { description, features, goodToKnow } = splitDescription(comments);

  const commentsText = comments ? plain(comments) : "";
  const titleType = str(record.dealer__Title_Type__c) ?? "";
  const spec = /\bUS[- ]?spec/i.test(commentsText)
    ? "us"
    : /\bEU[- ]?spec/i.test(commentsText)
      ? "eu"
      : titleType.startsWith("US")
        ? "us"
        : null;

  const shift = str(record.dealer__Transmission_Shift_Type__c)?.toLowerCase() ?? "";
  const city = str(location.dealer__City__c);
  const base = baseFor(city);

  return {
    id: str(record.dealer__Stock_Number__c),
    title,
    year,
    make,
    model,
    condition: str(record.dealer__NUO__c) === "N" ? "new" : "used",
    mileage: record.dealer__Mileage__c ?? null,
    // DealerTeam stores miles (converting km itself) unless it says
    // "Kilometers".
    mileage_unit: str(record.dealer__Odometer_Code__c) === "Kilometers" ? "km" : "mi",
    price: record.dealer__Retail_Price__c ?? record.dealer__TotalVehiclePrice__c ?? null,
    body_type: bodyTypeFor(record.dealer__Body_Type__c, record.dealer__Body_Style__c, record.dealer__Vehicle_Type__c),
    transmission: shift.startsWith("auto") ? "automatic" : shift.startsWith("manual") ? "manual" : null,
    spec,
    photos: photosFor(record),
    city,
    bases: base ? [base] : [],
    description,
    features,
    good_to_know:
      str(record.dealer__Status_Code__c) === "In Recon"
        ? [IN_RECON_NOTE, goodToKnow].filter(Boolean).join("\n\n")
        : goodToKnow,
  };
}

/** Which cars of the export are posted: Retail Ready (and In Recon, when
 * the dealer's settings say so), not on Sales Hold, at a usable location
 * in Germany (Terry, 2026-12-22). */
function isForSale(record: Raw, options: FeedReaderOptions): boolean {
  const status = str(record.dealer__Status_Code__c);
  if (status !== "Retail Ready" && !(status === "In Recon" && options.dealerTeamInRecon)) return false;
  if (str(record.dealer__HoldStatus__c) === "Sales Hold") return false;
  const location = (record.dealer__Store_Location__r ?? {}) as Raw;
  if (/do not use/i.test(str(location.Name) ?? "")) return false;
  const state = str(location.dealer__State__c)?.toUpperCase();
  return !state || GERMAN_STATES.has(state);
}

/** The whole export as a Milhaus car file. */
export function convertDealerTeam(records: Raw[], options: FeedReaderOptions = {}): DealerTeamFile {
  const forSale = records.filter((record) => record && typeof record === "object" && isForSale(record, options));
  const firstLocation = (forSale[0]?.dealer__Store_Location__r ?? records[0]?.dealer__Store_Location__r ?? {}) as Raw;
  return {
    dealer: { name: str(firstLocation.dealer__Company_Contracting_Name__c) },
    cars: forSale.map(toMilhausCar),
    converted_from: { system: "DealerTeam", inFile: records.length, forSale: forSale.length },
  };
}
