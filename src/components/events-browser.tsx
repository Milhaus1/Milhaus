// src/components/events-browser.tsx
// The /events page: a plain list grouped by day, after the layout and notes
// the owner's side sent on 2026-12-29. It replaced Charlie's first version
// (picture cards beside a month calendar, 2026-10-14 to 2026-11-25), which
// was English only, had long markets marked on every single day and hid its
// filters in drop-down panels.
//
// - What's in the list and what's "Running all season": src/lib/event-list.ts.
// - The whole row links to the event's page, which has the organizer link.
// - On a phone the day's bar stays under the header while you scroll
//   through that day, and the season events are a row that swipes sideways.
// - Every filter works at once, there's no Apply button. They're kept in
//   the address (?when=…), so coming back from an event, or sending the
//   link to someone, shows the same list.
// - Color is only a marker (the owner's side, 2026-12-30): the types are
//   navy tiles with a cream pictogram and an edge in their color, which
//   comes back as dots in the calendar and as the frame of each event's
//   picture. Before, the tiles were drawings in full color: too childish.
//   "Add your event" is in the page's header only, once.
// - Near a base: 30 or 50 km (isNearBase, Terry's rule from 2026-11-25).
//   Starts with the visitor's "my base" (src/lib/my-base.ts).

"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { EventCalendar } from "@/components/event-calendar";
import { EventIcon, EventPicture } from "@/components/event-icon";
import { Link } from "@/i18n/navigation";
import { BASE_NAMES, isNearBase, RADIUS_OPTIONS_KM } from "@/lib/bases";
import { dayCount, eventHours, firstDay, groupByDay, isSeason, lastDay, monthOf, seasonEvents, weekendOf } from "@/lib/event-list";
import { addDays } from "@/lib/event-times";
import { EVENT_CATEGORIES, EVENT_COLORS, EVENT_TYPES, type Event } from "@/lib/events";
import { matchesEvent } from "@/lib/search-matching";

// "All upcoming" is first so the one that's on is in view on a phone.
const RANGES = ["all", "today", "weekend", "week", "month", "dates"] as const;
type Range = (typeof RANGES)[number];
/** Days shown before "Show later dates". */
const DAYS_AT_FIRST = 10;

const field =
  "h-12 min-w-0 rounded-xl border border-canvas-deep bg-white px-3.5 text-base text-ink focus:border-ink focus:outline-2 focus:outline-ink";
const isDay = (value: string | null): value is string => value !== null && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

