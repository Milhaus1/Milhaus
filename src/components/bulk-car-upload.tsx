// src/components/bulk-car-upload.tsx
// The bulk car upload on /post-car/bulk (Terry, 2026-12-07: "for anyone
// wanting to use JSON to enter mass numbers of ads … each ad is a
// separate charge"). A full page reached from the "Upload many cars with
// JSON" button on Post a car, not a pop-up — Charlie doesn't want pop-ups.
//
// Terry's second pass the same day ("a way to upload, copy & paste, or
// drag a file … all while allowing the images to be added"):
// 1. The cars come in four ways: choose the JSON file, drag it onto the
//    page, paste the JSON text, or paste a link to the file (added
//    2026-12-19 — Michelle sends her cars as a link; the server fetches
//    it, see fetchFeedLink). A DealerTeam stock export works as it
//    comes (2026-12-22, src/lib/dealerteam-feed.ts). It's checked right here in the browser
//    (src/lib/car-feed.ts) and listed: ready, or what to fix.
// 2. Photos from the dealer's computer, as well as links in the file:
//    drop them all at once — a file named after a car's stock number
//    ("EM-10482-1.jpg") goes to that car — or add them car by car.
// 3. They confirm they have the right to post it (same wording as the
//    single-car form) and press Post. Each ready car is sent to the
//    server one at a time (saveBulkCar), then its own photos are uploaded
//    (signed upload slots, as on the single-car form) and attached.
//    Cars with a fee go to the cart; the page ends with a link to pay.

"use client";

import { useTranslations } from "next-intl";
import NextLink from "next/link";
import { useEffect, useState } from "react";
import { SocialPhotoNote } from "@/components/social-photo-note";
import { attachBulkPhotos, fetchFeedLink, saveBulkCar, type BulkCarResult } from "@/app/[locale]/post-car/bulk/actions";
import { Link } from "@/i18n/navigation";
import { MAX_FEED_PHOTOS, checkFeedFile, type FeedFile, type FeedProblem, type FeedRow } from "@/lib/car-feed";
import type { FeedReaderOptions } from "@/lib/dealerteam-feed";
import { createListingPhotoUploads } from "@/lib/listing-edit";
import { createClient } from "@/lib/supabase/client";
// The same example the download link serves, shown on the page too.
import example from "../../public/car-feed-example.json";

const EXAMPLE_TEXT = JSON.stringify(example, null, 2);

const euro = new Intl.NumberFormat("en-US", { style: "currency", currency: "EUR" });
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

type Phase = "choose" | "saving" | "done";
type RowResult = BulkCarResult & { ownPhotosFailed?: number };

/** Does this photo's file name start with the stock number? "EM-10482-1.jpg"
 * and "em-10482 front.png" match EM-10482; "EM-104821.jpg" doesn't. */
function belongsTo(fileName: string, stockNumber: string): boolean {
  const name = fileName.toLowerCase();
  const id = stockNumber.toLowerCase();
  if (!name.startsWith(id)) return false;
  const next = name.charAt(id.length);
  return next === "" || "-_. ".includes(next);
}

/** A car's photos in file-name order, numbers counted as numbers, so
 * "BMC-1-2.jpg" comes before "BMC-1-10.jpg" and the first is the main
 * photo (Terry, 2026-12-07 — the browser's own order is alphabetical,
 * which put -10 before -2). */
const inNameOrder = (files: File[]) =>
  [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));

const isUsableImage = (file: File) => /^image\/(jpeg|png|webp)$/.test(file.type) && file.size <= MAX_PHOTO_BYTES;
const extension = (file: File) => file.name.split(".").pop()?.toLowerCase() || "jpg";

