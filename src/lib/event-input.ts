// src/lib/event-input.ts
// Reads an event form: the one in Admin → Events and the visitors' own
// "Add your event" (2026-12-29) ask for the same things, so the checks
// live here once. Returns the row to save, or what's wrong.

import { BASE_NAMES } from "@/lib/bases";
import { eventMoment } from "@/lib/event-times";
import { isEventCategory } from "@/lib/events";

export type EventInputProblem =
  | "title"
  | "category"
  | "startDate"
  | "endDate"
  | "endBeforeStart"
  | "endTimeAlone"
  | "weeklyUntil"
  | "city"
  | "link"
  | "organizer";

const PROBLEM_TEXT: Record<EventInputProblem, string> = {
  title: "Title is required.",
  category: "Choose a category.",
  startDate: "Enter the date the event starts.",
  endDate: "The last day isn't a real date.",
  endBeforeStart: "The end has to be after the start.",
  endTimeAlone: "Enter the start time too, or leave both times empty.",
  weeklyUntil: "It repeats every week, so enter the last day too.",
  city: "City is required.",
  link: "The organizer link isn't a full web address.",
  organizer: "Enter the organizer's name or their website (or both).",
};

/** The same in plain English, for the English-only admin pages. */
export function problemText(problem: EventInputProblem): string {
  return PROBLEM_TEXT[problem];
}

/** "www.punschwald.de" → "https://www.punschwald.de/"; null if it isn't a
 * web address. */
export function webAddress(value: string): string | null {
  const full = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  if (!URL.canParse(full)) return null;
  const url = new URL(full);
  return /^https?:$/.test(url.protocol) && /\.[a-z]{2,}$/i.test(url.hostname) && !url.username ? url.href : null;
}

export function readEventInput(formData: FormData) {
  const text = (name: string, max = 200) => String(formData.get(name) ?? "").trim().slice(0, max) || null;
  const problem = (name: EventInputProblem) => ({ ok: false as const, problem: name });

  const title = text("title");
  if (!title) return problem("title");
  // Optional; the same name twice would only look like a mistake.
  const german = text("titleGerman");
  const titleGerman = german && german.toLowerCase() !== title.toLowerCase() ? german : null;
  const category = formData.get("category");
  if (!isEventCategory(category)) return problem("category");

  // The time is optional (2026-12-29). Without one the event starts at
  // midnight and time_known is false, so no time is shown anywhere.
  const startDate = text("startDate");
  const startTime = text("startTime");
  const endDate = text("endDate");
  const endTime = text("endTime");
  const startsAt = eventMoment(startDate, startTime ?? "00:00");
  if (!startDate || !startsAt) return problem("startDate");
  if (endTime && !startTime) return problem("endTimeAlone");
  const severalDays = endDate !== null && endDate !== startDate;
  // "Repeats every week" (2026-12-31): the end is the last day it can be on,
  // with the time each one ends (which may be after midnight).
  const weekly = formData.get("weekly") === "on";
  if (weekly && !severalDays) return problem("weeklyUntil");
  let endsAt: Date | null = null;
  if (severalDays || endTime) {
    // No closing time: the last day counts as a whole.
    endsAt = eventMoment(endDate ?? startDate, endTime ?? "23:59");
    if (!endsAt) return problem("endDate");
    if (endsAt <= startsAt) return problem("endBeforeStart");
  }

  const city = text("city");
  if (!city) return problem("city");
  const link = text("organizerUrl", 500);
  const organizerUrl = link ? webAddress(link) : null;
  if (link && !organizerUrl) return problem("link");
  // Terry's ask, 2026-11-21: Charlie often knows an event's website but not
  // who runs it, so the address stands in for the name ("punschwald.de").
  const organizerName = text("organizerName") ?? (organizerUrl ? new URL(organizerUrl).hostname.replace(/^www\./, "") : null);
  if (!organizerName) return problem("organizer");
  const base = text("base");

  return {
    ok: true as const,
    row: {
      title,
      title_german: titleGerman,
      category,
      venue: text("venue"),
      city,
      base: base && (BASE_NAMES as readonly string[]).includes(base) ? base : null,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt ? endsAt.toISOString() : null,
      repeats_weekly: weekly,
      time_known: startTime !== null,
      organizer_name: organizerName,
      organizer_url: organizerUrl,
      description: text("description", 5000),
    },
  };
}
