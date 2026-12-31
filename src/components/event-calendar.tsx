// src/components/event-calendar.tsx
// The month on the Events page, with a dot per type of event on each day
// (the owner's side, 2026-12-30: "a colored dot per category in the
// calendar, like we originally had"). It replaced a strip of the next 14
// days. Tapping a day shows only that day; tapping it again, everything.
// Every event has its dot on each day it's on. Until 2026-12-31 those longer
// than 7 days had none, so the Wintertraum and the Spring Festival were
// missing here (the owner's side noticed).

"use client";

import { useLocale, useTranslations } from "next-intl";
import { runsBetween, weekday } from "@/lib/event-list";
import { addDays } from "@/lib/event-times";
import { EVENT_CATEGORIES, EVENT_COLORS, EVENT_TYPES, type Event } from "@/lib/events";

/** Dots in the order of the tiles above. */
const DOT_ORDER = [...new Set([...EVENT_TYPES, ...EVENT_CATEGORIES])];

/** "2027-01-01" → the first of the month `by` months later. */
export function shiftMonth(month: string, by: number): string {
  const date = new Date(`${month}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + by);
  return date.toISOString().slice(0, 10);
}

export function EventCalendar({
  month,
  onMonth,
  lastMonth,
  events,
  today,
  day,
  onDay,
}: {
  /** First day of the month shown. */
  month: string;
  onMonth: (month: string) => void;
  /** The furthest month one can page to. */
  lastMonth: string;
  events: Event[];
  today: string;
  day: string | null;
  onDay: (day: string | null) => void;
}) {
  const t = useTranslations("EventsPage");
  const german = useLocale() === "de";
  const format = (value: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(german ? "de-DE" : "en-US", { ...options, timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`));

  // Weeks start on Sunday for Americans, on Monday in German.
  const firstWeekday = german ? 1 : 0;
  const blanks = (weekday(month) - firstWeekday + 7) % 7;
  const next = shiftMonth(month, 1);
  const days: string[] = [];
  for (let value = month; value < next; value = addDays(value, 1)) days.push(value);
  const arrow = "flex h-11 w-11 items-center justify-center rounded-full text-ink hover:bg-canvas-deep/60 disabled:opacity-25 disabled:hover:bg-transparent";

  return (
    <div role="group" aria-label={t("calendarLabel")}>
      <div className="mb-1 flex items-center justify-between">
        <p className="font-display text-lg font-bold text-ink" aria-live="polite">
          {format(month, { month: "long", year: "numeric" })}
        </p>
        <div className="-mr-2 flex">
          {([[-1, "previousMonth", "M12.5 4.5 7 10l5.5 5.5"], [1, "nextMonth", "M7.5 4.5 13 10l-5.5 5.5"]] as const).map(([by, label, path]) => (
            <button
              key={label}
              type="button"
              aria-label={t(label)}
              disabled={by < 0 ? month <= `${today.slice(0, 7)}-01` : month >= lastMonth}
              onClick={() => onMonth(shiftMonth(month, by))}
              className={arrow}
            >
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
                <path d={path} />
              </svg>
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-7">
        {Array.from({ length: 7 }, (_, index) => (
          // January 2023 began on a Sunday.
          <span key={index} aria-hidden="true" className="pb-1 text-center text-[0.82rem] text-ink-soft">
            {format(addDays("2023-01-01", index + firstWeekday), { weekday: "short" }).slice(0, 2)}
          </span>
        ))}
        {Array.from({ length: blanks }, (_, index) => (
          <span key={`blank-${index}`} />
        ))}
        {days.map((value) => {
          const list = events.filter((event) => runsBetween(event, value, value));
          const types = DOT_ORDER.filter((category) => list.some((event) => (event.category ?? "other") === category));
          const on = day === value;
          const past = value < today;
          return (
            <button
              key={value}
              type="button"
              disabled={past}
              aria-pressed={on}
              aria-current={value === today ? "date" : undefined}
              aria-label={`${format(value, { weekday: "long", month: "long", day: "numeric" })}, ${t("eventCount", { count: list.length })}`}
              onClick={() => onDay(on ? null : value)}
              className={`group flex min-w-0 flex-col items-center pb-1 pt-0.5 ${weekday(value) % 6 === 0 ? "bg-[#F8F4EA]" : ""}`}
            >
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full text-base transition-colors ${
                  on
                    ? "bg-ink font-bold text-white"
                    : past
                      ? "text-ink-soft/40"
                      : `${list.length > 0 ? "font-bold text-ink" : "text-ink-soft/75"} ${value === today ? "ring-2 ring-brass" : ""} group-hover:bg-canvas-deep/70`
                }`}
              >
                {Number(value.slice(8))}
              </span>
              <span className={`mt-0.5 flex min-h-2 max-w-full flex-wrap justify-center ${types.length > 3 ? "gap-0.5" : "gap-[3px]"}`} aria-hidden="true">
                {!past &&
                  types.map((category) => (
                    <span key={category} className={`rounded-full ${types.length > 3 ? "h-[5px] w-[5px]" : "h-2 w-2"}`} style={{ background: EVENT_COLORS[category] }} />
                  ))}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
