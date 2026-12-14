// src/components/post-sections.tsx
// The titled text sections on a home, car or business page — Charlie's
// layout email (2026-12-14) with mockups: instead of one block of text,
// "About the home / Location / Good to know", "About this car /
// Features & equipment / Good to know" and "About us / Services / How to
// book", each with a small icon and a line between them. A section with
// no text is left out, so older posts (all their text in the first box)
// just show one section.
//
// A "list" section (a car's features) shows one item per line in two
// columns; past LIST_PREVIEW items the rest fold away behind "Show all",
// using <details> so it needs no client-side JavaScript.

import type { ReactNode } from "react";

export type SectionIcon = "home" | "pin" | "info" | "car" | "list" | "people" | "briefcase" | "calendar" | "box" | "star";

// Outline icons, 24×24 (Heroicons-style strokes), same style as
// placeholder-card.tsx.
const ICONS: Record<SectionIcon, string> = {
  home: "M3 10.5 12 3l9 7.5M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5",
  pin: "M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Zm0-9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-10v5m0-8h.01",
  car: "M3 13 5 7.5A2 2 0 0 1 6.9 6h10.2a2 2 0 0 1 1.9 1.5L21 13v5a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-1H6v1a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5Zm0 0h18M7 16h.01M17 16h.01",
  list: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  people: "M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20m16 0v-1.5a3.5 3.5 0 0 0-2.5-3.35M15 4.15a3.5 3.5 0 0 1 0 6.7M13.5 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z",
  briefcase: "M4 8h16v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V8Zm5 0V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V8M4 13h16",
  calendar: "M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Zm-1 5h16M8 4v4m8-4v4",
  box: "M4 7.5 12 3l8 4.5v9L12 21l-8-4.5v-9Zm0 0 8 4.5m0 0 8-4.5M12 12v9",
  star: "m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3Z",
};

/** Items shown before "Show all" in a list section. */
const LIST_PREVIEW = 12;

export type PostSection = {
  icon: SectionIcon;
  heading: string;
  text: string | null | undefined;
  /** One item per line, in two columns (car features). */
  asList?: boolean;
  /** Extra content under the text, e.g. a WhatsApp button. */
  footer?: ReactNode;
};

function SectionHeading({ icon, children }: { icon: SectionIcon; children: ReactNode }) {
  return (
    <h2 className="mb-3 flex items-center gap-2 font-body text-lg font-semibold text-ink">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-5 w-5 flex-shrink-0 text-ink-soft"
        aria-hidden="true"
      >
        <path d={ICONS[icon]} />
      </svg>
      {children}
    </h2>
  );
}

/** "• Heated seats", "- Heated seats" and "Heated seats" all become one
 * item; blank lines are dropped. */
function listItems(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.replace(/^\s*(?:[•●▪◦*·-]|\d+[.)])\s*/, "").trim())
    .filter(Boolean);
}

function ItemList({ items }: { items: string[] }) {
  return (
    <ul className="grid list-disc gap-x-8 gap-y-1 pl-5 text-[0.95rem] text-charcoal marker:text-ink-soft/60 sm:grid-cols-2">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}

export function PostSections({ sections, showAllLabel }: { sections: PostSection[]; showAllLabel: string }) {
  const shown = sections.filter((section) => section.text?.trim() || section.footer);
  if (shown.length === 0) return null;

  return (
    <div className="mt-8 divide-y divide-canvas-deep border-y border-canvas-deep">
      {shown.map((section) => {
        const items = section.asList && section.text ? listItems(section.text) : null;
        return (
          <section key={section.heading} className="py-6">
            <SectionHeading icon={section.icon}>{section.heading}</SectionHeading>
            {items ? (
              <>
                <ItemList items={items.slice(0, LIST_PREVIEW)} />
                {items.length > LIST_PREVIEW && (
                  <details className="group mt-1">
                    <summary className="mt-3 inline-block cursor-pointer list-none rounded-md border border-ink/40 px-4 py-2 text-sm font-semibold text-ink hover:border-ink group-open:hidden">
                      {showAllLabel}
                    </summary>
                    <ItemList items={items.slice(LIST_PREVIEW)} />
                  </details>
                )}
              </>
            ) : (
              section.text?.trim() && (
                <p className="whitespace-pre-line text-[0.98rem] leading-relaxed text-charcoal">{section.text.trim()}</p>
              )
            )}
            {section.footer && <div className="mt-4">{section.footer}</div>}
          </section>
        );
      })}
    </div>
  );
}
