// src/components/business-tile.tsx
// A business on the homepage: logo, name, what it does and where (the
// 2026-12-29 new look). The full card with cover photo, text and contact
// icons (business-card.tsx) is on /services.

import Image from "next/image";
import { BUSINESS_CATEGORY_LABELS, type Business } from "@/lib/businesses";
import { Link } from "@/i18n/navigation";

export function BusinessTile({ business }: { business: Business }) {
  return (
    <Link
      href={`/businesses/${business.id}`}
      className="flex min-w-0 items-center gap-4 rounded-2xl bg-white p-4 shadow-[0_2px_12px_rgba(16,24,66,0.07)] transition-shadow hover:shadow-[0_8px_24px_rgba(16,24,66,0.14)]"
    >
      {business.logoUrl ? (
        <Image
          src={business.logoUrl}
          alt=""
          width={72}
          height={72}
          className="h-[72px] w-[72px] flex-none rounded-xl bg-white object-contain ring-1 ring-canvas-deep"
        />
      ) : (
        <span className="flex h-[72px] w-[72px] flex-none items-center justify-center rounded-xl bg-ink font-display text-2xl font-bold text-paper">
          {business.name.charAt(0).toUpperCase()}
        </span>
      )}
      <span className="min-w-0">
        <span className="line-clamp-2 font-bold leading-snug text-ink">{business.name}</span>
        <span className="mt-1 block text-sm leading-snug text-ink-soft">
          {BUSINESS_CATEGORY_LABELS[business.category]} · {business.city}
        </span>
      </span>
    </Link>
  );
}
