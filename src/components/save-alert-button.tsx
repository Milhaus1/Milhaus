// src/components/save-alert-button.tsx
// "Email me new matches" under the filters on Homes, Cars and Buy & Sell
// (2026-12-29). Saves the search as it's filtered right now. It says
// what they're signing up for before the click: German law wants that
// for emails, and the click is the proof. Signed out, it leads to sign-in and
// then to a page with the same button, with the search still in place.

"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveAlert, type SaveAlertResult } from "@/app/actions/alerts";
import { Link } from "@/i18n/navigation";
import type { SearchFilters, SearchKind } from "@/lib/saved-search";

export function SaveAlertButton({
  kind,
  filters,
  signedIn,
  className = "mb-7",
}: {
  kind: SearchKind;
  filters: SearchFilters;
  signedIn: boolean;
  className?: string;
}) {
  const t = useTranslations("SaveAlert");
  const prefix = useLocale() === "de" ? "/de" : "";
  const router = useRouter();
  const [busy, startSaving] = useTransition();
  const [result, setResult] = useState<SaveAlertResult | null>(null);

  function handleClick() {
    const toSignIn = () => {
      const back = `${prefix}/favorites/new-alert?${new URLSearchParams({ kind, search: JSON.stringify(filters) })}`;
      router.push(`${prefix}/sign-in?next=${encodeURIComponent(back)}`);
    };
    if (!signedIn) return toSignIn();
    startSaving(async () => {
      const answer = await saveAlert(kind, filters).catch(() => ({ ok: false as const, reason: "failed" as const }));
      if (!answer.ok && answer.reason === "signIn") toSignIn();
      else setResult(answer);
    });
  }

  if (result?.ok) {
    return (
      <p role="status" className={`${className} rounded-2xl bg-olive/10 px-5 py-4 text-olive-deep`}>
        <b>{t("done")}</b> {t("doneBody", { email: result.email })}{" "}
        <Link href="/favorites" className="font-semibold underline">
          {t("manage")}
        </Link>
      </p>
    );
  }

  return (
    <div className={`${className} flex flex-wrap items-center gap-x-4 gap-y-2`}>
      <button
        type="button"
        onClick={handleClick}
        disabled={busy}
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-ink/40 bg-white px-5 font-semibold text-ink transition-colors hover:border-ink disabled:opacity-60"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
          <path d="M6 9a6 6 0 1 1 12 0c0 5 2 6.5 2 6.5H4S6 14 6 9ZM10 19.5a2.2 2.2 0 0 0 4 0" />
        </svg>
        {busy ? t("saving") : t("button")}
      </button>
      <span className="text-[0.95rem] text-ink-soft">{t("hint")}</span>
      {result && !result.ok && (
        <p role="alert" className="basis-full text-rust">
          {t(result.reason === "tooMany" ? "tooMany" : "failed")}{" "}
          {result.reason === "tooMany" && (
            <Link href="/favorites" className="font-semibold underline">
              {t("manage")}
            </Link>
          )}
        </p>
      )}
    </div>
  );
}
