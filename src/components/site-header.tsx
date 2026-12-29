// src/components/site-header.tsx
// Sticky nav bar — ported from the "NAV" section of
// /design-reference/milhaus-landing-mockup.html. Async server component:
// reads the session on every request to swap "Sign in" for the signed-in
// state, so it's never stale the way a client-fetched version could be.

import { getLocale, getTranslations } from "next-intl/server";
import Image from "next/image";
import NextLink from "next/link";
import { Avatar } from "@/components/avatar";
import { HomeLink } from "@/components/home-link";
import { LanguageToggle } from "@/components/language-toggle";
import { MobileNavToggle } from "@/components/mobile-nav-toggle";
import { Link } from "@/i18n/navigation";
import { isAdminRole } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";

// Cream (text-paper), matching the logo wordmark and every other nav
// link/button — these two (DE/Admin) used to be the one red (text-brass)
// pair in an otherwise all-cream header, which read as inconsistent
// rather than intentional (unlike Post An Ad/Sign In's solid brass
// background, the site's one deliberate primary-CTA accent).
const toggleButtonClass =
  "rounded-full px-3 py-2 text-sm font-semibold text-paper opacity-85 transition-opacity hover:opacity-100";

export async function SiteHeader({
  translatedPage = true,
}: { translatedPage?: boolean } = {}) {
  const t = await getTranslations("SiteHeader");
  // Between xl and 2xl (1280–1535px) the header scales down a step in
  // place — logo, link text, gaps, button padding — rather than moving
  // anything; 1536px+ is unchanged. This started for German only, whose
  // labels ("Dienstleistungen", "Anzeige aufgeben") are much longer: with
  // Contact as a 6th link (2026-11-09) it ran 163px off a 1280px laptop.
  // Buy & Sell's return as a 7th link (2026-12-12) pushed English 19px
  // over too, so the small step now applies in both languages, and
  // German pages get a smaller one still at every desktop width
  // (`germanSmall`, used in place of `small`) — even at 1536px+ the full
  // sizes ran 117px over. And German shows the full header only from
  // 1536px (`wide`): at 1280px a signed-in German header was still 112px
  // too wide, so 1280–1535px gets the menu button, as tablets do.
  const isGerman = (await getLocale()) === "de";
  const fit = (base: string, small: string, germanSmall = "") =>
    `${base} ${isGerman && germanSmall ? germanSmall : small}`;
  const wide = isGerman ? "2xl:flex" : "xl:flex";
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let isAdmin = false;
  let accountName = "";
  let accountPhotoUrl: string | null = null;
  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role, display_name, photo_url")
      .eq("id", user.id)
      .single();
    isAdmin = isAdminRole(profile?.role);
    accountName = profile?.display_name ?? user.email ?? "?";
    accountPhotoUrl = profile?.photo_url ?? null;
  }

  return (
    <header className="sticky top-0 z-50 bg-ink text-paper">
      <div
        className={fit(
          "relative mx-auto flex max-w-[1600px] items-center justify-between gap-4 px-5 py-2.5 sm:gap-6 sm:px-8",
          "xl:gap-4 2xl:gap-6",
        )}
      >
        <HomeLink className="flex flex-shrink-0 items-center">
          {/* h-7, not h-10, below md — this logo file is a ~8.5:1 wide
              lockup; at h-10 it renders ~338px wide, which alone exceeds
              the ~329px of content width a typical phone viewport has
              left after this header's own px-8 padding. flex-shrink-0
              (needed so desktop's nav/buttons don't squeeze the logo)
              meant it held that full width regardless, pushing
              MobileNavToggle's hamburger button off-screen entirely
              rather than just tight against it — not a hidden/non-
              rendering button, an overflowing one. h-7 (~237px wide)
              leaves comfortable room for the button beside it even on
              the narrowest common phone widths. */}
          <Image
            src="/brand/milhaus-logo-cream-red-horizontal.png"
            alt="Milhaus"
            width={1994}
            height={236}
            priority
            className={fit("h-7 w-auto md:h-8", "xl:h-7 2xl:h-8", "xl:h-6")}
          />
        </HomeLink>

        {/* Trimmed from 6 items to 4 — "List your home" and "For
            landlords" moved to the footer only. Fewer, clearer choices is
            itself a discoverability win, on top of the hero's unified
            search being the primary way to find something now. Events
            added back as a 5th per Charlie's ideas slide (2026-10-14). */}
        {/* xl, not md: logo + 5 links + DE/Post An Ad/Log In need ~1200px.
            Switching at md pushed the right-side buttons off-screen (and
            gave the page a horizontal scrollbar) on every tablet and small
            laptop between 768 and ~1200px; those get the hamburger now. */}
        <nav
          className={fit(
            `hidden gap-6 whitespace-nowrap text-[0.92rem] font-medium ${wide}`,
            "xl:gap-4 xl:text-[0.86rem] 2xl:gap-6 2xl:text-[0.92rem]",
            "xl:gap-2.5 xl:text-[0.78rem]",
          )}
        >
          <Link
            href="/listings"
            className="opacity-85 transition-opacity hover:opacity-100"
          >
            {t("homes")}
          </Link>
          <Link
            href="/cars"
            className="opacity-85 transition-opacity hover:opacity-100"
          >
            {t("cars")}
          </Link>
          {/* Buy & Sell back after Cars (Terry, 2026-12-12, the boss's
              request) — it was retired for Special Offers on 2026-10-26;
              both stay now. */}
          <Link
            href="/products"
            className="opacity-85 transition-opacity hover:opacity-100"
          >
            {t("buySell")}
          </Link>
          <Link
            href="/offers"
            className="opacity-85 transition-opacity hover:opacity-100"
          >
            {t("specialOffers")}
          </Link>
          <Link
            href="/services"
            className="opacity-85 transition-opacity hover:opacity-100"
          >
            {t("services")}
          </Link>
          <Link
            href="/events"
            className="opacity-85 transition-opacity hover:opacity-100"
          >
            {t("events")}
          </Link>
          {/* Contact was a 7th link here from 2026-11-09 (Charlie). Moved
              out for the calmer header the owner's side chose on
              2026-12-29; it's in the menu on phones and in the footer. */}
        </nav>

        <div
          className={fit(
            `hidden flex-shrink-0 items-center gap-3 ${wide}`,
            "xl:gap-2 2xl:gap-3",
            "xl:gap-1.5",
          )}
        >
          {/* Same slot/style as the Admin link — DE/EN always shows here;
              Admin joins it alongside for admins, rather than replacing it. */}
          <LanguageToggle
            className={toggleButtonClass}
            preservePath={translatedPage}
          />
          <Link
            href="/favorites"
            title={t("favorites")}
            aria-label={t("favorites")}
            className="flex h-10 w-10 items-center justify-center rounded-full opacity-85 transition-opacity hover:opacity-100"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="h-[22px] w-[22px]" aria-hidden="true">
              <path d="M12 21s-7.5-4.6-10-9.1C.6 8.8 1.8 5 5.3 4 7.6 3.3 9.8 4.3 12 7c2.2-2.7 4.4-3.7 6.7-3 3.5 1 4.7 4.8 3.3 7.9C19.5 16.4 12 21 12 21z" />
            </svg>
          </Link>
          {user ? (
            <>
              {/* Plain next/link, not the i18n one — /admin sits outside
                  the [locale] segment entirely (see src/app/admin/layout.tsx),
                  so it shouldn't get a locale prefix. */}
              {isAdmin && (
                <NextLink href="/admin" className={toggleButtonClass}>
                  {t("admin")}
                </NextLink>
              )}
              {/* The avatar doubles as the way into /my-listings — a
                  compact circle instead of the email text this replaced,
                  so it also works as the "click the poster" affordance
                  pattern used elsewhere (SellerCard, /sellers/[id]). */}
              <Link
                href="/my-listings"
                title={accountName}
                className="opacity-85 hover:opacity-100"
              >
                <Avatar
                  name={accountName}
                  photoUrl={accountPhotoUrl}
                  size="sm"
                />
              </Link>
              {/* Post An Ad sits immediately before the auth button in
                  both states (Sign Out here, Log In when signed out) —
                  Charlie's ask; this used to render after Sign Out. */}
              <Link
                href="/post-ad"
                className={fit(
                  "rounded-full bg-brass px-5 py-2.5 text-base font-semibold text-paper transition-colors hover:bg-brass-deep",
                  "xl:px-3.5 xl:text-[0.95rem] 2xl:px-5 2xl:text-base",
                  "xl:px-2.5 xl:text-sm",
                )}
              >
                {t("postAd")}
              </Link>
              <form action="/auth/sign-out" method="post">
                <button
                  type="submit"
                  className={fit(
                    "rounded-full px-3 py-2.5 text-sm font-semibold opacity-85 transition-opacity hover:opacity-100",
                    "xl:px-3.5 2xl:px-5",
                    "xl:px-2.5",
                  )}
                >
                  {t("signOut")}
                </button>
              </form>
            </>
          ) : (
            <>
              <Link
                href="/sign-in"
                className={fit(
                  "rounded-full px-4 py-2.5 text-base font-semibold text-paper opacity-85 transition-opacity hover:opacity-100",
                  "xl:px-3.5 xl:text-[0.95rem] 2xl:px-5 2xl:text-base",
                  "xl:px-2.5 xl:text-sm",
                )}
              >
                {t("signIn")}
              </Link>
              {/* "Browse listings" is now covered by the nav's "Homes" link
                  (and the hero's own unified search); this slot is a single
                  prominent CTA instead — one click to a chooser between the
                  four post flows, matching the "Post an Ad" button Charlie
                  asked for. The one solid red button in the header since
                  2026-12-29 (it was Log In before): ads are what the site
                  lives on, so that's the action that should draw the eye. */}
              {/* text-base, not text-sm — Charlie's "Big Letters" ask
                  (his ideas slide) for these two specifically; every
                  other nav link/button stays at its existing size. */}
              <Link
                href="/post-ad"
                className={fit(
                  "rounded-full bg-brass px-5 py-2.5 text-base font-semibold text-paper transition-colors hover:bg-brass-deep",
                  "xl:px-3.5 xl:text-[0.95rem] 2xl:px-5 2xl:text-base",
                  "xl:px-2.5 xl:text-sm",
                )}
              >
                {t("postAd")}
              </Link>
            </>
          )}
        </div>

        <MobileNavToggle
          translatedPage={translatedPage}
          wideOnly={isGerman}
          isAdmin={isAdmin}
          isSignedIn={!!user}
          accountName={accountName}
          accountPhotoUrl={accountPhotoUrl}
        />
      </div>
    </header>
  );
}
