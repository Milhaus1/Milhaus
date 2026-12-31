// src/components/home-row.tsx
// One row on the homepage: heading, "View all" and its cards. On a phone
// the cards sit side by side and swipe sideways, with the next one peeking
// in; from 640px they're a grid (the 2026-12-29 new look). Before, a phone
// stacked every card of all six rows, which made the page 11,000px long.
//
// The heading is a link to the section too (the owner's side, 2026-12-30):
// people tapped it, and otherwise had to scroll up to the menu.

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";

export function HomeRow({
  heading,
  href,
  viewAll,
  note,
  stacked = false,
  wide = false,
  children,
}: {
  heading: string;
  /** Where the heading and "View all" lead. */
  href: string;
  viewAll?: string;
  /** Small text in place of "View all" (Special Offers). */
  note?: string;
  /** Under each other on a phone instead of swiping (small business cards). */
  stacked?: boolean;
  /** Three wide banners instead of four cards (Special Offers). */
  wide?: boolean;
  children: ReactNode;
}) {
  const t = useTranslations("HomePage");
  return (
    <section className="mx-auto mt-11 max-w-[1600px] sm:mt-14">
      <div className="mb-4 flex items-baseline justify-between gap-4 px-5 sm:mb-5 sm:px-8">
        <h2 className="font-display text-[1.45rem] font-bold leading-tight tracking-tight text-ink sm:text-[1.75rem]">
          <Link href={href} className="-my-2 inline-block rounded-md py-2 decoration-2 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">
            {/* The arrow never ends up alone on a second line. */}
            {heading}
            <span aria-hidden="true" className="text-brass">{"\u00A0"}→</span>
          </Link>
        </h2>
        {viewAll && (
          <Link href={href} className="flex-none font-semibold text-brass underline-offset-4 hover:underline">
            {/* Phones: just "View all", next to the heading it belongs to. */}
            <span className="sm:hidden" aria-hidden="true">{t("viewAll")}</span>
            <span className="max-sm:sr-only">{viewAll}</span>
          </Link>
        )}
        {note && <p className="hidden flex-none text-sm text-ink-soft sm:block">{note}</p>}
      </div>
      <div
        className={
          stacked
            ? "grid grid-cols-1 gap-3 px-5 sm:grid-cols-2 sm:gap-6 sm:px-8 xl:grid-cols-4"
            : wide
              ? "flex snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 pb-5 [scrollbar-width:none] *:w-[86vw] *:max-w-[440px] *:flex-none *:snap-start md:grid md:grid-cols-2 md:gap-6 md:overflow-visible md:px-8 md:*:w-auto md:*:max-w-none xl:grid-cols-3 [&::-webkit-scrollbar]:hidden"
              : "flex snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 pb-1 [scrollbar-width:none] *:w-[74vw] *:max-w-[300px] *:flex-none *:snap-start sm:grid sm:grid-cols-2 sm:gap-6 sm:overflow-visible sm:px-8 sm:*:w-auto sm:*:max-w-none xl:grid-cols-4 [&::-webkit-scrollbar]:hidden"
        }
      >
        {children}
      </div>
    </section>
  );
}
