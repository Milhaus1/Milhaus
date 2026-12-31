// src/lib/event-upload.ts
// Many events at once from a JSON file (Admin → Events → Upload a file),
// the owner's side's ask, 2026-12-29: any Claude account can search for
// events near the bases and write the file, and the site does the rest.
// This has the text to give Claude, reads what comes back and finds events
// that are already on the site.
//
// No pictures in the file on purpose: the site shows its own pictogram for
// each type (src/components/event-icon.tsx), while photos from the web belong to
// someone. A photo we may use can be added in Admin → Events → Edit.
//
// No database imports, so the upload page (a browser component) can use it.

import { BASE_NAMES } from "@/lib/bases";
import { readEventInput, problemText } from "@/lib/event-input";
import { addDays, eventDay } from "@/lib/event-times";
import type { EventCategory } from "@/lib/events";

export const MAX_EVENTS_PER_UPLOAD = 200;

/** Words Claude (or a person) may use for a type besides our own keys. */
const TYPE_WORDS: Record<string, EventCategory> = {
  festival: "festival",
  market: "festival",
  family: "family",
  kids: "family",
  music: "culture",
  culture: "culture",
  show: "culture",
  community: "community",
  party: "party",
  nightlife: "party",
  outdoors: "sports",
  sports: "sports",
  food: "food",
  other: "other",
};

/** What to tell Claude. The whole text is copied from the upload page. */
export const CLAUDE_INSTRUCTIONS = `Find upcoming events for Americans living in Germany and write them into a file for the website Milhaus (www.milhaus.de).

WHERE: up to about 50 km around these U.S. bases: ${BASE_NAMES.join(", ")}.
WHEN: from today through the next 6 weeks.
WHAT: fests and markets, family and kids events, concerts and shows, parties and nightlife, community events, outdoor activities and sports, food and drink. Aim for 3 to 5 good events per base. Choose events that are easy to enjoy without speaking German.

RULES
- Search the web. Use official pages only: the organizer, the town or the tourist office.
- Open the page of every event and check that the date is for this year's event. If you can't confirm the date, the town and the link, leave the event out. Never guess.
- Write everything in English and in your own words: one to three short sentences. Don't copy text from the page.
- "title" is a short English name that Americans understand. "titleGerman" is the event's real German name, exactly as the organizer writes it, for example "Stuttgarter Frühlingsfest". It appears in small letters under the English title. Give it for every event that has a German name. Never translate or make up a German name; if the event only has an English name, leave the line out.
- No pictures and no links to pictures. The website adds a fitting picture by itself.
- No political events, no private parties, nothing sexual. A club night or bar event for 18+ is fine: say the age limit in "goodToKnow".
- Never say or suggest that an event is approved or recommended by the U.S. military or the Housing Office.
- List each event once. If it runs for several days or weeks, give the first and the last day.
- If it happens every week on the same weekday (a pub quiz every Monday), list it once: add "repeats": "weekly", give the next date as "startDate" (it must be on that weekday) and the last known date as "endDate". If no last date is known, use a day about 6 months later. "startTime" and "endTime" are those of one evening. Without "repeats" the website would show it as open every day.
- If it happens on some dates only (once a month), list each date as an event of its own.

OUTPUT: one file called milhaus-events.json that contains only this, with no other text:

{
  "events": [
    {
      "title": "Winter Market Vaihingen",
      "titleGerman": "Vaihinger Wintermarkt",
      "type": "festival",
      "startDate": "2027-01-16",
      "startTime": "11:00",
      "endDate": "2027-01-17",
      "endTime": "20:00",
      "place": "Town hall",
      "address": "Marktplatz 1",
      "city": "Stuttgart-Vaihingen",
      "base": "Stuttgart",
      "link": "https://www.example.de/winter-market",
      "organizer": "City of Stuttgart",
      "description": "Small winter market with local crafts, hot drinks and a carousel for kids.",
      "goodToKnow": "Free entry. Most stalls take cash only."
    }
  ]
}

- "type" is one of: festival (fests and markets), family, music (concerts, shows, art, theater), party (club nights, karaoke, bar events), community, outdoors (outdoor activities and sports), food, other.
- "base" is the nearest one, spelled exactly as in the list above.
- Dates are YYYY-MM-DD. Times are 24-hour German time, HH:MM.
- "repeats" is only for weekly events, see the rules. Leave it out for all others.
- Needed for every event: title, type, startDate, city, base, link, description. If you don't know one of the others, leave that line out.`;

