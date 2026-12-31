// src/components/traffic-tracker.tsx
// Counts views and contact clicks on an ad or business page (2026-12-28).
// Put it once on the page; it listens for clicks on any link marked
// data-contact="whatsapp | email | phone | website" (WhatsAppButton,
// ContactLink and SellerCard set it), so the buttons themselves stay
// server components. Events have calendar and directions instead of phone
// and so on (2026-12-31); the Events page itself is kind="events".
//
// Each thing counts once per ad until the page is reloaded, so tapping
// twice isn't two enquiries. That is remembered in this module only:
// nothing is stored on the visitor's device, no cookie and no browser
// storage. Runs in the browser rather than while rendering, which keeps
// link previews and most crawlers out of the numbers.
//
// Everyone counts except visitors who pressed "Decline" on the cookie
// banner (the owner's side, 2026-12-30). Until then only those who had
// pressed "Accept" did, which missed most visits. Allowed without asking
// because nothing is stored on the device or about the person; section 2.6
// of the privacy policy and the banner say so. Keep all three in step.

"use client";

import { useEffect } from "react";
import { getStoredConsent } from "@/lib/cookie-consent";
import type { CountedEvent, CountedKind } from "@/lib/traffic";

const counted = new Set<string>();

function count(kind: CountedKind, id: string, event: CountedEvent) {
  if (getStoredConsent() === "declined") return;
  const key = `${id}:${event}`;
  if (counted.has(key)) return;
  counted.add(key);
  // keepalive: the click may be taking the visitor away from the page.
  fetch("/api/track", {
    method: "POST",
    keepalive: true,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ kind, id, event }),
  }).catch(() => {});
}

export function TrafficTracker({ kind, id }: { kind: CountedKind; id: string }) {
  useEffect(() => {
    count(kind, id, "view");
    function onClick(event: MouseEvent) {
      // auxclick also fires for the right button; only a middle click opens the link.
      if (event.type === "auxclick" && event.button !== 1) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-contact]") : null;
      if (link) count(kind, id, link.dataset.contact as CountedEvent);
    }
    document.addEventListener("click", onClick);
    document.addEventListener("auxclick", onClick);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("auxclick", onClick);
    };
  }, [kind, id]);
  return null;
}
