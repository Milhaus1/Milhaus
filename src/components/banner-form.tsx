// src/components/banner-form.tsx
// The kit for a Special Offers banner (the owner's side, 2026-12-31): logo,
// photo, colors, one sentence and a button, with the banner itself on top
// changing while you type. For Admin → Ads and an advertiser's My ads. Who
// already has a finished banner uploads that instead.
//
// Pictures are made smaller in the browser: the whole form may be 4 MB
// (next.config.ts), and phone photos are often larger than that.

"use client";

import { useTranslations } from "next-intl";
import { useId, useState, type ReactNode } from "react";
import { AdBanner } from "@/components/ad-banner";
import { KeepForm, type FormResult } from "@/components/keep-form";
import { AD_INDUSTRIES, BANNER_LIMITS, DEFAULT_ACCENT, DEFAULT_BACKGROUND, type AdBanner as Banner } from "@/lib/ad-banner";

const label = "mb-1.5 block font-semibold text-ink";
const field =
  "h-12 w-full rounded-md border border-ink-soft/30 bg-white px-3.5 text-base text-ink placeholder:text-ink-soft/60 focus:border-ink focus:outline-2 focus:outline-ink";
const SIZES = {
  // PNG keeps a logo's see-through background.
  logo: { width: 600, height: 300, type: "image/png", ext: "png" },
  photo: { width: 1400, height: 1400, type: "image/jpeg", ext: "jpg" },
  finished: { width: 1800, height: 1800, type: "image/jpeg", ext: "jpg" },
} as const;
type Kind = keyof typeof SIZES;

async function shrink(file: File, kind: Kind): Promise<{ file: File; shape: number }> {
  const { width, height, type, ext } = SIZES[kind];
  const image = await createImageBitmap(file);
  const shape = image.width / image.height;
  const scale = Math.min(1, width / image.width, height / image.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  if (type === "image/jpeg") {
    // JPEG has no see-through parts; without this they'd turn black.
    context.fillStyle = "#FFFFFF";
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.9));
  if (!blob) throw new Error("not converted");
  return { file: new File([blob], `${kind}.${ext}`, { type }), shape };
}

