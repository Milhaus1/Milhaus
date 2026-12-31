// src/components/place-map.tsx
// The Google map on an event's page (the owner's side, 2026-12-29) and in
// a home's Location section (2026-12-31). Google sees a visitor's IP
// address as soon as its map loads, which in Germany needs their OK first.
// So the page shows a drawn map of ours (public/events/map.svg), and
// Google's opens on a tap. Nothing is remembered; the privacy policy (2.9)
// describes it. No API key needed.

"use client";

import { useState } from "react";

export function PlaceMap({
  place,
  language,
  zoom,
  labels,
  className = "h-64 sm:h-80",
}: {
  place: string;
  language: string;
  /** 15 is a neighborhood, 17 a few houses. Without it Google picks what
   * fits, which for a town or postal code is all of it, outlined. */
  zoom?: number;
  labels: { title: string; show: string; note: string };
  /** The height. */
  className?: string;
}) {
  const [shown, setShown] = useState(false);
  const frame = `relative overflow-hidden rounded-2xl border border-canvas-deep bg-canvas ${className}`;

  if (shown)
    return (
      <div className={frame}>
        <iframe
          title={labels.title}
          src={`https://www.google.com/maps?${new URLSearchParams({ q: place, ...(zoom ? { z: String(zoom) } : {}), hl: language, output: "embed" })}`}
          referrerPolicy="no-referrer-when-downgrade"
          allowFullScreen
          className="h-full w-full border-0"
        />
      </div>
    );
  return (
    <button type="button" onClick={() => setShown(true)} aria-label={`${labels.show}. ${labels.title}`} className={`${frame} group block w-full cursor-pointer`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a small drawing, nothing to optimize */}
      <img src="/events/map.svg" alt="" className="absolute inset-0 h-full w-full object-cover" />
      <span className="relative flex h-full flex-col items-center justify-center gap-3 px-5 text-center">
        <svg viewBox="0 0 24 24" className="h-12 w-12 text-brass drop-shadow-md transition-transform group-hover:-translate-y-1" aria-hidden="true">
          <path d="M12 22s7.5-7.2 7.5-12.5a7.5 7.5 0 0 0-15 0C4.5 14.8 12 22 12 22Z" fill="currentColor" />
          <circle cx="12" cy="9.5" r="2.8" fill="#fff" />
        </svg>
        <span className="rounded-full bg-ink px-6 py-3 font-semibold text-white shadow-md group-hover:bg-ink-soft">{labels.show}</span>
        <span className="rounded-lg bg-white/90 px-3 py-1 text-sm text-ink-soft">{labels.note}</span>
      </span>
    </button>
  );
}
