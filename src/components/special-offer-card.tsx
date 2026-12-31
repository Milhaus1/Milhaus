// src/components/special-offer-card.tsx
// One ad on /offers and in the homepage's Special Offers row: the banner
// (ad-banner.tsx) as a link to the company. Until 2026-12-31 these were
// tall 5:6 posters, 600px high; see src/lib/ad-banner.ts for why not.

import { AdBanner } from "@/components/ad-banner";
import { DEFAULT_ACCENT, DEFAULT_BACKGROUND, toBanner } from "@/lib/ad-banner";
import type { AdSlot } from "@/lib/ad-slots";

export function SpecialOfferCard({ offer, priority, compact, className = "" }: { offer: AdSlot; priority?: boolean; compact?: boolean; className?: string }) {
  const external = offer.linkUrl.startsWith("http");
  // An older text ad has only a heading and a line under it.
  const banner =
    offer.banner ??
    (offer.imageUrl ? null : toBanner({ name: offer.advertiserName, headline: offer.heading ?? offer.advertiserName, line: offer.bodyText, button: "→", background: DEFAULT_BACKGROUND, accent: DEFAULT_ACCENT }));
  return (
    <a
      href={offer.linkUrl}
      target={external ? "_blank" : undefined}
      // "sponsored" is what search engines ask for on paid links.
      rel={external ? "sponsored noopener noreferrer" : undefined}
      className={`block self-start rounded-[20px] shadow-[0_4px_18px_rgba(16,24,66,0.12)] transition-[box-shadow,transform] hover:-translate-y-0.5 hover:shadow-[0_12px_30px_rgba(16,24,66,0.2)] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-ink ${className}`}
    >
      <AdBanner banner={banner} imageUrl={offer.imageUrl} alt={offer.advertiserName} priority={priority} compact={compact} />
    </a>
  );
}
