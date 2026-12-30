// src/components/posted-date.tsx
// When something was posted, in the admin lists (the owner's side,
// 2026-12-30: nobody could tell what was new or how long it had been
// there). Always the first posting: a renewal, an edit or a dealer's
// nightly import doesn't change it. German time, English like all of Admin.

const dateFormatter = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "Europe/Berlin" });
const timeFormatter = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "Europe/Berlin" });
const dayFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" });
/** Calendar days, so something from last night is "Yesterday". */
const dayNumber = (date: Date) => Date.parse(dayFormatter.format(date)) / 86_400_000;

export function PostedDate({ at, inline = false }: { at: string; inline?: boolean }) {
  const date = new Date(at);
  const days = dayNumber(new Date()) - dayNumber(date);
  const ago = days <= 0 ? "Today" : days === 1 ? "Yesterday" : `${days} days ago`;
  const full = `${dateFormatter.format(date)}, ${timeFormatter.format(date)}`;
  if (inline) return <>{`${full} (${ago.toLowerCase()})`}</>;
  return (
    <span className="block whitespace-nowrap">
      <span className={`block ${days <= 1 ? "font-semibold text-olive-deep" : "text-ink"}`}>{ago}</span>
      <span className="block text-xs text-ink-soft">{dateFormatter.format(date)}</span>
      <span className="block text-xs text-ink-soft">{timeFormatter.format(date)}</span>
    </span>
  );
}
