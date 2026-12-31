// src/components/page-hero.tsx
// The header of Homes, Buy & Sell, Special Offers and Services: heading, a
// line and one button on our own drawing of an evening scene, so all
// sections look like one site (the owner's side, 2026-12-31: "look alike,
// like Cars, Homes and Events"). Cars and Events were first and have the
// same look in their own pages.
//
// The drawings are public/<section>/header-evening.svg, all 1600 × 480 with
// what matters on the right. A changed drawing needs a new file name, or
// browsers keep showing the old one.

import Image from "next/image";
import { Link } from "@/i18n/navigation";

export function PageHero({ image, heading, subhead, href, button }: { image: string; heading: string; subhead: string; href: string; button: string }) {
  return (
    // Up to a tablet's width the text stands above the picture, which keeps
    // its height under it: some sections have a long text. The background is
    // the sky's top color, so no edge shows.
    <div className="relative mb-6 overflow-hidden rounded-3xl bg-[#0A0E2B] text-white">
      <div className="absolute inset-x-0 bottom-0 h-[330px] lg:h-[356px] xl:h-full">
        <Image src={image} alt="" fill priority className="object-cover object-[74%_100%] sm:object-right-bottom" />
      </div>
      <div className="absolute inset-0 bg-gradient-to-b from-ink/60 via-ink/20 to-transparent lg:bg-gradient-to-r lg:from-ink/70 lg:via-ink/20" />
      <div className="relative px-6 pb-52 pt-7 sm:px-10 sm:pb-56 sm:pt-10 lg:max-w-[45%] lg:pb-28 lg:pt-12">
        <h1 className="font-display text-[clamp(2.1rem,9vw,3.25rem)] font-bold leading-tight tracking-tight">{heading}</h1>
        <p className="mt-2 max-w-[38ch] text-lg leading-snug text-white/90 sm:max-w-[52ch] sm:text-xl lg:max-w-[38ch]">{subhead}</p>
        <Link
          href={href}
          className="mt-5 inline-flex min-h-12 items-center rounded-full bg-white px-6 py-2 font-semibold text-ink transition-colors hover:bg-canvas-deep"
        >
          {button}
        </Link>
      </div>
    </div>
  );
}
