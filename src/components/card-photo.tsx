// src/components/card-photo.tsx
// The photo on every home, car and item card: rounded, with at most ONE
// small white label, and a slight zoom when you point at the card. Part of
// the calmer look the owner's side chose on 2026-12-29: cards used to
// carry up to six coloured badges, and the photo and price got lost among
// them. What the other badges said is now plain text under the price.

import Image from "next/image";
import { NoPhotoPlaceholder } from "@/components/no-photo-placeholder";

export function CardPhoto({
  src,
  alt,
  label,
  gradient,
  noPhotoLabel,
  aspectClassName,
  priority,
  faded = false,
}: {
  src?: string;
  alt: string;
  label?: string | null;
  gradient: string;
  noPhotoLabel: string;
  aspectClassName: string;
  /** Set on whichever card in a row is the actual LCP candidate. */
  priority?: boolean;
  /** Rented or sold. */
  faded?: boolean;
}) {
  return (
    <div className={`relative overflow-hidden rounded-2xl bg-canvas-deep ${aspectClassName}`}>
      {src ? (
        <Image
          src={src}
          alt={alt}
          fill
          sizes="(min-width: 1280px) 25vw, (min-width: 640px) 50vw, 80vw"
          className={`object-cover transition-transform duration-300 group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100 ${faded ? "opacity-60" : ""}`}
          priority={priority}
        />
      ) : (
        <NoPhotoPlaceholder gradient={gradient} label={noPhotoLabel} />
      )}
      {label && (
        <span className="absolute left-3 top-3 rounded-full bg-paper px-3 py-1 font-body text-[0.8rem] font-semibold text-ink">
          {label}
        </span>
      )}
    </div>
  );
}
