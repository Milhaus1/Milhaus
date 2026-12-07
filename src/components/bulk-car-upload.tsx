// src/components/bulk-car-upload.tsx
// The bulk car upload on /post-car/bulk (Terry, 2026-12-07: "for anyone
// wanting to use JSON to enter mass numbers of ads … each ad is a
// separate charge"). A full page reached from a link on Post a car,
// not a pop-up — Charlie doesn't want pop-ups.
//
// 1. The dealer picks their file; it's checked right here in the browser
//    (src/lib/car-feed.ts) and shown as a list: ready, or what to fix.
// 2. They confirm they have the right to post it (same wording as the
//    single-car form) and press Post.
// 3. Each ready car is sent to the server one at a time (saveBulkCar),
//    which checks it again, saves it and copies its photos. Cars with a
//    fee go to the cart; the page ends with a link to pay there.

"use client";

import { useTranslations } from "next-intl";
import NextLink from "next/link";
import { useState } from "react";
import { saveBulkCar, type BulkCarResult } from "@/app/[locale]/post-car/bulk/actions";
import { Link } from "@/i18n/navigation";
import { checkFeedFile, type FeedFile, type FeedProblem } from "@/lib/car-feed";

const euro = new Intl.NumberFormat("en-US", { style: "currency", currency: "EUR" });

type Phase = "choose" | "saving" | "done";

