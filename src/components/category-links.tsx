// src/components/category-links.tsx
// The six sections as big buttons with icons, right under the homepage's
// search (the 2026-12-29 new look). On phones and tablets they used to be
// reachable only through the menu button. Navy instead of white since later
// that day, with the first row half over the photo (the owner's side). The
// thin light ring keeps their edge visible against the dark photo. On the homepage they replace the links in the header
// (header-links.tsx).

import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

// Outline icons, 24×24, same style as placeholder-card.tsx.
const CATEGORIES = [
  { key: "homes", href: "/listings", icon: "M3 11 12 4l9 7M5 9.5V20h5v-6h4v6h5V9.5" },
  { key: "cars", href: "/cars", icon: "M5 17H3v-5l2.5-6h13L21 12v5h-2M9 17h6M3 12h18M7 15.5a1.8 1.8 0 1 0 .01 0M17 15.5a1.8 1.8 0 1 0 .01 0" },
  { key: "buySell", href: "/products", icon: "M5 8h14l1 12H4L5 8M8.5 10.5V7a3.5 3.5 0 0 1 7 0v3.5" },
  { key: "specialOffers", href: "/offers", icon: "M3 12V4h8l10 10-8 8L3 12M7.5 8.5h.01" },
  { key: "services", href: "/services", icon: "M3 8h18v12H3V8M8 8V4h8v4M3 13h18M12 12v2" },
  { key: "events", href: "/events", icon: "M4 6h16v14H4V6M4 11h16M8 3v5M16 3v5" },
] as const;

export async function CategoryLinks() {
  const t = await getTranslations("SiteHeader");
  const tHome = await getTranslations("HomePage");
  return (
    <nav
      aria-label={tHome("categoriesLabel")}
      className="relative mx-auto -mt-[42px] grid max-w-[1600px] grid-cols-3 gap-2 px-5 sm:-mt-11 sm:gap-3 sm:px-8 lg:-mt-12 lg:grid-cols-6 lg:gap-4"
    >
      {/* Under the mouse, clicked, tapped or picked with the keyboard, a tile
          lifts, grows and gets brighter (the owner's side, 2026-12-29; 5% was too
          little to notice). For people who switched animations off it
          changes at once instead of gliding. "transform", not Tailwind's
          scale-*, which browsers from before 2022 ignore. "[&:hover]", not
          "hover:", which does nothing on laptops with a touchscreen that say
          they have no mouse: there the tiles only moved on a click. */}
      {CATEGORIES.map(({ key, href, icon }) => (
        <Link
          key={key}
          href={href}
          className="flex min-w-0 flex-col items-center gap-2 rounded-2xl bg-ink px-1 py-4 shadow-[0_6px_18px_rgba(8,12,36,0.35)] ring-1 ring-white/20 text-center text-[0.82rem] font-semibold leading-tight text-white transition duration-200 ease-out [&:hover]:z-10 [&:hover]:[transform:translateY(-6px)_scale(1.12)] [&:hover]:bg-[#24368C] focus-visible:z-10 focus-visible:[transform:translateY(-6px)_scale(1.12)] focus-visible:bg-[#24368C] active:z-10 active:[transform:translateY(-6px)_scale(1.12)] active:bg-[#24368C] motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink sm:text-base lg:py-5"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className="h-7 w-7" aria-hidden="true">
            <path d={icon} />
          </svg>
          <span className="max-w-full hyphens-auto break-words">{t(key)}</span>
        </Link>
      ))}
    </nav>
  );
}
