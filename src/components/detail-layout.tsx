// src/components/detail-layout.tsx
// The shared pieces of the detail-page layout from Charlie's mockups
// (layout email, 2026-12-14; built for homes, cars, Buy & Sell items,
// businesses and events at Terry's request the same day):
//
// - DetailColumns: the title on the left with a contact box beside it on
//   the right that stays in view while scrolling (sticky), and the rest
//   of the page under the title. On a phone everything is one column and
//   the contact box comes straight after the title, so price and contact
//   buttons are never at the bottom of a long page.
// - FactGrid: the row of boxed facts with icons (bedrooms, mileage, …).
// - SidebarBox / SidebarRows / ContactLink: the contact box itself.
//
// Server components only (no client JavaScript).

import type { ReactNode } from "react";

export type DetailIcon =
  | "bed"
  | "bath"
  | "size"
  | "parking"
  | "calendar"
  | "guests"
  | "moon"
  | "gauge"
  | "gears"
  | "globe"
  | "truck"
  | "tag"
  | "pin"
  | "clock"
  | "mail"
  | "phone"
  | "instagram"
  | "facebook"
  | "box"
  | "bolt"
  | "bank"
  | "calculator"
  | "wifi"
  | "flame"
  | "stove"
  | "fuel"
  | "wheel"
  | "timer"
  | "shield"
  | "car"
  | "user";

// Outline icons, 24×24 (Heroicons-style strokes), same style as
// post-sections.tsx and placeholder-card.tsx.
const PATHS: Record<DetailIcon, string> = {
  bed: "M3 18V7m0 7h18v4M3 14V11a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v3m10 0v-2a3 3 0 0 0-3-3h-5",
  bath: "M4 12h16v3a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-3Zm2 0V6a2 2 0 0 1 3.5-1.3M7 19l-1 2m11-2 1 2",
  size: "M4 4h16v16H4V4Zm4 0v3m4-3v4m4-4v3M4 8h3m-3 4h4m-4 4h3",
  parking: "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm4 14V7h4a3 3 0 0 1 0 6H9",
  calendar: "M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Zm-1 5h16M8 4v4m8-4v4",
  guests: "M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20m16 0v-1.5a3.5 3.5 0 0 0-2.5-3.35M15 4.15a3.5 3.5 0 0 1 0 6.7M13.5 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z",
  moon: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z",
  gauge: "M12 21a9 9 0 1 1 9-9M12 12l4-4M7 12h.01M12 7h.01M17 12h.01",
  gears: "M6 4v16M12 4v16M18 4v8M6 12h12",
  globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm-9-9h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18",
  truck: "M3 6h11v10H3V6Zm11 4h4l3 3v3h-7m-9 0a2 2 0 1 0 4 0m6 0a2 2 0 1 0 4 0",
  tag: "M3 12V4h8l9 9-8 8-9-9Zm5-4h.01",
  pin: "M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Zm0-9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-13v4l3 2",
  mail: "M4 6h16v12H4V6Zm0 0 8 7 8-7",
  phone: "M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1Z",
  instagram: "M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Zm5 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm5-9.5h.01",
  facebook: "M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8Z",
  box: "M4 7.5 12 3l8 4.5v9L12 21l-8-4.5v-9Zm0 0 8 4.5m0 0 8-4.5M12 12v9",
  wifi: "M4 10a12 12 0 0 1 16 0M7 13.500a7.500 7.500 0 0 1 10 0M10 17a3 3 0 0 1 4 0M12 20h.01",
  flame: "M12 21a6.500 6.500 0 0 0 6.500-6.500c0-3.500-2.500-5-3.500-7-.8 1.300-1.300 2-2 2.500C13 7 11.500 4.500 9.500 3c.3 3.500-4 6-4 11.500A6.500 6.500 0 0 0 12 21Z",
  stove: "M4 4h16v16H4V4Zm0 5h16M8 6.500h.01M12 6.500h.01M8 12.500h8V17H8v-4.500Z",
  bank: "M4 9.500 12 4l8 5.500H4ZM6 10v7m4-7v7m4-7v7m4-7v7M4 20h16M4 17.500h16",
  calculator: "M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm2 4h8M8.500 12h.01M12 12h.01M15.500 12h.01M8.500 16.500h.01M12 16.500h.01M15.500 16.500h.01",
  bolt: "M13 3 5 14h6l-1 7 8-11h-6l1-7Z",
  fuel: "M5 20V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v15M4 20h11M7.500 7.500h4v3.500h-4zM14 11h1.500a1.500 1.500 0 0 1 1.500 1.500V16a1.500 1.500 0 0 0 3 0V9l-3-3",
  wheel: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-6.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5ZM12 3v6.500M4.200 16.500l5.600-3.250M19.800 16.500l-5.600-3.250",
  timer: "M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm0-12v4l2.500 2M9.500 2.500h5",
  shield: "M12 3 5 6v5.500c0 4.300 2.900 7.700 7 9.500 4.100-1.800 7-5.200 7-9.500V6l-7-3Zm-3 9 2.200 2.200L15.200 10",
  car: "M3 13 5 7.5A2 2 0 0 1 6.900 6h10.200a2 2 0 0 1 1.900 1.500L21 13v5a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-1H6v1a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5Zm0 0h18M7 16h.01M17 16h.01",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0",
};

