// src/app/api/events/[id]/calendar/route.ts
// "Add to calendar" on an event's page (2026-12-29): the event as an .ics
// file, which phones, Outlook and Google Calendar open. getEvent only
// returns events the visitor may see.

import { NextResponse } from "next/server";
import { firstDay, lastDay } from "@/lib/event-list";
import { addDays, eventTime } from "@/lib/event-times";
import { getEvent } from "@/lib/events-queries";
import { SITE_URL } from "@/lib/site-url";

/** Commas, semicolons, backslashes and line breaks mean something in an
 * .ics file; lines are folded at 75 bytes at most. */
const text = (value: string) => value.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
const fold = (line: string) => line.match(/.{1,35}/gu)?.join("\r\n ") ?? line;
const stamp = (value: string | Date) => new Date(value).toISOString().replace(/[-:]|\.\d{3}/g, "");

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = await getEvent(id);
  if (!event) return new NextResponse("Not found", { status: 404 });

  // Without a time, or without a real closing time over several days, it's
  // an all-day entry; the end day is the day after, as the format wants it.
  const allDay = !event.timeKnown || (firstDay(event) !== lastDay(event));
  const when = allDay
    ? [`DTSTART;VALUE=DATE:${firstDay(event).replace(/-/g, "")}`, `DTEND;VALUE=DATE:${addDays(lastDay(event), 1).replace(/-/g, "")}`]
    : [
        `DTSTART:${stamp(event.startsAt)}`,
        ...(event.endsAt && eventTime(event.endsAt) !== "23:59" ? [`DTEND:${stamp(event.endsAt)}`] : []),
      ];
  const page = `${SITE_URL}/events/${event.id}`;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Milhaus//Events//EN",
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
