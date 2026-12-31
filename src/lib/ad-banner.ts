// src/lib/ad-banner.ts
// A Special Offers banner (the owner's side, 2026-12-31): what it's made of
// and how the form is read. Before, advertisers sent tall posters, which
// didn't fit the 5:6 cards and got a beige background to fill them up; next
// to each other they were also far too loud. Now every ad is a wide 2:1
// banner in the company's own look: one picture, one sentence, one button.
//
// No database imports: the form's live preview (a browser component) uses it.

import { webAddress } from "@/lib/event-input";

export const AD_INDUSTRIES = ["cars", "insurance", "homes", "services", "food", "shops"] as const;
export type AdIndustry = (typeof AD_INDUSTRIES)[number];

export const isAdIndustry = (value: unknown): value is AdIndustry => (AD_INDUSTRIES as readonly unknown[]).includes(value);

/** As long as fits the banner on a phone. */
export const BANNER_LIMITS = { name: 40, headline: 48, line: 40, button: 22 } as const;

export const DEFAULT_BACKGROUND = "#101842";
export const DEFAULT_ACCENT = "#7B101A";

export interface AdBanner {
  /** Shown when there's no logo, and read out by screen readers. */
  name: string;
  headline: string;
  line: string | null;
  button: string;
  background: string;
  /** The button's color. */
  accent: string;
  logo: string | null;
  /** A white box behind the logo, for dark logos on a dark background. */
  logoBox: boolean;
  photo: string | null;
  /** cover: fills the right half. contain: all of it on white (a logo). */
  fit: "cover" | "contain";
  /** 0 to 100: which part of a photo shows when it's wider or taller. */
  focus: number;
}

const COLOR = /^#[0-9a-f]{6}$/i;
const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : "");
const color = (value: unknown, fallback: string) => (typeof value === "string" && COLOR.test(value) ? value : fallback);

/** White or navy, whichever can be read on that color. */
export function textOn(background: string): string {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const part = parseInt(background.slice(at, at + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Navy itself has a luminance of about 0.012.
  return 1.05 / (light + 0.05) >= (light + 0.05) / 0.062 ? "#FFFFFF" : "#101842";
}

/** From the database column; null if it isn't a banner. */
export function toBanner(value: unknown): AdBanner | null {
  if (typeof value !== "object" || value === null) return null;
  const given = value as Record<string, unknown>;
  const headline = text(given.headline, BANNER_LIMITS.headline);
  if (!headline) return null;
  const focus = Number(given.focus ?? 50);
  return {
    name: text(given.name, BANNER_LIMITS.name),
    headline,
    line: text(given.line, BANNER_LIMITS.line) || null,
    button: text(given.button, BANNER_LIMITS.button),
    background: color(given.background, DEFAULT_BACKGROUND),
    accent: color(given.accent, DEFAULT_ACCENT),
    logo: typeof given.logo === "string" ? given.logo : null,
    logoBox: given.logoBox === true,
    photo: typeof given.photo === "string" ? given.photo : null,
    fit: given.fit === "contain" ? "contain" : "cover",
    focus: Number.isFinite(focus) ? Math.min(100, Math.max(0, focus)) : 50,
  };
}

export type BannerProblem = "name" | "headline" | "button" | "link" | "industry" | "picture" | "pictureFile" | "pictureSize" | "upload" | "save";

/** The form's texts and choices; pictures are handled where they're saved. */
export function readBannerForm(formData: FormData):
  | { ok: false; problem: BannerProblem }
  | { ok: true; finished: boolean; link: string; industry: AdIndustry; name: string; banner: AdBanner | null } {
  const finished = formData.get("mode") === "finished";
  const name = text(formData.get("name"), BANNER_LIMITS.name);
  if (!name) return { ok: false, problem: "name" };
  const link = webAddress(text(formData.get("linkUrl"), 500));
  if (!link) return { ok: false, problem: "link" };
  const industry = formData.get("industry");
  if (!isAdIndustry(industry)) return { ok: false, problem: "industry" };
  if (finished) return { ok: true, finished, link, industry, name, banner: null };
  const banner = toBanner({
    ...Object.fromEntries(["name", "headline", "line", "button", "background", "accent", "fit", "focus"].map((key) => [key, formData.get(key)])),
    logoBox: formData.get("logoBox") === "on",
  });
  if (!banner) return { ok: false, problem: "headline" };
  if (!banner.button) return { ok: false, problem: "button" };
  return { ok: true, finished, link, industry, name, banner };
}
