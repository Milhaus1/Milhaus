// src/components/photo-showcase.tsx
// The photos at the top of a car's page (the owner's side, 2026-12-30: "a
// little boring, needs more life"). Before (listing-photo-gallery.tsx,
// still used by homes, items and services) one very wide photo cut off the
// car's roof and wheels, above up to twenty small thumbnails.
//
// Now one large photo you can swipe or click through, on wide screens with
// the next two beside it, and "All 20 photos". Tapping any opens it full
// screen (photo-lightbox.tsx).

"use client";

import { useTranslations } from "next-intl";
import Image from "next/image";
import { useRef, useState } from "react";
import { LightboxTrigger } from "@/components/photo-lightbox";

export function PhotoShowcase({ photos, alt }: { photos: string[]; alt: string }) {
  const t = useTranslations("PhotoGallery");
  const track = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const count = photos.length;
  // The two after the current one, starting over at the end.
  const beside = count > 2 ? [1, 2].map((step) => (current + step) % count) : [];

  function go(step: number) {
    const el = track.current;
    if (!el) return;
    const next = (current + step + count) % count;
    // From the last back to the first: jump, don't rewind past all of them.
    el.scrollTo({ left: next * el.clientWidth, behavior: Math.abs(next - current) === 1 ? "smooth" : "instant" });
  }

  const arrow =
    "absolute top-1/2 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink shadow-md transition hover:bg-white focus-visible:outline-2 focus-visible:outline-ink sm:flex";

  return (
    <div className={`grid gap-2 lg:h-[clamp(420px,62vh,620px)] ${beside.length > 0 ? "lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" : ""}`}>
      <div className="relative aspect-[4/3] min-h-0 min-w-0 overflow-hidden bg-canvas-deep sm:rounded-3xl lg:aspect-auto">
        <div
          ref={track}
          onScroll={(event) => setCurrent(Math.min(count - 1, Math.round(event.currentTarget.scrollLeft / event.currentTarget.clientWidth)))}
          className="flex h-full snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {photos.map((photo, index) => (
            <LightboxTrigger key={photo} photos={photos} index={index} alt={alt} className="relative h-full w-full flex-none snap-center">
              <Image
                src={photo}
                alt={index === 0 ? alt : ""}
                fill
                sizes="(min-width: 1024px) 820px, 100vw"
                className="object-cover"
                priority={index === 0}
                loading={index === 0 ? undefined : "lazy"}
              />
            </LightboxTrigger>
          ))}
        </div>
        {count > 1 && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label={t("previous")} className={`${arrow} left-4`}>
              <Chevron flip />
            </button>
            <button type="button" onClick={() => go(1)} aria-label={t("next")} className={`${arrow} right-4`}>
              <Chevron />
            </button>
            <span className="pointer-events-none absolute bottom-4 left-4 rounded-full bg-black/60 px-3.5 py-1.5 text-[0.95rem] font-semibold text-white">
              {t("counter", { current: current + 1, total: count })}
            </span>
            <div className={`absolute bottom-3 right-3 ${beside.length > 0 ? "lg:hidden" : ""}`}>
              <AllPhotos photos={photos} alt={alt} />
            </div>
          </>
        )}
      </div>

      {beside.length > 0 && (
        <div className="hidden min-h-0 grid-rows-2 gap-2 lg:grid">
          {beside.map((index, place) => (
            <div key={place} className="relative min-h-0">
              <LightboxTrigger photos={photos} index={index} alt={alt} className="group relative h-full w-full overflow-hidden rounded-3xl bg-canvas-deep">
                <Image
                  key={photos[index]}
                  src={photos[index]}
                  alt=""
                  fill
                  sizes="420px"
                  className="object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none"
                />
              </LightboxTrigger>
              {place === 1 && (
                <div className="absolute bottom-4 right-4">
                  <AllPhotos photos={photos} alt={alt} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AllPhotos({ photos, alt }: { photos: string[]; alt: string }) {
  const t = useTranslations("PhotoGallery");
  return (
    <LightboxTrigger photos={photos} index={0} alt={alt} className="flex min-h-11 items-center gap-2 rounded-full bg-white px-4 text-[0.95rem] font-semibold text-ink shadow-md hover:bg-canvas">
      <span className="flex items-center gap-2">
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden="true">
          <path d="M2 2h7v7H2zM11 2h7v7h-7zM2 11h7v7H2zM11 11h7v7h-7z" />
        </svg>
        {t("allPhotos", { count: photos.length })}
      </span>
    </LightboxTrigger>
  );
}

function Chevron({ flip = false }: { flip?: boolean }) {
  return (
    <svg viewBox="0 0 20 20" className={`h-5 w-5 ${flip ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m7.5 4 6 6-6 6" />
    </svg>
  );
}