export type EventRow = Extract<ReturnType<typeof readEventInput>, { ok: true }>["row"] & { good_to_know: string | null };

/** The events in a file or pasted text, or null if it isn't one. Forgiving
 * about words or \`\`\` marks around the JSON. */
export function parseEventFile(text: string): unknown[] | null {
  const start = text.search(/[[{]/);
  const end = Math.max(text.lastIndexOf("}"), text.lastIndexOf("]"));
  if (start < 0 || end < start) return null;
  try {
    const data: unknown = JSON.parse(text.slice(start, end + 1));
    const list = Array.isArray(data) ? data : (data as { events?: unknown }).events;
    return Array.isArray(list) ? list : null;
  } catch {
    return null;
  }
}

/** One event from the file, checked like the forms' (event-input.ts). */
export function readUploadedEvent(item: unknown, today: string): { ok: true; row: EventRow } | { ok: false; problem: string } {
  const given = (typeof item === "object" && item !== null ? item : {}) as Record<string, unknown>;
  const text = (name: string) => (typeof given[name] === "string" ? (given[name] as string).trim() : "");
  const time = (name: string) => text(name).replace(/^(\d):/, "0$1:");

  for (const name of ["startDate", "endDate"]) {
    // "2027-02-30" would quietly become March 2.
    const day = text(name);
    if (day && !(/^\d{4}-\d{2}-\d{2}$/.test(day) && addDays(day, 0) === day)) return { ok: false, problem: `"${day}" isn't a real date.` };
  }
  for (const name of ["startTime", "endTime"])
    if (time(name) && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time(name))) return { ok: false, problem: `"${text(name)}" isn't a real time.` };

  if (text("title") && !text("link")) return { ok: false, problem: "The link is missing." };

  const form = new FormData();
  const place = text("place");
  const address = text("address");
  form.set("title", text("title"));
  form.set("titleGerman", text("titleGerman"));
  form.set("category", TYPE_WORDS[text("type").toLowerCase()] ?? "other");
  if (text("repeats").toLowerCase() === "weekly") form.set("weekly", "on");
  form.set("startDate", text("startDate"));
  form.set("startTime", time("startTime"));
  form.set("endDate", text("endDate"));
  form.set("endTime", time("endTime"));
  form.set("venue", address && !place.includes(address) ? [place, address].filter(Boolean).join(", ") : place);
  form.set("city", text("city"));
  form.set("base", text("base"));
  form.set("organizerUrl", text("link"));
  form.set("organizerName", text("organizer"));
  form.set("description", text("description"));

  const input = readEventInput(form);
  if (!input.ok) return { ok: false, problem: problemText(input.problem) };
  if (eventDay(input.row.ends_at ?? input.row.starts_at) < today) return { ok: false, problem: "It's already over." };
  return { ok: true, row: { ...input.row, good_to_know: text("goodToKnow").slice(0, 5000) || null } };
}

/** The parts of an event that tell whether two are the same one. */
export type KnownEvent = Pick<EventRow, "title" | "title_german" | "city" | "starts_at" | "ends_at" | "organizer_url">;

const words = (text: string) => new Set(text.toLowerCase().match(/[\p{L}\d]{3,}/gu) ?? []);
const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\d]/gu, "");

/** "same": it's there already, never add it twice. "similar": likely the
 * same under another name (two accounts word titles differently), so the
 * upload page leaves it unticked. Only events with a day in common count:
 * a monthly flea market is a new event each month. */
export function compareEvents(a: KnownEvent, b: KnownEvent): "same" | "similar" | null {
  const days = (event: KnownEvent) => [eventDay(event.starts_at), eventDay(event.ends_at ?? event.starts_at)];
  const [aFirst, aLast] = days(a);
  const [bFirst, bLast] = days(b);
  if (aFirst > bLast || bFirst > aLast) return null;
  const sameCity = plain(a.city) === plain(b.city);
  if (sameCity && plain(a.title) === plain(b.title)) return "same";
  if (a.organizer_url && a.organizer_url === b.organizer_url) return "similar";
  // English titles vary from one account to the next, the German name doesn't.
  if (sameCity && a.title_german && b.title_german && plain(a.title_german) === plain(b.title_german)) return "similar";
  const [aWords, bWords] = [words(a.title), words(b.title)];
  const shared = [...aWords].filter((word) => bWords.has(word)).length;
  return sameCity && shared > 0 && shared >= Math.min(aWords.size, bWords.size) / 2 ? "similar" : null;
}