export function BulkCarUpload({
  priceEur,
  dealerId,
  feedOptions,
}: {
  priceEur: number | null;
  /** An admin uploading for this dealer (Admin → Dealers). */
  dealerId?: string;
  /** That dealer's reader settings, e.g. DealerTeam "In Recon" cars too (2026-12-30). */
  feedOptions?: FeedReaderOptions;
}) {
  const t = useTranslations("BulkCarUpload");
  const tForm = useTranslations("ListingForm");
  const [source, setSource] = useState<string | null>(null);
  const [feed, setFeed] = useState<FeedFile | null>(null);
  const [pasted, setPasted] = useState("");
  const [link, setLink] = useState("");
  const [linkState, setLinkState] = useState<"idle" | "loading" | "signedOut" | "badLink" | "notReached" | "tooBig">("idle");
  const [dragging, setDragging] = useState<"json" | "photos" | number | null>(null);
  // Photos from the computer, per car (keyed by position in the file).
  const [photos, setPhotos] = useState<Record<number, File[]>>({});
  const [photoNote, setPhotoNote] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [noSocial, setNoSocial] = useState(false);
  const [phase, setPhase] = useState<Phase>("choose");
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState<Record<number, RowResult>>({});
  const [copied, setCopied] = useState(false);

  async function copyExample() {
    try {
      await navigator.clipboard.writeText(EXAMPLE_TEXT);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  // A file dropped just outside a drop area would otherwise make the
  // browser open it and leave this page, losing the list.
  useEffect(() => {
    const stop = (event: DragEvent) => event.preventDefault();
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => {
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", stop);
    };
  }, []);

  const problemText = (problem: FeedProblem) => t(`problems.${problem.key}`, problem.values ?? {});
  const ready = feed?.rows.filter((row) => row.car) ?? [];
  const busy = phase === "saving";

  function load(text: string, label: string) {
    setResults({});
    setPhotos({});
    setPhotoNote(null);
    setPhase("choose");
    setSource(label);
    setFeed(checkFeedFile(text, feedOptions));
  }

  async function loadFile(file: File | undefined) {
    if (file) load(await file.text(), file.name);
  }

  async function loadLink() {
    const address = link.trim();
    if (!address) return;
    setLinkState("loading");
    const result = await fetchFeedLink(address, feedOptions).catch(() => ({ ok: false as const, reason: "notReached" as const }));
    if (!result.ok) {
      setLinkState(result.reason);
      return;
    }
    setLinkState("idle");
    // Shown as the source above the list: the file's name from the link.
    load(result.text, decodeURIComponent(new URL(address).pathname.split("/").pop() || address));
  }

  function addPhotos(position: number, files: File[]) {
    const usable = files.filter(isUsableImage);
    setPhotos((previous) => ({
      ...previous,
      [position]: inNameOrder([...(previous[position] ?? []), ...usable]).slice(0, MAX_FEED_PHOTOS),
    }));
    if (usable.length < files.length) setPhotoNote(t("photosRefused", { count: files.length - usable.length }));
  }

  /** Photos dropped all at once: each goes to the car whose stock number
   * its file name starts with. */
  function sortPhotos(files: File[]) {
    if (!feed) return;
    const byCar: Record<number, File[]> = {};
    let unmatched = 0;
    let refused = 0;
    for (const file of files) {
      if (!isUsableImage(file)) {
        refused++;
        continue;
      }
      // Longest stock number first, so "T-10-1.jpg" isn't given to T-1.
      const row = [...feed.rows]
        .filter((r) => r.id)
        .sort((a, b) => b.id!.length - a.id!.length)
        .find((r) => belongsTo(file.name, r.id!));
      if (row) (byCar[row.position] ??= []).push(file);
      else unmatched++;
    }
    setPhotos((previous) => {
      const next = { ...previous };
      for (const [position, list] of Object.entries(byCar)) {
        next[Number(position)] = inNameOrder([...(next[Number(position)] ?? []), ...list]).slice(0, MAX_FEED_PHOTOS);
      }
      return next;
    });
    const matched = files.length - unmatched - refused;
    setPhotoNote(
      [t("photosMatched", { count: matched }), unmatched ? t("photosUnmatched", { count: unmatched }) : null, refused ? t("photosRefused", { count: refused }) : null]
        .filter(Boolean)
        .join(" "),
    );
  }

  /** Upload one car's own photos into its folder, then attach them. A
   * failed upload still calls attach, so a free car held back for its
   * photos goes live with whatever made it. */
  async function uploadOwnPhotos(listingId: string, files: File[]): Promise<number> {
    const supabase = createClient();
    const urls: string[] = [];
    let failed = 0;
    try {
      const slots = await createListingPhotoUploads(listingId, files.map(extension));
      for (const [index, slot] of slots.entries()) {
        const { error } = await supabase.storage.from("listing-photos").uploadToSignedUrl(slot.path, slot.token, files[index]);
        if (error) failed++;
        else urls.push(slot.publicUrl);
      }
    } catch {
      failed = files.length - urls.length;
    }
    await attachBulkPhotos(listingId, urls, dealerId).catch(() => false);
    return failed;
  }

  async function postAll() {
    if (!feed) return;
    setPhase("saving");
    for (const [index, row] of ready.entries()) {
      setProgress(index + 1);
      const own = photos[row.position] ?? [];
      let result: RowResult;
      try {
        // The original entry, not the checked one: the server checks it
        // itself rather than trusting the browser's version.
        result = await saveBulkCar(row.raw, confirmed, own.length > 0, dealerId, !noSocial);
        if (result.outcome !== "failed" && own.length > 0) {
          result = { ...result, ownPhotosFailed: await uploadOwnPhotos(result.listingId, own) };
        }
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

  const dropProps = (target: "json" | "photos" | number, onFiles: (files: File[]) => void) => ({
    onDragOver: (event: React.DragEvent) => {
      if (busy) return;
      event.preventDefault();
      setDragging(target);
    },
    onDragLeave: () => setDragging(null),
    onDrop: (event: React.DragEvent) => {
      event.preventDefault();
      setDragging(null);
      if (!busy) onFiles([...event.dataTransfer.files]);
    },
  });

  return (
    <div className="space-y-6">
      {/* Step 1: the file format. */}
      <section className="rounded-md border border-canvas-deep bg-paper p-5">
        <h2 className="font-display text-lg font-semibold text-ink">{t("step1Heading")}</h2>
        <p className="mt-1 text-sm text-ink-soft">{t("step1Body")}</p>
        <a href="/car-feed-example.json" download className="mt-3 inline-block text-sm font-semibold text-brass underline underline-offset-2">
          {t("downloadExample")}
        </a>
        {/* Terry, 2026-12-07: a downloaded .json wouldn't open on his Mac
            (macOS has no app set for .json), so the example is also
            readable and copyable right here. */}
        <p className="mt-1 text-xs text-ink-soft">{t("openHelp")}</p>
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-semibold text-ink">{t("showExample")}</summary>
          <div className="relative mt-2">
            <button
              type="button"
              onClick={() => void copyExample()}
              className="absolute right-2 top-2 rounded bg-ink px-3 py-1 text-xs font-semibold text-paper"
            >
              {copied ? t("copied") : t("copyExample")}
            </button>
            <pre className="max-h-80 overflow-auto rounded-md border border-canvas-deep bg-canvas p-3 pr-20 font-mono text-[0.72rem] leading-relaxed text-charcoal">
              {EXAMPLE_TEXT}
            </pre>
          </div>
        </details>
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer font-semibold text-ink">{t("fieldsHeading")}</summary>
          <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-[max-content_1fr]">
            {FIELDS.map(([field, required]) => (
              <div key={field} className="contents">
                <dt className="font-mono text-[0.8rem] text-ink">
                  {field}
                  {required && <span className="text-brass"> *</span>}
                </dt>
                <dd className="mb-1 text-ink-soft sm:mb-0">{t(`fields.${field}`)}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-ink-soft">{t("requiredNote")}</p>
        </details>
      </section>

      {/* Step 2: the cars — choose, drag or paste. */}
      <section className="rounded-md border border-canvas-deep bg-paper p-5">
        <h2 className="font-display text-lg font-semibold text-ink">{t("step2Heading")}</h2>
        <p className="mt-1 text-sm text-ink-soft">
          {priceEur !== null ? t("priceEach", { price: euro.format(priceEur) }) : t("priceFree")}
        </p>

        <div
          {...dropProps("json", (files) => void loadFile(files[0]))}
          className={`mt-4 rounded-md border-2 border-dashed px-4 py-6 text-center transition-colors ${
            dragging === "json" ? "border-brass bg-brass/5" : "border-canvas-deep"
          }`}
        >
          <p className="text-sm font-semibold text-ink">{t("dropJson")}</p>
          <p className="my-2 text-xs text-ink-soft">{t("or")}</p>
          <label className={`inline-block cursor-pointer rounded bg-ink px-4 py-2 text-sm font-semibold text-paper ${busy ? "opacity-50" : ""}`}>
            {t("chooseFile")}
            <input
              type="file"
              accept=".json,application/json"
              disabled={busy}
              onChange={(event) => {
                void loadFile(event.target.files?.[0]);
                event.target.value = "";
              }}
              className="sr-only"
            />
          </label>
        </div>

        <details className="mt-4 text-sm">
          <summary className="cursor-pointer font-semibold text-ink">{t("pasteHeading")}</summary>
          <textarea
            value={pasted}
            onChange={(event) => setPasted(event.target.value)}
            rows={8}
            disabled={busy}
            spellCheck={false}
            placeholder={'{ "cars": [ { "id": "EM-10482", "year": 2026, … } ] }'}
            aria-label={t("pasteHeading")}
            className="mt-2 w-full rounded-md border border-canvas-deep bg-canvas px-3 py-2 font-mono text-xs text-charcoal"
          />
          <button
            type="button"
            disabled={busy || !pasted.trim()}
            onClick={() => load(pasted, t("pastedLabel"))}
            className="mt-2 rounded bg-ink px-4 py-2 text-sm font-semibold text-paper disabled:opacity-50"
          >
            {t("checkPasted")}
          </button>
        </details>

        <div className="mt-4 text-sm">
          <label htmlFor="feed-link" className="font-semibold text-ink">
            {t("linkHeading")}
          </label>
          <p className="text-xs text-ink-soft">{t("linkHint")}</p>
          <div className="mt-2 flex gap-2 max-sm:flex-col">
            <input
              id="feed-link"
              type="url"
              inputMode="url"
              value={link}
              onChange={(event) => setLink(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void loadLink();
                }
              }}
              disabled={busy || linkState === "loading"}
              placeholder="https://www.dealer.com/cars.json"
              className="min-w-0 flex-1 rounded-md border border-canvas-deep bg-canvas px-3 py-2 text-sm text-charcoal"
            />
            <button
              type="button"
              disabled={busy || linkState === "loading" || !link.trim()}
              onClick={() => void loadLink()}
              className="rounded bg-ink px-4 py-2 text-sm font-semibold text-paper disabled:opacity-50"
            >
              {linkState === "loading" ? t("linkLoading") : t("linkButton")}
            </button>
          </div>
          {linkState !== "idle" && linkState !== "loading" && (
            <p role="alert" className="mt-2 rounded bg-rust/10 px-3 py-2 text-sm text-rust">
              {t(`linkProblems.${linkState}`)}
            </p>
          )}
        </div>

        {feed?.fileProblem && (
          <p role="alert" className="mt-4 rounded bg-rust/10 px-3 py-2 text-sm text-rust">
            {problemText(feed.fileProblem)}
          </p>
        )}
      </section>

      {/* Step 3: the checked list, with each car's photos. */}
      {feed && !feed.fileProblem && (
        <section className="rounded-md border border-canvas-deep bg-paper p-5">
          <h2 className="font-display text-lg font-semibold text-ink">{t("step3Heading")}</h2>
          <p className="mt-1 text-sm font-semibold text-ink">
            {t("summary", { file: source ?? "", total: feed.rows.length, ready: ready.length })}
          </p>
          {/* A DealerTeam export (2026-12-22) holds the dealer's whole
              stock; only Retail Ready cars not on Sales Hold are read. */}
          {feed.dealerTeam && (
            <p className="mt-1 text-sm text-ink-soft">
              {t("dealerTeamNote", {
                inFile: feed.dealerTeam.inFile,
                left: feed.dealerTeam.inFile - feed.dealerTeam.forSale,
              })}
            </p>
          )}

          {ready.length > 0 && phase !== "done" && (
            <div
              {...dropProps("photos", sortPhotos)}
              className={`mt-4 rounded-md border-2 border-dashed px-4 py-5 text-center transition-colors ${
                dragging === "photos" ? "border-brass bg-brass/5" : "border-canvas-deep"
              }`}
            >
              <p className="text-sm font-semibold text-ink">{t("dropPhotos")}</p>
              <p className="mt-1 text-xs text-ink-soft">{t("dropPhotosHint")}</p>
              <label className={`mt-3 inline-block cursor-pointer rounded bg-canvas-deep px-4 py-2 text-sm font-semibold text-ink ${busy ? "opacity-50" : ""}`}>
                {t("choosePhotos")}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={busy}
                  onChange={(event) => {
                    sortPhotos([...(event.target.files ?? [])]);
                    event.target.value = "";
                  }}
                  className="sr-only"
                />
              </label>
            </div>
          )}
          {photoNote && <p className="mt-2 text-xs text-ink-soft" role="status">{photoNote}</p>}

          <ul className="mt-4 divide-y divide-canvas-deep rounded border border-canvas-deep">
            {feed.rows.map((row) => (
              <CarRow
                key={row.position}
                row={row}
                result={results[row.position]}
                own={photos[row.position] ?? []}
                canEditPhotos={!!row.car && phase === "choose"}
                dragging={dragging === row.position}
                dropProps={dropProps(row.position, (files) => addPhotos(row.position, files))}
                onAdd={(files) => addPhotos(row.position, files)}
                onClear={() => setPhotos((previous) => ({ ...previous, [row.position]: [] }))}
                problemText={problemText}
              />
            ))}
          </ul>
        </section>
      )}

      {feed && !feed.fileProblem && ready.length > 0 && phase !== "done" && (
        <section className="rounded-md border border-canvas-deep bg-paper p-5">
          {/* A dealer's own answer; for a dealer run by the admin it's
              noted in Admin → Dealers instead. */}
          {!dealerId && (
            <div className="mt-5">
              <SocialPhotoNote declined={noSocial} onChange={setNoSocial} disabled={busy} />
            </div>
          )}
          <label className="flex items-start gap-2 text-sm text-charcoal">
            <input
              type="checkbox"
              checked={confirmed}
              disabled={busy}
              onChange={(event) => setConfirmed(event.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-canvas-deep text-olive focus:ring-olive"
            />
            <span>{tForm("rightsConfirmation")}</span>
          </label>
          <button
            type="button"
            disabled={!confirmed || busy}
            onClick={() => void postAll()}
            className="mt-4 w-full rounded bg-brass px-4 py-2.5 text-sm font-semibold text-paper hover:bg-brass-deep disabled:opacity-50"
          >
            {busy ? t("saving", { current: progress, total: ready.length }) : t("postButton", { count: ready.length })}
          </button>
          {busy && <p className="mt-2 text-center text-xs text-ink-soft">{t("savingNote")}</p>}
        </section>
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
            dealerId ? (
              // Admin pages are English-only and live outside [locale].
              <NextLink href={`/admin/dealers/${dealerId}`} className="mt-3 inline-block rounded bg-ink px-5 py-2.5 text-sm font-semibold text-paper">
                Back to the dealer
              </NextLink>
            ) : (
            <Link href="/my-listings" className="mt-3 inline-block rounded bg-ink px-5 py-2.5 text-sm font-semibold text-paper">
              {t("goToMyListings")}
            </Link>
            )
          )}
        </div>
      )}
    </div>
  );
}

function CarRow({
  row,
  result,
  own,
  canEditPhotos,
  dragging,
  dropProps,
  onAdd,
  onClear,
  problemText,
}: {
  row: FeedRow;
  result: RowResult | undefined;
  own: File[];
  canEditPhotos: boolean;
  dragging: boolean;
  dropProps: React.HTMLAttributes<HTMLLIElement>;
  onAdd: (files: File[]) => void;
  onClear: () => void;
  problemText: (problem: FeedProblem) => string;
}) {
  const t = useTranslations("BulkCarUpload");
  const linkPhotos = row.car?.photos.length ?? 0;
  return (
    <li {...(canEditPhotos ? dropProps : {})} className={`px-3 py-3 text-sm ${dragging ? "bg-brass/5" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div className="min-w-0">
          <p className="font-medium text-ink">{row.label}</p>
          {row.id && <p className="text-xs text-ink-soft">{t("stockNumber", { id: row.id })}</p>}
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
          {!row.car ? t("statusFix") : result ? t(`result.${result.outcome === "failed" ? result.reason : result.outcome}`) : t("statusReady")}
        </span>
      </div>
      {row.problems.map((problem, index) => (
        <p key={index} className="text-xs text-rust">
          {problemText(problem)}
        </p>
      ))}
      {row.car && (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-soft">
          <span>{t("photoCount", { links: linkPhotos, own: own.length })}</span>
          {canEditPhotos && (
            <>
              <label className="cursor-pointer font-semibold text-brass underline underline-offset-2">
                {t("addPhotos")}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={(event) => {
                    onAdd([...(event.target.files ?? [])]);
                    event.target.value = "";
                  }}
                  className="sr-only"
                />
              </label>
              {own.length > 0 && (
                <button type="button" onClick={onClear} className="text-ink-soft underline underline-offset-2">
                  {t("clearPhotos")}
                </button>
              )}
            </>
          )}
        </div>
      )}
      {result && result.outcome !== "failed" && result.photosCopied < result.photosGiven && (
        <p className="text-xs text-rust">{t("photosSkipped", { copied: result.photosCopied, given: result.photosGiven })}</p>
      )}
      {result && result.outcome !== "failed" && (result.ownPhotosFailed ?? 0) > 0 && (
        <p className="text-xs text-rust">{t("ownPhotosFailed", { count: result.ownPhotosFailed ?? 0 })}</p>
      )}
    </li>
  );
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
  ["mileage", true],
  ["mileage_unit", true],
  ["original_price", false],
  ["out_the_door_price", false],
  ["packages", false],
  ["body_type", false],
  ["transmission", false],
  ["spec", false],
  ["title", false],
  ["description", false],
  ["features", false],
  ["good_to_know", false],
  ["photos", false],
  ["bases", false],
  ["energy", false],
];
