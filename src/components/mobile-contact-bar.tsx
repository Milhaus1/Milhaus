// src/components/mobile-contact-bar.tsx
// On a phone, the price and a contact button that stay at the bottom while
// someone reads down a car's page (2026-12-30). Hidden while the contact
// box itself is on screen, so there are never two of the same button.

"use client";

import { useEffect, useState } from "react";

export function MobileContactBar({ watch, children }: { /** id of the contact box. */ watch: string; children: React.ReactNode }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const box = document.getElementById(watch);
    if (!box) return;
    // Only once it has gone out at the top, not before it's been reached.
    const observer = new IntersectionObserver(([entry]) => setShown(!entry.isIntersecting && entry.boundingClientRect.top < 0));
    observer.observe(box);
    return () => observer.disconnect();
  }, [watch]);
  return (
    <div
      inert={!shown}
      // Under the cookie banner (z-50).
      className={`fixed inset-x-0 bottom-0 z-40 border-t border-canvas-deep bg-white px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-6px_20px_rgba(16,24,66,0.12)] transition-transform duration-200 motion-reduce:transition-none lg:hidden ${shown ? "" : "translate-y-full"}`}
    >
      {children}
    </div>
  );
}
