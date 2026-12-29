// src/components/events-browser.tsx
// The /events page: a plain list grouped by day, after the layout and notes
// the owner's side sent on 2026-12-29. It replaced Charlie's first version
// (a month calendar beside picture cards, 2026-10-14 to 2026-11-25), which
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
// - Near a base: 30 or 50 km (isNearBase, Terry's rule from 2026-11-25).
//   Starts with the visitor's "my base" (src/lib/my-base.ts).

"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Link } from "@/i18n/navigation";
import { BASE_NAMES, isNearBase, RADIUS_OPTIONS_KM } from "@/lib/bases";
import { dayCount, firstDay, groupByDay, isSeason, lastDay, monthOf, runsBetween, seasonEvents, weekday, weekendOf } from "@/lib/event-list";
import { addDays, eventTime } from "@/lib/event-times";
import { EVENT_CATEGORIES, EVENT_COLORS, EVENT_TYPES, type Event } from "@/lib/events";
import { matchesEvent } from "@/lib/search-matching";

// "All upcoming" is first so the one that's on is in view on a phone.
const RANGES = ["all", "today", "weekend", "week", "month", "dates"] as const;
type Range = (typeof RANGES)[number];
/** Days shown before "Show later dates". */
const DAYS_AT_FIRST = 10;
const STRIP_DAYS = 14;

const chip = "flex min-h-11 flex-none cursor-pointer items-center gap-2 whitespace-nowrap rounded-full px-4 font-medium transition-colors";
const field = "h-11 rounded-full border border-canvas-deep bg-white px-4 text-base text-ink focus:border-ink focus:outline-2 focus:outline-ink";
/** Sideways-swiping rows on a phone, right to the screen's edge. */
const swipe = "-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden";
const isDay = (value: string | null): value is string => value !== null && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