export function DetailIconSvg({ icon, className = "h-5 w-5" }: { icon: DetailIcon; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`${className} flex-shrink-0`}
      aria-hidden="true"
    >
      <path d={PATHS[icon]} />
    </svg>
  );
}

/** Title (top left), contact box (right, sticky on wide screens, straight
 * after the title on phones), and the page body (under the title). */
export function DetailColumns({ header, sidebar, children }: { header: ReactNode; sidebar: ReactNode; children: ReactNode }) {
  return (
    // The 1fr second row keeps the tall sidebar from stretching the title
    // row: a grid item spanning a flexible row isn't counted when the
    // first (auto) row is sized.
    <div className="mt-6 grid grid-cols-1 gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:grid-rows-[auto_1fr]">
      <div className="min-w-0 lg:col-start-1 lg:row-start-1">{header}</div>
      <aside className="min-w-0 lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
        {sidebar}
      </aside>
      <div className="min-w-0 lg:col-start-1 lg:row-start-2">{children}</div>
    </div>
  );
}

export type Fact = { icon: DetailIcon; value: ReactNode; label: string };

/** The boxed facts under the title. Boxes are 2 across on a phone, 3 on
 * a tablet, and as many as fit (`wide`, up to 5) next to the sidebar. */
export function FactGrid({ facts, wide = 3 }: { facts: Fact[]; wide?: 3 | 4 | 5 }) {
  if (facts.length === 0) return null;
  const wideClass = wide === 5 ? "xl:grid-cols-5" : wide === 4 ? "xl:grid-cols-4" : "xl:grid-cols-3";
  return (
    <div className={`grid grid-cols-2 gap-2.5 sm:grid-cols-3 ${wideClass}`}>
      {facts.map((fact) => (
        <div key={fact.label} className="rounded-md border border-canvas-deep bg-paper px-3.5 py-3">
          <DetailIconSvg icon={fact.icon} className="mb-1.5 h-5 w-5 text-ink-soft" />
          <div className="font-body text-[0.95rem] font-semibold leading-snug text-ink">{fact.value}</div>
          <div className="mt-0.5 font-body text-[0.72rem] text-ink-soft">{fact.label}</div>
        </div>
      ))}
    </div>
  );
}

export function SidebarBox({ children }: { children: ReactNode }) {
  return <div className="rounded-md border border-canvas-deep bg-paper p-5 shadow-[0_6px_18px_rgba(27,42,58,0.05)]">{children}</div>;
}

/** Label / value pairs, e.g. "Mileage — 50,000 mi". */
export function SidebarRows({ rows }: { rows: [string, ReactNode][] }) {
  const shown = rows.filter(([, value]) => value != null && value !== "");
  if (shown.length === 0) return null;
  return (
    <dl className="mt-4 divide-y divide-canvas-deep border-y border-canvas-deep text-sm">
      {shown.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4 py-2">
          <dt className="text-ink-soft">{label}</dt>
          <dd className="text-right font-semibold text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A full-width button in the contact box. "primary" is the site's red
 * (Email); "outline" the bordered one (Call, Website, …). WhatsApp has
 * its own green WhatsAppButton. */
export function ContactLink({
  href,
  icon,
  children,
  variant = "outline",
  external = false,
}: {
  href: string;
  icon?: DetailIcon;
  children: ReactNode;
  variant?: "primary" | "outline";
  external?: boolean;
}) {
  const classes =
    variant === "primary"
      ? "bg-brass text-paper hover:bg-brass-deep"
      : "border border-ink/40 text-ink hover:border-ink";
  return (
    <a
      href={href}
      // What the traffic counter counts it as (traffic-tracker.tsx).
      data-contact={href.startsWith("mailto:") ? "email" : href.startsWith("tel:") ? "phone" : "website"}
      {...(external ? { target: "_blank", rel: "noopener noreferrer nofollow ugc" } : {})}
      className={`flex w-full items-center justify-center gap-2 rounded-md px-4 py-2.5 text-center text-sm font-semibold transition-[transform,box-shadow] hover:-translate-y-px ${classes}`}
    >
      {icon && <DetailIconSvg icon={icon} className="h-4 w-4" />}
      <span className="min-w-0 break-words">{children}</span>
    </a>
  );
}
