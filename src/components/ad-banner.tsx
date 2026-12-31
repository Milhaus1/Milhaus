// src/components/ad-banner.tsx
// How a Special Offers banner looks (the owner's side, 2026-12-31): logo,
// one sentence, a line and a button on the company's color, its photo
// fading in from the right. Always 2:1, on phone-size cards 3:2 so the text
// has room. On the homepage (`compact`) it stays flat on phones too and
// leaves out the second line there: taller cards cut off the photo's sides
// (the owner's side, 2026-12-31). Also the form's live preview, so what's typed is what appears.
//
// Sizes follow the card's own width (container units), not the screen's:
// the same banner is large on /offers and smaller on the homepage.

import Image from "next/image";
import { AdLabel } from "@/components/ad-label";
import { textOn, type AdBanner as Banner } from "@/lib/ad-banner";

export function AdBanner({
  banner,
  imageUrl,
  alt,
  priority,
  preview = false,
  compact = false,
}: {
  banner: Banner | null;
  /** A finished picture instead. Never cropped: another shape than 2:1
   * gets bars at the sides. */
  imageUrl?: string | null;
  alt: string;
  priority?: boolean;
  /** In the form: pictures may still be files on the person's computer. */
  preview?: boolean;
  /** The homepage's row. */
  compact?: boolean;
}) {
  const picture = (src: string, description: string, className: string, focus = 50) => (
    <Image
      src={src}
      alt={description}
      fill
      sizes="(min-width: 768px) 50vw, 100vw"
      unoptimized={preview}
      priority={priority}
      className={className}
      style={{ objectPosition: `${focus}% ${focus}%` }}
    />
  );

  if (!banner)
    return (
      <div className="relative aspect-[2/1] w-full overflow-hidden rounded-[20px] bg-ink">
        {imageUrl && picture(imageUrl, alt, "object-contain")}
        <AdLabel className="right-2.5 top-2.5" />
      </div>
    );

  const { background, accent, photo } = banner;
  const whole = banner.fit === "contain";
  return (
    <div className="@container w-full">
      <div className={`relative w-full overflow-hidden rounded-[20px] @sm:aspect-[2/1] ${compact ? "aspect-[16/9]" : "aspect-[3/2]"}`} style={{ background, color: textOn(background) }}>
        {photo && (
          <>
            <div className={`absolute inset-y-0 right-0 ${whole ? "w-[44%] bg-white" : "w-[68%]"}`}>
              {picture(photo, "", whole ? "object-contain p-[7%]" : "object-cover", whole ? 50 : banner.focus)}
            </div>
            {/* The photo takes two thirds and fades in early: with the color
                solid all the way behind the text there was hardly any
                photo left (the owner's side, 2026-12-31). A hair wider
                than the photo, or its edge would show. */}
            {!whole && <div className="absolute inset-y-0 right-0 w-[68.5%]" style={{ background: `linear-gradient(90deg, ${background} 2%, ${background}00 48%)` }} />}
          </>
        )}
        <div className={`absolute inset-y-0 left-0 flex flex-col items-start p-[5%] pr-0 ${photo ? (whole ? "w-[54%]" : "w-[56%] @sm:w-[52%] @md:w-[50%]") : "w-[92%]"}`}
          // A glow in the banner's own color keeps the text readable where
          // it reaches onto the photo, bright ones too.
          style={photo && !whole ? { textShadow: `0 0 3px ${background}, 0 0 10px ${background}, 0 0 18px ${background}` } : undefined}
        >
          {banner.logo ? (
            // Gives way when a long sentence needs the room.
            <span className="flex h-[27%] min-h-0 w-[86%] items-start">
              {/* eslint-disable-next-line @next/next/no-img-element -- already small, and its white box has to be as wide as the logo */}
              <img
                src={banner.logo}
                alt={banner.name}
                className={`max-h-full max-w-full object-contain object-left-top ${banner.logoBox ? "rounded-md bg-white px-2.5 py-1.5" : ""}`}
              />
            </span>
          ) : (
            <span className="font-semibold leading-tight" style={{ fontSize: "clamp(14px, 2.8cqw, 20px)" }}>
              {banner.name}
            </span>
          )}
          <span
            className="mt-auto line-clamp-3 font-display font-bold leading-[1.16] tracking-tight [overflow-wrap:anywhere] [text-wrap:balance]"
            style={{ fontSize: "clamp(17px, 4.3cqw, 32px)" }}
          >
            {banner.headline}
          </span>
          {banner.line && (
            <span className={`mt-[1.5%] leading-snug opacity-90 ${compact ? "hidden @sm:line-clamp-1" : "line-clamp-2"}`} style={{ fontSize: "clamp(13px, 2.4cqw, 18px)" }}>
              {banner.line}
            </span>
          )}
          <span
            className="mt-[4%] inline-block max-w-full truncate rounded-full px-[1.4em] py-[0.6em] font-semibold leading-tight"
            style={{ background: accent, color: textOn(accent), fontSize: "clamp(13px, 2.4cqw, 17px)", textShadow: "none" }}
          >
            {banner.button}
          </span>
        </div>
        <AdLabel className="right-2.5 top-2.5" />
      </div>
    </div>
  );
}
