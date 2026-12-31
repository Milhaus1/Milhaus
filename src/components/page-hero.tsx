// src/components/page-hero.tsx
// The header of all six sections: heading, a line and one button beside our
// own drawing of an evening scene, so they look like one site (the owner's
// side, 2026-12-31: "look alike"). Kept low since that day: at almost 400px
// (half a phone's screen) it took too long to get to the ads.
//
// The drawings are public/<section>/header-evening.svg, all 1600 × 480 with
// what matters on the right. A changed drawing needs a new file name, or
// browsers keep showing the old one.

import Image from "next/image";
import { Link } from "@/i18n/navigation";

export function PageHero({ image, heading, subhead, href, button }: { image: string; heading: string; subhead: string; href: string; button: string }) {
  return (
    // The picture sits on the right and fades into the plain night sky, so
    // it shows whole however wide the page is. On phones and tablets it's a
    // strip at the bottom, and a long text may reach into it: every section's
    // header has the same size (the owner's side, 2026-12-31).
    <div className="relative mb-5 overflow-hidden rounded-3xl bg-[#0E1438] text-white">
      <div className="absolute inset-x-0 bottom-0 h-[170px] [mask-image:linear-gradient(to_bottom,transparent,black_45%)] lg:left-auto lg:h-full lg:w-[min(66%,1000px)] lg:[mask-image:linear-gradient(to_right,transparent,black_38%)]">
        <Image src={image} alt="" fill priority className="object-cover object-[74%_100%]" />
      </div>
      <div className="relative flex min-h-[300px] flex-col items-start px-5 pb-14 pt-5 sm:px-8 sm:pt-7 lg:min-h-[240px] lg:max-w-[50%] lg:justify-center lg:px-9 lg:py-5 xl:max-w-[44%]">
        <h1 className="font-display text-[clamp(1.75rem,7.5vw,2.6rem)] font-bold lg:max-xl:text-[2.2rem] leading-tight tracking-tight">{heading}</h1>
        <p className="mt-1.5 leading-snug text-white/90 2xl:text-lg 2xl:leading-snug">{subhead}</p>
        <Link
          href={href}
          className="mt-4 inline-flex min-h-11 items-center rounded-full bg-white px-6 py-2 font-semibold text-ink transition-colors hover:bg-canvas-deep"
        >
          {button}
        </Link>
      </div>
    </div>
  );
}