export function BulkCarUpload({ priceEur }: { priceEur: number | null }) {
  const t = useTranslations("BulkCarUpload");
  const tForm = useTranslations("ListingForm");
  const [fileName, setFileName] = useState<string | null>(null);
  const [feed, setFeed] = useState<FeedFile | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [phase, setPhase] = useState<Phase>("choose");
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState<Record<number, BulkCarResult>>({});

  const problemText = (problem: FeedProblem) => t(`problems.${problem.key}`, problem.values ?? {});
  const ready = feed?.rows.filter((row) => row.car) ?? [];

  async function chooseFile(file: File | undefined) {
    setResults({});
    setPhase("choose");
    if (!file) {
      setFeed(null);
      setFileName(null);
      return;
    }
    setFileName(file.name);
    setFeed(checkFeedFile(await file.text()));
  }

  async function postAll() {
    setPhase("saving");
    for (const [index, row] of ready.entries()) {
      setProgress(index + 1);
      let result: BulkCarResult;
      try {
        // The original entry, not the checked one: the server checks it
        // itself rather than trusting the browser's version.
        result = await saveBulkCar(rawCars(feed!)[row.position - 1], confirmed);
      } catch {
        result = { outcome: "failed", reason: "saveFailed" };
      }
      setResults((previous) => ({ ...previous, [row.position]: result }));
    }
    setPhase("done");
  }

  const done = Object.values(results);
  const created = done.filter((r) => r.outcome === "created").length;
  const updated = done.filter((r) => r.outcome === "updated").length;
  const failed = done.filter((r) => r.outcome === "failed").length;
  const toPay = done.filter((r) => r.outcome !== "failed" && r.needsPayment).length;

  return (
    <div className="space-y-6">
      <div className="rounded-md border border-canvas-deep bg-paper p-5">
        <h2 className="font-display text-lg font-semibold text-ink">{t("step1Heading")}</h2>
        <p className="mt-1 text-sm text-ink-soft">{t("step1Body")}</p>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <a href="/car-feed-example.json" download className="font-semibold text-brass underline underline-offset-2">
            {t("downloadExample")}
          </a>
        </div>
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer font-semibold text-ink">{t("fieldsHeading")}</summary>
          <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-[max-content_1fr]">
            {FIELDS.map(([field, required]) => (
              <div key={field} className="contents">
                <dt className="font-mono text-[0.8rem] text-ink">
                  {field}
                  {required && <span className="text-brass"> *</span>}
                </dt>
                <dd className="mb-1 text-ink-soft sm:mb-0">{t(`fields.${field.replace(/\./g, "_")}`)}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-ink-soft">{t("requiredNote")}</p>
        </details>
      </div>

      <div className="rounded-md border border-canvas-deep bg-paper p-5">
        <h2 className="font-display text-lg font-semibold text-ink">{t("step2Heading")}</h2>
        <p className="mt-1 text-sm text-ink-soft">
          {priceEur !== null ? t("priceEach", { price: euro.format(priceEur) }) : t("priceFree")}
        </p>
        <label className="mt-4 block">
          <span className="sr-only">{t("chooseFile")}</span>
          <input
            type="file"
            accept=".json,application/json"
            disabled={phase === "saving"}
            onChange={(event) => void chooseFile(event.target.files?.[0])}
            className="block w-full text-sm text-charcoal file:mr-3 file:rounded file:border-0 file:bg-canvas-deep file:px-3 file:py-2 file:font-semibold file:text-ink"
          />
        </label>

        {feed?.fileProblem && (
          <p role="alert" className="mt-4 rounded bg-rust/10 px-3 py-2 text-sm text-rust">
            {problemText(feed.fileProblem)}
          </p>
        )}

        {feed && !feed.fileProblem && (
          <>
            <p className="mt-4 text-sm font-semibold text-ink">
              {t("summary", { file: fileName ?? "", total: feed.rows.length, ready: ready.length })}
            </p>
            <ul className="mt-3 divide-y divide-canvas-deep rounded border border-canvas-deep">
              {feed.rows.map((row) => {
                const result = results[row.position];
                return (
                  <li key={row.position} className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 px-3 py-2 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium text-ink">{row.label}</p>
                      {row.id && <p className="text-xs text-ink-soft">{t("stockNumber", { id: row.id })}</p>}
                      {row.problems.map((problem, index) => (
                        <p key={index} className="text-xs text-rust">
                          {problemText(problem)}
                        </p>
                      ))}
                      {result && result.outcome !== "failed" && result.photosCopied < result.photosGiven && (
                        <p className="text-xs text-rust">
                          {t("photosSkipped", { copied: result.photosCopied, given: result.photosGiven })}
                        </p>
                      )}
                    </div>
                    <span
                      className={`shrink-0 rounded-[3px] px-2 py-0.5 font-body text-[0.66rem] font-semibold uppercase tracking-wider ${
                        !row.car || result?.outcome === "failed"
                          ? "bg-rust/10 text-rust"
                          : result
                            ? "bg-olive text-paper"
                            : "bg-olive/15 text-olive-deep"
                      }`}
                    >
                      {!row.car
                        ? t("statusFix")
                        : result
                          ? t(`result.${result.outcome === "failed" ? result.reason : result.outcome}`)
                          : t("statusReady")}
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>

      {feed && !feed.fileProblem && ready.length > 0 && phase !== "done" && (
        <div className="rounded-md border border-canvas-deep bg-paper p-5">
          <label className="flex items-start gap-2 text-sm text-charcoal">
            <input
              type="checkbox"
              checked={confirmed}
              disabled={phase === "saving"}
              onChange={(event) => setConfirmed(event.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-canvas-deep text-olive focus:ring-olive"
            />
            <span>{tForm("rightsConfirmation")}</span>
          </label>
          <button
            type="button"
            disabled={!confirmed || phase === "saving"}
            onClick={() => void postAll()}
            className="mt-4 w-full rounded bg-brass px-4 py-2.5 text-sm font-semibold text-paper hover:bg-brass-deep disabled:opacity-50"
          >
            {phase === "saving" ? t("saving", { current: progress, total: ready.length }) : t("postButton", { count: ready.length })}
          </button>
          {phase === "saving" && <p className="mt-2 text-center text-xs text-ink-soft">{t("savingNote")}</p>}
        </div>
      )}

      {phase === "done" && (
        <div role="status" className="rounded-md border border-olive/40 bg-olive/10 p-5 text-center">
          <p className="font-semibold text-ink">{t("doneSummary", { created, updated, failed })}</p>
          {toPay > 0 ? (
            <>
              <p className="mt-1 text-sm text-ink-soft">{t("donePay", { count: toPay })}</p>
              {/* /cart is English-only and lives outside [locale]. */}
              <NextLink href="/cart" className="mt-3 inline-block rounded bg-brass px-5 py-2.5 text-sm font-semibold text-paper hover:bg-brass-deep">
                {t("goToCart")}
              </NextLink>
            </>
          ) : (
            <Link href="/my-listings" className="mt-3 inline-block rounded bg-ink px-5 py-2.5 text-sm font-semibold text-paper">
              {t("goToMyListings")}
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

/** The file's own car entries, in order — what the server re-checks. */
function rawCars(feed: FeedFile): unknown[] {
  return feed.rows.map((row) => row.raw);
}

/** The field list shown on the page: name, and whether it's required.
 * Same order as docs/car-feed.md. */
const FIELDS: [string, boolean][] = [
  ["id", true],
  ["year", true],
  ["make", true],
  ["model", true],
  ["condition", true],
  ["price", true],
  ["city", true],
  ["mileage", false],
  ["mileage_unit", false],
  ["original_price", false],
  ["out_the_door_price", false],
  ["packages", false],
  ["body_type", false],
  ["transmission", false],
  ["spec", false],
  ["title", false],
  ["description", false],
  ["photos", false],
  ["bases", false],
  ["energy", false],
];