export function EventsBrowser({ events, today, myBase }: { events: Event[]; today: string; myBase: string | null }) {
  const t = useTranslations("EventsPage");
  const tType = useTranslations("EventCategories");
  const language = useLocale() === "de" ? "de-DE" : "en-US";
  const params = useSearchParams();
  const [daysShown, setDaysShown] = useState(DAYS_AT_FIRST);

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
  const groups = groupByDay(matching, from, to);
  const season = seasonEvents(matching, from, to);
  const shown = groups.slice(0, daysShown);
  const strip = Array.from({ length: STRIP_DAYS }, (_, index) => addDays(today, index));
  // The five types from the owner's list, plus older ones still in use.
  const types = [
    ...EVENT_TYPES,
    ...EVENT_CATEGORIES.filter(
      (category) =>
        !(EVENT_TYPES as readonly string[]).includes(category) &&
        (category === type || events.some((event) => event.category === category && lastDay(event) >= today)),
    ),
  ];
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

  /** Type | time | place | town. A part that's missing goes with its line. */
  function info(event: Event): string[] {
    const several = dayCount(event);
    const short = (value: string) => format(value, { weekday: "short" });
    const time = !event.timeKnown
      ? null
      : `${eventTime(event.startsAt)}${event.endsAt && eventTime(event.endsAt) !== "23:59" ? `–${eventTime(event.endsAt)}` : ""}`;
    const range = several === 2 ? `${short(firstDay(event))} + ${short(lastDay(event))}` : `${short(firstDay(event))} – ${short(lastDay(event))}`;
    return [several > 1 ? range : time, event.venue, event.city].filter((part): part is string => Boolean(part));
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
        <p className="text-[0.95rem] text-ink-soft lg:text-white/80">{t("seasonSub")}</p>
      </div>
      <ul className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 pb-2 [scrollbar-width:none] sm:-mx-8 sm:scroll-px-8 sm:px-8 lg:mx-0 lg:block lg:divide-y lg:divide-canvas-deep lg:overflow-visible lg:p-0 [&::-webkit-scrollbar]:hidden">
        {season.map((event) => (
          <li key={event.id} className="w-[72vw] max-w-[280px] flex-none snap-start lg:w-auto lg:max-w-none">
            <Link
              href={`/events/${event.id}`}
              className="flex h-full gap-3 rounded-2xl bg-white p-4 shadow-[0_2px_12px_rgba(16,24,66,0.07)] hover:bg-canvas lg:rounded-none lg:px-5 lg:shadow-none"
            >
              <Dot event={event} className="mt-[0.45rem]" />
              <span className="min-w-0">
                <span className="block font-semibold leading-snug text-ink">{event.title}</span>
                <span className="mt-0.5 block text-[0.92rem] text-ink-soft">{[event.venue, event.city].filter(Boolean).join(", ")}</span>
                <span className="mt-2 inline-block rounded-md bg-canvas-deep/70 px-2 py-0.5 text-sm font-semibold text-ink">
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
      {/* ---------- FILTERS ---------- */}
      <div className="flex flex-col gap-3 sm:rounded-2xl sm:bg-white sm:p-5 sm:shadow-[0_2px_12px_rgba(16,24,66,0.07)]">
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            type="search"
            value={query}
            onChange={(event) => choose({ q: event.target.value || null })}
            placeholder={t("search")}
            aria-label={t("search")}
            className={`${field} min-w-0 sm:flex-1`}
          />
          <div className="flex gap-2">
            <select
              value={base ?? ""}
              onChange={(event) => choose({ base: event.target.value || (myBase ? "" : null) })}
              aria-label={t("near")}
              className={`${field} min-w-0 flex-1 pr-2 font-medium sm:flex-none`}
            >
              <option value="">{t("allBases")}</option>
              {BASE_NAMES.map((name) => (
                <option key={name} value={name}>
                  {t("nearBase", { base: name })}
                </option>
              ))}
            </select>
            {base && (
              <select
                value={radius}
                onChange={(event) => choose({ km: event.target.value })}
                aria-label={t("distance")}
                className={`${field} flex-none pr-2 font-medium`}
              >
                {RADIUS_OPTIONS_KM.map((km) => (
                  <option key={km} value={km}>
                    {km} km
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div role="group" aria-label={t("whenLabel")} className={swipe}>
          {RANGES.map((range) => {
            const on = !day && when === range;
            return (
              <button
                key={range}
                type="button"
                aria-pressed={on}
                onClick={() => choose({ when: range === "all" ? null : range, day: null, ...(range === "dates" ? {} : { from: null, to: null }) })}
                className={`${chip} ${on ? "bg-ink text-white" : "bg-canvas-deep/60 text-ink hover:bg-canvas-deep"}`}
              >
                {rangeLabel[range]}
              </button>
            );
          })}
        </div>
        {when === "dates" && !day && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 font-medium text-ink">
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

        <div role="group" aria-label={t("typeLabel")} className={swipe}>
          <button
            type="button"
            aria-pressed={!type}
            onClick={() => choose({ type: null })}
            className={`${chip} border ${!type ? "border-ink bg-ink text-white" : "border-canvas-deep bg-white text-ink hover:border-ink"}`}
          >
            {t("allTypes")}
          </button>
          {types.map((category) => (
            <button
              key={category}
              type="button"
              aria-pressed={type === category}
              onClick={() => choose({ type: type === category ? null : category })}
              className={`${chip} border ${type === category ? "border-ink bg-ink text-white" : "border-canvas-deep bg-white text-ink hover:border-ink"}`}
            >
              <span className="h-2.5 w-2.5 rounded-full ring-1 ring-white/60" style={{ background: EVENT_COLORS[category] }} aria-hidden="true" />
              {tType(category)}
            </button>
          ))}
        </div>
      </div>

      {/* ---------- THE NEXT 14 DAYS ---------- */}
      <div
        role="group"
        aria-label={t("stripLabel")}
        className="-mx-5 mt-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:-mx-8 sm:px-8 lg:mx-0 lg:grid lg:grid-cols-[repeat(14,minmax(0,1fr))] lg:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {strip.map((value) => {
          const list = matching.filter((event) => !isSeason(event) && runsBetween(event, value, value));
          const on = day === value;
          const isWeekend = weekday(value) === 0 || weekday(value) === 6;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={on}
              aria-label={`${format(value, { weekday: "long", month: "long", day: "numeric" })}, ${t("eventCount", { count: list.length })}`}
              onClick={() => choose({ day: on ? null : value })}
              className={`flex h-[4.6rem] w-14 flex-none flex-col items-center justify-center rounded-xl leading-tight transition-colors lg:w-auto ${
                on ? "bg-ink text-white" : isWeekend ? "bg-canvas-deep/70 text-ink hover:bg-canvas-deep" : "bg-white text-ink hover:bg-canvas-deep/60"
              } ${value === today && !on ? "ring-2 ring-inset ring-ink" : ""}`}
            >
              <span className="text-[0.8rem] font-medium">{value === today ? t("today") : format(value, { weekday: "short" })}</span>
              <span className="text-lg font-bold">{Number(value.slice(8))}</span>
              <span className="mt-1 flex h-2 gap-1" aria-hidden="true">
                {list.slice(0, 3).map((event) => (
                  <Dot key={event.id} event={event} small />
                ))}
              </span>
            </button>
          );
        })}
      </div>

      {/* ---------- THE LIST ---------- */}
      <div className="mt-7 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_330px] lg:items-start">
        {/* Phones: the season row comes first, above the days. */}
        <div className="min-w-0 lg:hidden">{seasonBox}</div>

        <div className="min-w-0">
          <p className="sr-only" role="status">
            {t("eventCount", { count: groups.reduce((sum, group) => sum + group.events.length, 0) + season.length })}
          </p>
          {day && (
            <p className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-ink-soft">
              {format(day, { weekday: "long", month: "long", day: "numeric" })}
              <button type="button" onClick={() => choose({ day: null })} className="min-h-11 font-semibold text-brass hover:underline">
                {t("allDays")}
              </button>
            </p>
          )}

          {groups.length === 0 && (
            <div className="rounded-2xl bg-white p-6 shadow-[0_2px_12px_rgba(16,24,66,0.07)]">
              <p className="font-display text-lg font-bold text-ink">
                {base ? t("emptyNear", { base, km: radius }) : narrowed ? t("emptyFiltered") : t("emptyAll")}
              </p>
              {season.length > 0 && <p className="mt-1 text-ink-soft">{t("emptySeason")}</p>}
              <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1">
                {narrowed && (
                  <button type="button" onClick={clearAll} className="min-h-11 font-semibold text-brass hover:underline">
                    {t("showAll")}
                  </button>
                )}
                <Link href="/post-event" className="inline-flex min-h-11 items-center font-semibold text-brass hover:underline">
                  {t("add")}
                </Link>
              </div>
            </div>
          )}

          {shown.map((group) => {
            const label = dayLabel(group.day);
            return (
              // Not overflow-hidden: that would stop the day's bar sticking.
              <section key={group.day} className="mb-5 rounded-2xl bg-white shadow-[0_2px_12px_rgba(16,24,66,0.07)]">
                <h2 className="sticky top-[60px] z-10 flex flex-wrap items-baseline gap-x-3 rounded-t-2xl bg-[#EDE5D3] px-5 py-3 font-display font-bold text-ink lg:static">
                  {format(group.day, { weekday: "long", month: "short", day: "numeric" })}
                  {label && <span className="font-body text-[0.85rem] font-bold uppercase tracking-wide text-brass">{label}</span>}
                </h2>
                <ul className="divide-y divide-canvas-deep">
                  {group.events.map((event) => (
                    <li key={event.id}>
                      <Link
                        href={`/events/${event.id}`}
                        className="group flex items-center gap-4 px-5 py-4 hover:bg-canvas focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block text-[1.08rem] font-bold leading-snug text-ink group-hover:text-brass">{event.title}</span>
                          <span className="mt-1 block text-[0.95rem] leading-snug text-ink-soft">
                            {event.category && (
                              <span className="mr-0.5 inline-flex items-center gap-1.5 font-semibold text-ink">
                                <Dot event={event} small />
                                {tType(event.category)}
                              </span>
                            )}
                            {info(event).map((part, index) => (
                              <span key={index}>
                                {(index > 0 || event.category) && <span className="text-ink-soft/50"> | </span>}
                                {part}
                              </span>
                            ))}
                          </span>
                        </span>
                        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 flex-none text-ink-soft" aria-hidden="true">
                          <path d="m8 4 6 6-6 6" />
                        </svg>
                      </Link>
                    </li>
                  ))}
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

        <aside className="flex min-w-0 flex-col gap-5">
          <div className="hidden lg:block">{seasonBox}</div>
          <section className="rounded-2xl bg-[#EDE5D3] p-6">
            <h2 className="font-display text-xl font-bold text-ink">{t("knowHeading")}</h2>
            <p className="mt-1.5 text-ink-soft">{t("knowBody")}</p>
            <Link href="/post-event" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-brass px-6 font-semibold text-paper hover:bg-brass-deep">
              {t("addShort")}
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Dot({ event, small = false, className = "" }: { event: Event; small?: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`${small ? "h-2 w-2" : "h-2.5 w-2.5"} inline-block flex-none rounded-full ring-1 ring-white/70 ${className}`}
      style={{ background: EVENT_COLORS[event.category ?? "other"] }}
    />
  );
}