export function EventsBrowser({ events, today, myBase }: { events: Event[]; today: string; myBase: string | null }) {
  const t = useTranslations("EventsPage");
  const tType = useTranslations("EventCategories");
  const language = useLocale() === "de" ? "de-DE" : "en-US";
  const params = useSearchParams();
  const [daysShown, setDaysShown] = useState(DAYS_AT_FIRST);
  const listRef = useRef<HTMLDivElement>(null);

  // Days are plain "YYYY-MM-DD", so they're formatted in UTC to stay put.
  const format = (day: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(language, { ...options, timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
  const shortDate = (day: string) => format(day, { month: "short", day: "numeric" });

  // ---- what's chosen, from the address
  const when = (RANGES as readonly string[]).includes(params.get("when") ?? "") ? (params.get("when") as Range) : "all";
  const day = isDay(params.get("day")) && params.get("day")! >= today ? params.get("day") : null;
  const pickedFrom = isDay(params.get("from")) ? params.get("from") : null;
  const pickedTo = isDay(params.get("to")) ? params.get("to") : null;
  const type = EVENT_CATEGORIES.find((category) => category === params.get("type")) ?? null;
  const baseParam = params.get("base") ?? myBase ?? "";
  const base = BASE_NAMES.find((name) => name === baseParam) ?? null;
  const radius = params.get("km") === "30" ? 30 : 50;
  const query = params.get("q") ?? "";

  function choose(changes: Record<string, string | null>) {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) next.delete(key);
      else next.set(key, value);
    }
    window.history.replaceState(null, "", `${window.location.pathname}${next.size > 0 ? `?${next}` : ""}`);
    setDaysShown(DAYS_AT_FIRST);
  }

  const [saturday, sunday] = weekendOf(today);
  const month = monthOf(today);
  // The month in the calendar; near a month's end it opens on the next.
  const [calendarMonth, setCalendarMonth] = useState(day ? `${day.slice(0, 7)}-01` : month[0]);
  const later = (value: string) => (value < today ? today : value);
  const [from, to]: [string, string | null] = day
    ? [day, day]
    : when === "today"
      ? [today, today]
      : when === "weekend"
        ? [later(saturday), sunday]
        : when === "week"
          ? [today, addDays(today, 6)]
          : when === "month"
            ? [later(month[0]), month[1]]
            : when === "dates"
              ? [pickedFrom ? later(pickedFrom) : today, pickedTo]
              : [today, null];

  // ---- everything but the dates, then the dates
  const matching = useMemo(
    () =>
      events.filter(
        (event) =>
          lastDay(event) >= today &&
          (!type || event.category === type) &&
          (!base || isNearBase(event, base, radius)) &&
          (!query.trim() || matchesEvent(event, query.trim().toLowerCase())),
      ),
    [events, today, type, base, radius, query],
  );
  const groups = groupByDay(matching, from, to, day !== null);
  // A picked day has them in its own list.
  const season = day ? [] : seasonEvents(matching, from, to);
  const shown = groups.slice(0, daysShown);
  // The owner's list, plus older types still in use.
  const types = [
    ...EVENT_TYPES,
    ...EVENT_CATEGORIES.filter(
      (category) =>
        !(EVENT_TYPES as readonly string[]).includes(category) &&
        (category === type || events.some((event) => event.category === category && lastDay(event) >= today)),
    ),
  ];
  const lastMonth = events.reduce((latest, event) => (lastDay(event) > latest ? lastDay(event) : latest), month[0]).slice(0, 7) + "-01";
  const calendar = (
    <EventCalendar
      month={calendarMonth}
      onMonth={setCalendarMonth}
      lastMonth={lastMonth}
      events={matching}
      today={today}
      day={day}
      onDay={(value) => {
        choose({ day: value });
        // On a phone the list is further down than the calendar.
        if (value && window.innerWidth < 1024) requestAnimationFrame(() => listRef.current?.scrollIntoView({ block: "start" }));
      }}
    />
  );
  const narrowed = Boolean(type || base || query.trim() || day || when !== "all");
  const clearAll = () => choose({ when: null, day: null, from: null, to: null, type: null, base: myBase ? "" : null, km: null, q: null });

  const rangeLabel: Record<Range, string> = {
    today: t("today"),
    weekend: t("weekend"),
    week: t("week"),
    month: format(month[0], { month: "long" }),
    all: t("all"),
    dates: t("dates"),
  };

  /** "19:30–21:30", "Sat + Sun", "until Jan 6" or nothing, and "Town hall, Stuttgart". */
  function info(event: Event): { when: string | null; where: string } {
    const where = [event.venue, event.city].filter(Boolean).join(", ");
    if (event.weekly) return { when: [eventHours(event), t("everyWeek")].filter(Boolean).join(" · "), where };
    if (isSeason(event)) return { when: t("untilDate", { date: shortDate(lastDay(event)) }), where };
    const several = dayCount(event);
    const short = (value: string) => format(value, { weekday: "short" });
    const range = several === 2 ? `${short(firstDay(event))} + ${short(lastDay(event))}` : `${short(firstDay(event))} – ${short(lastDay(event))}`;
    return { when: several > 1 ? range : eventHours(event), where };
  }

  function dayLabel(value: string): string | null {
    if (value === today) return t("today");
    if (value === addDays(today, 1)) return t("tomorrow");
    return value === saturday || value === sunday ? t("weekend") : null;
  }

  const seasonBox = season.length > 0 && (
    <section aria-label={t("seasonHeading")} className="min-w-0 lg:overflow-hidden lg:rounded-2xl lg:bg-white lg:shadow-[0_2px_12px_rgba(16,24,66,0.07)]">
      <div className="mb-3 lg:mb-0 lg:bg-ink lg:px-5 lg:py-4 lg:text-white">
        <h2 className="font-display text-xl font-bold leading-tight">{t("seasonHeading")}</h2>
        <p className="text-ink-soft lg:text-white/80">{t("seasonSub")}</p>
      </div>
      <ul className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 pb-2 [scrollbar-width:none] sm:-mx-8 sm:scroll-px-8 sm:px-8 lg:mx-0 lg:block lg:divide-y lg:divide-canvas-deep lg:overflow-visible lg:p-0 [&::-webkit-scrollbar]:hidden">
        {season.map((event) => (
          <li key={event.id} className="w-[78vw] max-w-[320px] flex-none snap-start lg:w-auto lg:max-w-none">
            <Link
              href={`/events/${event.id}`}
              className="group flex h-full items-center gap-3.5 rounded-2xl bg-white p-3 shadow-[0_2px_12px_rgba(16,24,66,0.07)] hover:bg-canvas lg:rounded-none lg:px-4 lg:shadow-none"
            >
              <EventPicture event={event} className="h-[4.5rem] w-[4.5rem] border-3" iconClassName="h-8 w-8" />
              <span className="min-w-0">
                <span className="block font-semibold leading-snug text-ink group-hover:text-brass">{event.title}</span>
                {event.titleGerman && <span lang="de" className="block text-[0.9rem] leading-snug text-ink-soft/85">{event.titleGerman}</span>}
                <span className="mt-0.5 block text-[0.95rem] leading-snug text-ink-soft">{[event.venue, event.city].filter(Boolean).join(", ")}</span>
                <span className="mt-0.5 block text-[0.95rem] font-semibold text-brass">
                  {firstDay(event) > today
                    ? `${shortDate(firstDay(event))} – ${shortDate(lastDay(event))}`
                    : t("untilDate", { date: shortDate(lastDay(event)) })}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <div>
      {/* ---------- TYPES ---------- */}
      <div
        role="group"
        aria-label={t("typeLabel")}
        className="-mx-5 mb-5 flex gap-3 overflow-x-auto px-5 py-1.5 [scrollbar-width:none] sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {types.map((category) => {
          const on = type === category;
          return (
            <button
              key={category}
              type="button"
              aria-pressed={on}
              onClick={() => choose({ type: on ? null : category })}
              className="relative flex w-36 flex-none flex-col items-center gap-2.5 overflow-hidden rounded-2xl px-2 pb-5 pt-5 text-[#F3EAD3] transition duration-200 hover:-translate-y-0.5 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink lg:w-auto lg:flex-1"
              // The chosen one is filled with its color.
              style={{ background: on ? EVENT_COLORS[category] : "var(--ink)" }}
            >
              <EventIcon category={category} className="h-11 w-11 flex-none" />
              <span className="flex flex-1 items-center text-center text-[0.95rem] font-semibold leading-tight">
                {tType(category)}
              </span>
              {on && <span aria-hidden="true" className="absolute left-3 top-2 text-lg font-bold">✓</span>}
              <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[7px]" style={{ background: EVENT_COLORS[category] }} />
            </button>
          );
        })}
      </div>

      <div className="rounded-2xl bg-white p-4 shadow-[0_2px_12px_rgba(16,24,66,0.07)] sm:p-5">
        {/* ---------- FILTERS ---------- */}
        <div className="grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-2 lg:grid-cols-[minmax(0,1.5fr)_repeat(2,minmax(0,1fr))]">
          <input
            type="search"
            value={query}
            onChange={(event) => choose({ q: event.target.value || null })}
            placeholder={t("search")}
            aria-label={t("search")}
            className={`${field} min-[420px]:col-span-2 lg:col-span-1`}
          />
          <select
            value={day ? "day" : when}
            onChange={(event) => {
              const range = event.target.value;
              choose({ when: range === "all" ? null : range, day: null, ...(range === "dates" ? {} : { from: null, to: null }) });
            }}
            aria-label={t("whenLabel")}
            className={field}
          >
            {day && <option value="day">{format(day, { weekday: "short", month: "short", day: "numeric" })}</option>}
            {RANGES.map((range) => (
              <option key={range} value={range}>
                {rangeLabel[range]}
              </option>
            ))}
          </select>
          <div className="flex min-w-0 gap-2.5">
            <select
              value={base ?? ""}
              onChange={(event) => choose({ base: event.target.value || (myBase ? "" : null) })}
              aria-label={t("near")}
              className={`${field} flex-1`}
            >
              <option value="">{t("allBases")}</option>
              {BASE_NAMES.map((name) => (
                <option key={name} value={name}>
                  {t("nearBase", { base: name })}
                </option>
              ))}
            </select>
            {base && (
              <select value={radius} onChange={(event) => choose({ km: event.target.value })} aria-label={t("distance")} className={`${field} flex-none`}>
                {RADIUS_OPTIONS_KM.map((km) => (
                  <option key={km} value={km}>
                    {km} km
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
        {when === "dates" && !day && (
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 font-medium text-ink">
            <label className="flex items-center gap-2">
              {t("from")}
              <input type="date" min={today} value={pickedFrom ?? ""} onChange={(event) => choose({ from: event.target.value || null })} className={field} />
            </label>
            <label className="flex items-center gap-2">
              {t("to")}
              <input type="date" min={pickedFrom ?? today} value={pickedTo ?? ""} onChange={(event) => choose({ to: event.target.value || null })} className={field} />
            </label>
          </div>
        )}

        {/* Phones and tablets: the calendar is part of the filters; on a
            computer it's beside the list. */}
        <div className="mx-auto mt-4 max-w-md lg:hidden">{calendar}</div>
      </div>
      {narrowed && (
        <button type="button" onClick={clearAll} className="mt-2 min-h-11 font-semibold text-brass hover:underline">
          {t("showAll")}
        </button>
      )}

      {/* ---------- THE LIST ---------- */}
      <div className="mt-7 grid grid-cols-1 gap-9 lg:grid-cols-[minmax(0,1fr)_330px] lg:items-start lg:gap-8">
        {/* Phones: the season row comes first, above the days. */}
        <div className="min-w-0 lg:hidden">{seasonBox}</div>

        <div ref={listRef} className="min-w-0 scroll-mt-20">
          <p className="sr-only" role="status">
            {t("eventCount", { count: groups.reduce((sum, group) => sum + group.events.length, 0) + season.length })}
          </p>
          {groups.length === 0 && (
            <div className="rounded-2xl bg-white p-6 shadow-[0_2px_12px_rgba(16,24,66,0.07)]">
              <p className="font-display text-lg font-bold text-ink">
                {base ? t("emptyNear", { base, km: radius }) : narrowed ? t("emptyFiltered") : t("emptyAll")}
              </p>
              {season.length > 0 && <p className="mt-1 text-ink-soft">{t("emptySeason")}</p>}
            </div>
          )}

          {shown.map((group) => {
            const label = dayLabel(group.day);
            return (
              <section key={group.day} className="mb-6 rounded-2xl bg-white shadow-[0_2px_12px_rgba(16,24,66,0.07)]">
                <h2 className="sticky top-[60px] z-10 flex flex-wrap items-baseline gap-x-2.5 rounded-t-2xl bg-[#EDE5D3] px-5 py-2.5 font-display text-lg font-bold text-ink lg:static">
                  {format(group.day, { weekday: "long", month: "long", day: "numeric" })}
                  {label && <span className="font-body text-base font-semibold text-brass">{label}</span>}
                </h2>
                <ul className="divide-y divide-canvas-deep overflow-hidden rounded-b-2xl">
                  {group.events.map((event) => {
                    const { when: time, where } = info(event);
                    return (
                      <li key={event.id}>
                        <Link
                          href={`/events/${event.id}`}
                          className="group flex items-center gap-4 p-3 hover:bg-canvas focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink sm:gap-5 sm:p-4"
                        >
                          <EventPicture event={event} className="h-[5.5rem] w-[5.5rem] border-4 sm:h-28 sm:w-40" />
                          <span className="min-w-0 flex-1">
                            {event.category && (
                              <span className="mb-1 flex items-center gap-2 text-[0.9rem] font-semibold text-ink-soft">
                                <span aria-hidden="true" className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: EVENT_COLORS[event.category] }} />
                                {tType(event.category)}
                              </span>
                            )}
                            <span className="block text-[1.08rem] font-bold leading-snug text-ink [overflow-wrap:anywhere] group-hover:text-brass sm:text-[1.2rem]">{event.title}</span>
                            {event.titleGerman && <span lang="de" className="block text-[0.95rem] leading-snug text-ink-soft/85 [overflow-wrap:anywhere]">{event.titleGerman}</span>}
                            <span className="mt-1 block leading-snug text-ink-soft">
                              {time && <span className="font-semibold text-ink">{time} · </span>}
                              {where}
                            </span>
                          </span>
                          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="hidden h-5 w-5 flex-none text-ink-soft/60 group-hover:text-brass sm:block" aria-hidden="true">
                            <path d="m8 4 6 6-6 6" />
                          </svg>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}

          {groups.length > shown.length && (
            <div className="text-center">
              <button
                type="button"
                onClick={() => setDaysShown((count) => count + DAYS_AT_FIRST)}
                className="min-h-12 rounded-full border border-ink/40 px-7 font-semibold text-ink hover:border-ink"
              >
                {t("later")}
              </button>
            </div>
          )}
        </div>

        <aside className="hidden min-w-0 lg:block">
          <div className="mb-6 rounded-2xl bg-white p-4 shadow-[0_2px_12px_rgba(16,24,66,0.07)]">{calendar}</div>
          {seasonBox}
        </aside>
      </div>
    </div>
  );
}
