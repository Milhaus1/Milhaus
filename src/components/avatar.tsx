// src/components/avatar.tsx
// Shared "who is this" circle — a photo if they've uploaded one, initials
// otherwise. Used anywhere someone's identity needs a compact visual: the
// nav bar's own-account entry point, SellerCard, the standalone seller
// profile page, and the profile editor's own preview — one component so
// the initials logic (and its look) can't quietly drift between them, and
// so the same circle can later become the "click the poster to write to
// them" affordance wherever a listing shows who posted it.
//
// People are round, dealers square with rounded corners like the businesses
// under Services (the owner's side, 2026-12-30): pass `square` for a dealer.
// A logo is shown whole on white, never cut off.

import Image from "next/image";

const SIZES = {
  sm: { box: "h-8 w-8", text: "text-xs", px: 32 },
  md: { box: "h-16 w-16", text: "text-xl", px: 64 },
  lg: { box: "h-20 w-20", text: "text-2xl", px: 80 },
  /** As large as a business's logo on its own page. */
  xl: { box: "h-24 w-24 sm:h-28 sm:w-28", text: "text-3xl", px: 112 },
};

function getInitials(name: string): string {
  // Words that start with a letter only — "The Morgan family (demo)" is
  // "TF", not "T(".
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((word) => /^\p{L}/u.test(word));
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return (parts[0].slice(0, 1) + parts[parts.length - 1].slice(0, 1)).toUpperCase();
}

export function Avatar({
  name,
  photoUrl,
  size = "md",
  square = false,
  className = "",
}: {
  /** Whatever the caller already uses as this person's display name —
   * pass its own fallback chain in (displayName ?? email ?? "?", etc.). */
  name: string;
  photoUrl?: string | null;
  size?: keyof typeof SIZES;
  square?: boolean;
  className?: string;
}) {
  const { box, text, px } = SIZES[size];
  const corners = !square ? "rounded-full" : size === "sm" ? "rounded-lg" : "rounded-xl";

  if (photoUrl) {
    return (
      <Image
        src={photoUrl}
        alt={name}
        width={px}
        height={px}
        className={`${box} flex-none ${corners} border border-canvas-deep ${square ? "bg-white object-contain" : "object-cover"} ${className}`}
      />
    );
  }

  return (
    <div
      className={`flex ${box} flex-none items-center justify-center ${corners} border border-canvas-deep font-display font-semibold ${square ? "bg-ink text-paper" : "bg-canvas text-ink-soft"} ${text} ${className}`}
    >
      {getInitials(name)}
    </div>
  );
}
