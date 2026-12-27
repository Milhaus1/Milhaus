// src/components/traffic-tracker.tsx
// Counts views and contact clicks on an ad or business page (2026-12-28).
// Put it once on the page; it listens for clicks on any link marked
// data-contact="whatsapp | email | phone | website" (WhatsAppButton,
// ContactLink and SellerCard set it), so the buttons themselves stay
// server components.
//
// Each thing counts once per ad until the page is reloaded, so tapping
// twice isn't two enquiries. That is remembered in this module only:
// nothing is stored on the visitor's device, no cookie and no browser
// storage. Runs in the browser rather than while rendering, which keeps
// link previews and most crawlers out of the numbers.
//
// Only visitors who accepted the cookie banner are counted: section 2.6 of
// the privacy policy says page-view statistics run only then. To count
// everyone, change the policy first, then drop the consent check here.

"use client";

import { useEffect } from "react";
import { COOKIE_CONSENT_EVENT, getStoredConsent } from "@/lib/cookie-consent";
import type { TrafficEvent, TrafficKind } from "@/lib/traffic";

const counted = new Set<string>();

function count(kind: TrafficKind, id: string, event: TrafficEvent) {
  if (getStoredConsent() !== "accepted") return;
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

export function TrafficTracker({ kind, id }: { kind: TrafficKind; id: string }) {
  useEffect(() => {
    const countView = () => count(kind, id, "view");
    countView();
    // Accepting the banner while on the page counts the view then.
    window.addEventListener(COOKIE_CONSENT_EVENT, countView);
    function onClick(event: MouseEvent) {
      // auxclick also fires for the right button; only a middle click opens the link.
      if (event.type === "auxclick" && event.button !== 1) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-contact]") : null;
      if (link) count(kind, id, link.dataset.contact as TrafficEvent);
    }
    document.addEventListener("click", onClick);
    document.addEventListener("auxclick", onClick);
    return () => {
      window.removeEventListener(COOKIE_CONSENT_EVENT, countView);
      document.removeEventListener("click", onClick);
      document.removeEventListener("auxclick", onClick);
    };
  }, [kind, id]);
  return null;
}
