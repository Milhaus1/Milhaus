// src/app/api/events/[id]/calendar/route.ts
// "Add to calendar" on an event's page (2026-12-29): the event as an .ics
// file, which phones, Outlook and Google Calendar open. getEvent only
// returns events the visitor may see.

import { NextResponse } from "next/server";
import { firstDay, lastDay, nextDay, weeklyTimes } from "@/lib/event-list";
import { addDays, eventDay, eventTime } from "@/lib/event-times";
import { getEvent } from "@/lib/events-queries";
import { SITE_URL } from "@/lib/site-url";

/** Commas, semicolons, backslashes and line breaks mean something in an
 * .ics file; lines are folded at 75 bytes at most. */
const text = (value: string) => value.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
const fold = (line: string) => line.match(/.{1,35}/gu)?.join("\r\n ") ?? line;
const stamp = (value: string | Date) => new Date(value).toISOString().replace(/[-:]|\.\d{3}/g, "");

/** A weekly event needs Germany's time zone, not UTC: otherwise it would move
 * by an hour when the clocks change. */
const BERLIN = [
  "BEGIN:VTIMEZONE",
  "TZID:Europe/Berlin",
  "BEGIN:DAYLIGHT",
  "TZOFFSETFROM:+0100",
  "TZOFFSETTO:+0200",
  "TZNAME:CEST",
  "DTSTART:19700329T020000",
  "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
  "END:DAYLIGHT",
  "BEGIN:STANDARD",
  "TZOFFSETFROM:+0200",
  "TZOFFSETTO:+0100",
  "TZNAME:CET",
  "DTSTART:19701025T030000",
  "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
  "END:STANDARD",
  "END:VTIMEZONE",
];
const german = (moment: string) => `${eventDay(moment)}T${eventTime(moment)}00`.replace(/[-:]/g, "");

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = await getEvent(id);
  if (!event) return new NextResponse("Not found", { status: 404 });

  // Without a time, or without a real closing time over several days, it's
  // an all-day entry; the end day is the day after, as the format wants it.
  const allDay = !event.timeKnown || (!event.weekly && firstDay(event) !== lastDay(event));
  // A weekly one starts with the next date and repeats until the last.
  const last = lastDay(event);
  const next = nextDay(event, eventDay(new Date())) ?? last;
  const times = weeklyTimes(event, next);
  const weekly = event.weekly && [
    ...(allDay
      ? [`DTSTART;VALUE=DATE:${next.replace(/-/g, "")}`, `DTEND;VALUE=DATE:${addDays(next, 1).replace(/-/g, "")}`]
      : [`DTSTART;TZID=Europe/Berlin:${german(times.startsAt)}`, ...(times.endsAt ? [`DTEND;TZID=Europe/Berlin:${german(times.endsAt)}`] : [])]),
    `RRULE:FREQ=WEEKLY;UNTIL=${allDay ? last.replace(/-/g, "") : stamp(weeklyTimes(event, last).startsAt)}`,
  ];
  const when = weekly || (allDay
    ? [`DTSTART;VALUE=DATE:${firstDay(event).replace(/-/g, "")}`, `DTEND;VALUE=DATE:${addDays(lastDay(event), 1).replace(/-/g, "")}`]
    : [
        `DTSTART:${stamp(event.startsAt)}`,
        ...(event.endsAt && eventTime(event.endsAt) !== "23:59" ? [`DTEND:${stamp(event.endsAt)}`] : []),
      ]);
  const page = `${SITE_URL}/events/${event.id}`;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Milhaus//Events//EN",
    ...(weekly && !allDay ? BERLIN : []),
    "BEGIN:VEVENT",
    `UID:${event.id}@milhaus.de`,
    `DTSTAMP:${stamp(new Date())}`,
    ...when,
    `SUMMARY:${text(event.titleGerman ? `${event.title} (${event.titleGerman})` : event.title)}`,
    `LOCATION:${text([event.venue, event.city].filter(Boolean).join(", "))}`,
    `DESCRIPTION:${text(page)}`,
    `URL:${page}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return new NextResponse(lines.map(fold).join("\r\n") + "\r\n", {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="milhaus-event.ics"' },
  });
}
