// src/lib/event-list.ts
// The rules of the Events page's list (the owner's side, 2026-12-29), kept
// apart from how it looks:
//
// - An event running longer than 7 days (a Christmas market) isn't in the
//   day-by-day list; it's under "Running all season", first to end first.
// - A shorter one is listed once, on its first day, or on today's when it
//   has already started, so it doesn't vanish on its second day.
// - One that repeats every week (a pub quiz, 2026-12-31) is listed on each
//   of its days, however long it goes on.
// - A day picked in the calendar shows everything on it, long ones too.
// - Days are German days, written "YYYY-MM-DD" so they compare as text.
//
// No database imports: the page's browser component uses this.

import { addDays, eventDay, eventMoment, eventTime } from "@/lib/event-times";
import type { Event } from "@/lib/events";

export const SEASON_AFTER_DAYS = 7;

/** An event's last day. One that ends in the small hours of the next
 * morning (a concert until 1 AM) is still a one-day event. */
export function lastDay(event: Event): string {
  const first = eventDay(event.startsAt);
  if (!event.endsAt) return first;
  if (event.weekly) {
    // The last time it's on: its weekday, on or before the day given.
    const weeks = Math.floor((Date.parse(eventDay(event.endsAt)) - Date.parse(first)) / (7 * 86_400_000));
    return addDays(first, 7 * Math.max(weeks, 0));
  }
  const shortNight = Date.parse(event.endsAt) - Date.parse(event.startsAt) < 24 * 60 * 60 * 1000;
  const end = shortNight ? eventDay(new Date(Date.parse(event.endsAt) - 5 * 60 * 60 * 1000)) : eventDay(event.endsAt);
  return end < first ? first : end;
}

export function firstDay(event: Event): string {
  return eventDay(event.startsAt);
}

/** How many days in a row it runs, first and last included. */
export function dayCount(event: Event): number {
  if (event.weekly) return 1;
  return Math.round((Date.parse(lastDay(event)) - Date.parse(firstDay(event))) / 86_400_000) + 1;
}

export function isSeason(event: Event): boolean {
  return dayCount(event) > SEASON_AFTER_DAYS;
}

/** The first day on or after `from` that it's on, or null if it's over. */
export function nextDay(event: Event, from: string): string | null {
  const [first, last] = [firstDay(event), lastDay(event)];
  if (from > last) return null;
  if (from <= first) return first;
  if (!event.weekly) return from;
  return addDays(first, 7 * Math.ceil((Date.parse(from) - Date.parse(first)) / (7 * 86_400_000)));
}

export function runsBetween(event: Event, from: string, to: string | null): boolean {
  const day = nextDay(event, from);
  return day !== null && (to === null || day <= to);
}

/** Start and end of a weekly event on one of its days. One that ends after
 * midnight ends the next day. */
export function weeklyTimes(event: Event, day: string): { startsAt: string; endsAt: string | null } {
  const start = eventMoment(day, eventTime(event.startsAt))!;
  const closing = event.endsAt && eventTime(event.endsAt) !== "23:59" ? eventTime(event.endsAt) : null;
  const end = closing && eventMoment(closing > eventTime(event.startsAt) ? day : addDays(day, 1), closing);
  return { startsAt: start.toISOString(), endsAt: end ? end.toISOString() : null };
}

/** 0 = Sunday … 6 = Saturday. */
export function weekday(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay();
}

/** This week's Saturday and Sunday; on a Sunday that's yesterday and today. */
export function weekendOf(today: string): [string, string] {
  const saturday = addDays(today, weekday(today) === 0 ? -1 : 6 - weekday(today));
  return [saturday, addDays(saturday, 1)];
}

/** The month the "December" button stands for: this one, or the next when
 * less than a week of it is left (on Dec 29 "December" would be nearly
 * empty). As [first day, last day]. */
export function monthOf(today: string): [string, string] {
  const first = `${addDays(today, 6).slice(0, 7)}-01`;
  const last = addDays(`${addDays(first, 31).slice(0, 7)}-01`, -1);
  return [first, last];
}

/** The day-by-day list between two days, soonest first. Within a day:
 * events without a time first (they're on all day), then by time. `all`:
 * with the long ones, at the end of the day. */
export function groupByDay(events: Event[], from: string, to: string | null, all = false): { day: string; events: Event[] }[] {
  const days = new Map<string, Event[]>();
  for (const event of events) {
    if (isSeason(event) && !all) continue;
    let day = nextDay(event, from);
    while (day !== null && (to === null || day <= to)) {
      days.set(day, [...(days.get(day) ?? []), event]);
      day = event.weekly ? nextDay(event, addDays(day, 1)) : null;
    }
  }
  return [...days.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([day, list]) => ({
      day,
      events: list.sort(
        (a, b) =>
          Number(isSeason(a)) - Number(isSeason(b)) ||
          Number(a.timeKnown) - Number(b.timeKnown) ||
          // By the clock: a weekly one began on another day.
          eventTime(a.startsAt).localeCompare(eventTime(b.startsAt)) || a.title.localeCompare(b.title),
      ),
    }));
}

export function seasonEvents(events: Event[], from: string, to: string | null): Event[] {
  return events
    .filter((event) => isSeason(event) && runsBetween(event, from, to))
    .sort((a, b) => lastDay(a).localeCompare(lastDay(b)) || a.title.localeCompare(b.title));
}

/** "19:30–21:30", "19:30", or null without a time. 23:59 is what's stored
 * when only a last day was given, not a real closing time. */
export function eventHours(event: Event): string | null {
  if (!event.timeKnown) return null;
  const closing = event.endsAt && eventTime(event.endsAt) !== "23:59" ? eventTime(event.endsAt) : null;
  return `${eventTime(event.startsAt)}${closing ? `–${closing}` : ""}`;
}