export function BannerForm({
  action,
  id,
  current,
  imageUrl,
  linkUrl,
  industry,
  name,
  submitLabel,
  children,
}: {
  action: (previous: FormResult, formData: FormData) => Promise<FormResult>;
  /** The ad's id; none for a new one. */
  id?: string;
  current?: Banner | null;
  /** A finished banner (or an old poster) that's there now. */
  imageUrl?: string | null;
  linkUrl?: string;
  industry?: string | null;
  name?: string;
  submitLabel: string;
  /** Extra fields, for admins. */
  children?: ReactNode;
}) {
  const t = useTranslations("BannerForm");
  const tIndustry = useTranslations("AdIndustries");
  const uid = useId();
  const [finished, setFinished] = useState(!current && Boolean(imageUrl));
  const [pictures, setPictures] = useState<Record<Kind, string | null>>({ logo: current?.logo ?? null, photo: current?.photo ?? null, finished: imageUrl ?? null });
  const [removed, setRemoved] = useState<Partial<Record<Kind, boolean>>>({});
  const [badFile, setBadFile] = useState<Kind | null>(null);
  const [wrongShape, setWrongShape] = useState(false);
  const [parts, setParts] = useState({
    name: current?.name ?? name ?? "",
    headline: current?.headline ?? "",
    line: current?.line ?? "",
    button: current?.button ?? "",
    background: current?.background ?? DEFAULT_BACKGROUND,
    accent: current?.accent ?? DEFAULT_ACCENT,
    logoBox: current?.logoBox ?? true,
    fit: current?.fit ?? ("cover" as Banner["fit"]),
    focus: current?.focus ?? 50,
  });
  const set = (change: Partial<typeof parts>) => setParts((before) => ({ ...before, ...change }));

  async function choose(kind: Kind, input: HTMLInputElement) {
    const file = input.files?.[0];
    setBadFile(null);
    if (!file) return;
    try {
      const { file: small, shape } = await shrink(file, kind);
      // Something else was picked while this one was being made smaller.
      if (input.files?.[0] !== file) return;
      const files = new DataTransfer();
      files.items.add(small);
      input.files = files.files;
      setPictures((before) => ({ ...before, [kind]: URL.createObjectURL(small) }));
      setRemoved((before) => ({ ...before, [kind]: false }));
      if (kind === "finished") setWrongShape(Math.abs(shape - 2) > 0.1);
    } catch {
      input.value = "";
      setBadFile(kind);
    }
  }

  const words = (key: "headline" | "line" | "button", required = false) => (
    <div>
      <label htmlFor={`${uid}-${key}`} className={label}>
        {t(key)}
        {!required && <span className="font-normal text-ink-soft"> {t("optional")}</span>}
      </label>
      <input
        id={`${uid}-${key}`}
        name={key}
        required={required}
        maxLength={BANNER_LIMITS[key]}
        value={parts[key]}
        onChange={(event) => set({ [key]: event.target.value })}
        placeholder={t(`${key}Example`)}
        className={field}
      />
      <p className="mt-1 text-sm text-ink-soft">{t("lettersLeft", { count: BANNER_LIMITS[key] - parts[key].length })}</p>
    </div>
  );

  const picker = (kind: Kind, hint: string) => (
    <div>
      <label htmlFor={`${uid}-${kind}`} className={label}>
        {t(kind)}
      </label>
      <input
        id={`${uid}-${kind}`}
        name={kind}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(event) => choose(kind, event.currentTarget)}
        className="w-full text-ink-soft file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-full file:border-0 file:bg-ink file:px-5 file:font-semibold file:text-white"
      />
      <p className="mt-1 text-sm text-ink-soft">{hint}</p>
      {badFile === kind && (
        <p role="alert" className="mt-1 font-semibold text-rust">
          {t("problem_pictureFile")}
        </p>
      )}
      {kind !== "finished" && pictures[kind] && (
        <label className="mt-2 flex min-h-11 items-center gap-2.5 text-ink">
          <input
            type="checkbox"
            name={`remove-${kind}`}
            checked={removed[kind] ?? false}
            onChange={(event) => {
              setRemoved((before) => ({ ...before, [kind]: event.target.checked }));
              if (event.target.checked) (document.getElementById(`${uid}-${kind}`) as HTMLInputElement).value = "";
            }}
            className="h-5 w-5 accent-ink"
          />
          {t("without", { what: t(kind) })}
        </label>
      )}
    </div>
  );

  const shown = (kind: Kind) => (removed[kind] ? null : pictures[kind]);
  return (
    <div>
      <div className="sticky top-[60px] z-20 -mx-2 mb-6 rounded-2xl bg-canvas px-2 py-3">
        <p className="mb-2 font-semibold text-ink">{t("preview")}</p>
        <div className="max-w-[560px]">
          <AdBanner
            preview
            alt=""
            imageUrl={shown("finished")}
            banner={
              finished
                ? null
                : {
                    ...parts,
                    name: parts.name || t("name"),
                    headline: parts.headline || t("headlineExample"),
                    line: parts.line || null,
                    button: parts.button || t("buttonExample"),
                    logo: shown("logo"),
                    photo: shown("photo"),
                  }
            }
          />
        </div>
      </div>

      <KeepForm action={action} submitLabel={submitLabel} busyLabel={t("saving")} success={<p className="rounded-md bg-olive/10 px-4 py-3 font-semibold text-olive-deep">{t("saved")}</p>}>
        {id && <input type="hidden" name="id" value={id} />}
        <fieldset className="flex flex-col gap-1">
          <legend className="sr-only">{t("howLegend")}</legend>
          {([false, true] as const).map((value) => (
            <label key={String(value)} className="flex min-h-11 items-center gap-3 text-ink">
              <input type="radio" name="mode" value={value ? "finished" : "kit"} checked={finished === value} onChange={() => setFinished(value)} className="h-5 w-5 accent-ink" />
              {t(value ? "modeFinished" : "modeKit")}
            </label>
          ))}
        </fieldset>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor={`${uid}-name`} className={label}>{t("name")}</label>
            <input id={`${uid}-name`} name="name" required maxLength={BANNER_LIMITS.name} value={parts.name} onChange={(event) => set({ name: event.target.value })} className={field} />
          </div>
          <div>
            <label htmlFor={`${uid}-industry`} className={label}>{t("industry")}</label>
            <select id={`${uid}-industry`} name="industry" required defaultValue={industry ?? ""} className={field}>
              <option value="" disabled>{t("choose")}</option>
              {AD_INDUSTRIES.map((key) => (
                <option key={key} value={key}>{tIndustry(key)}</option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label htmlFor={`${uid}-link`} className={label}>{t("link")}</label>
          {/* Not type="url": that refuses "www.example.de" without https://. */}
          <input id={`${uid}-link`} name="linkUrl" inputMode="url" autoCapitalize="none" required maxLength={500} placeholder="www.example.de" defaultValue={linkUrl ?? ""} className={field} />
        </div>

        {finished ? (
          <div>
            {picker("finished", t("finishedHint"))}
            {wrongShape && <p className="mt-2 font-semibold text-rust">{t("wrongShape")}</p>}
          </div>
        ) : (
          <>
            {words("headline", true)}
            <div className="grid gap-5 sm:grid-cols-2">
              {words("line")}
              {words("button", true)}
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                {picker("logo", t("logoHint"))}
                {shown("logo") && (
                  <label className="flex min-h-11 items-center gap-2.5 text-ink">
                    <input type="checkbox" name="logoBox" checked={parts.logoBox} onChange={(event) => set({ logoBox: event.target.checked })} className="h-5 w-5 accent-ink" />
                    {t("logoBox")}
                  </label>
                )}
              </div>
              <div>
                {picker("photo", t("photoHint"))}
                {shown("photo") && (
                  <>
                    <label className="flex min-h-11 items-center gap-2.5 text-ink">
                      <input type="checkbox" name="fit" value="contain" checked={parts.fit === "contain"} onChange={(event) => set({ fit: event.target.checked ? "contain" : "cover" })} className="h-5 w-5 accent-ink" />
                      {t("wholePhoto")}
                    </label>
                    {parts.fit === "cover" && (
                      <label className="mt-1 block text-ink">
                        {t("movePhoto")}
                        <input type="range" name="focus" min={0} max={100} value={parts.focus} onChange={(event) => set({ focus: Number(event.target.value) })} className="mt-1 h-8 w-full accent-ink" />
                      </label>
                    )}
                  </>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-x-8 gap-y-3">
              {(["background", "accent"] as const).map((key) => (
                <label key={key} className="flex min-h-11 items-center gap-3 font-semibold text-ink">
                  <input type="color" name={key} value={parts[key]} onChange={(event) => set({ [key]: event.target.value })} className="h-11 w-14 cursor-pointer rounded-md border border-ink-soft/30 bg-white p-1" />
                  {t(key)}
                </label>
              ))}
            </div>
          </>
        )}
        {children}
      </KeepForm>
    </div>
  );
}
