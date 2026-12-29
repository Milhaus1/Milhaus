// src/components/share-button.tsx
// "Share" on every home, car and item page (the owner's side, 2026-12-29),
// for sending an ad to a husband or wife. On a phone it opens the phone's
// own share menu (WhatsApp, Messages, …); where the browser has none, it
// copies the link and says so.

"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

export function ShareButton({ title, url }: { title: string; url: string }) {
  const t = useTranslations("ShareButton");
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
      } catch {
        // Closed the share menu without picking anything.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setState("copied");
      setTimeout(() => setState("idle"), 2500);
    } catch {
      setState("manual");
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={share}
        className="flex w-full items-center justify-center gap-2 rounded-md px-4 py-2.5 text-sm font-semibold text-ink-soft hover:text-ink"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
          <path d="M12 15V4m0 0L8 8m4-4 4 4M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7" />
        </svg>
        <span aria-live="polite">{state === "copied" ? t("copied") : t("share")}</span>
      </button>
      {state === "manual" && (
        <input
          readOnly
          value={url}
          autoFocus
          aria-label={t("share")}
          onFocus={(event) => event.currentTarget.select()}
          className="w-full rounded-md border border-canvas-deep bg-paper px-3 py-2 text-sm text-charcoal"
        />
      )}
    </>
  );
}
