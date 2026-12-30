// src/app/[locale]/sellers/[id]/page.tsx
// Standalone public seller profile — the same photo/bio/contact SellerCard
// shows inline on a listing, plus their full set of active listings (not
// capped at 4 like the "more from this seller" strip). Public, no sign-in
// wall, same as SellerCard — see src/components/seller-card.tsx.

import { pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { CarListingCard } from "@/components/car-listing-card";
import { ListingCard } from "@/components/listing-card";
import { ProductListingCard } from "@/components/product-listing-card";
import { ServiceListingCard } from "@/components/service-listing-card";
import { Link } from "@/i18n/navigation";
import { getSellerListings, getSellerProfile } from "@/lib/listings";

const PHOTO_GRADIENTS = [
  "linear-gradient(135deg,#D8C9A8,#A9AE83)",
  "linear-gradient(135deg,#C3B79D,#8C9873)",
  "linear-gradient(135deg,#CBBBA0,#8E7C63)",
  "linear-gradient(135deg,#D3C6A6,#9AA37E)",
  "linear-gradient(135deg,#C7B8A0,#7E8A6C)",
  "linear-gradient(135deg,#D9CBAF,#B0A184)",
];

/** Same as a business without a cover photo (businesses/[id]/page.tsx). */
const COVER_GRADIENT = "linear-gradient(135deg,#C3B79D,#8C9873)";

type Params = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const seller = await getSellerProfile(id);
  if (!seller) return { title: "Seller not found", robots: { index: false, follow: false } };

  // Bug fix: this used to noindex every seller page unconditionally,
  // found or not — only the not-found case above should. A real,
  // findable seller profile (name, bio, their active listings) is
  // exactly the kind of page that should be indexable.
  const title = seller.displayName ?? "Seller profile";
  const description = seller.bio || "See everything this seller has listed on Milhaus.";
  return pageMetadata({
    locale: await getLocale(),
    path: `/sellers/${id}`,
    title,
    description,
    images: seller.coverImageUrl ? [seller.coverImageUrl] : undefined,
    type: "profile",
  });
}


export default async function SellerProfilePage({ params }: { params: Params }) {
  const { id } = await params;
  const t = await getTranslations("SellerProfilePage");
  const [seller, listings] = await Promise.all([getSellerProfile(id), getSellerListings(id, undefined, 100)]);
  if (!seller) notFound();

  const name = seller.displayName ?? t("theSeller");
  const isDealer = seller.sellerType === "business";

  return (
    <main className="flex-1 py-14">
      <div className="mx-auto max-w-[1600px] px-8">
        {/* Cover photo + overlapping avatar, LinkedIn-style — same
            treatment as the business profile page
            (src/app/[locale]/businesses/[id]). */}
        <div className="mb-8 overflow-hidden rounded-md border border-canvas-deep bg-paper">
          {/* A dealer's banner (Admin → Dealers, 2026-12-30) keeps one
              shape at every width, so the size named there fits. Without
              one it's colored, like a business without a cover photo. */}
          <div
            className={`relative w-full ${isDealer ? "aspect-[5/2] sm:aspect-[5/1]" : "h-36 bg-canvas-deep sm:h-48"}`}
            style={isDealer && !seller.coverImageUrl ? { background: COVER_GRADIENT } : undefined}
          >
            {seller.coverImageUrl && (
              <Image src={seller.coverImageUrl} alt="" fill sizes="100vw" className="object-cover" />
            )}
          </div>
          <div className="flex flex-wrap items-start gap-5 p-6">
            <Avatar
              name={name}
              photoUrl={seller.photoUrl}
              size={isDealer ? "xl" : "lg"}
              square={isDealer}
              className="relative z-10 -mt-16 border-4 border-paper shadow-md"
            />
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-2xl font-semibold text-ink">{name}</h1>
              {seller.bio && <p className="mt-1.5 text-ink-soft">{seller.bio}</p>}
              {(seller.businessLogoUrl || seller.websiteUrl) && (
                <div className="mt-2 flex items-center gap-2">
                  {seller.businessLogoUrl && (
                    <Image
                      src={seller.businessLogoUrl}
                      alt={`${name} business logo`}
                      width={24}
                      height={24}
                      className="h-6 w-6 flex-none rounded border border-canvas-deep object-contain"
                    />
                  )}
                  {seller.websiteUrl && (
                    <a
                      href={seller.websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm font-semibold text-olive-deep hover:underline"
                    >
                      {t("visitWebsite")}
                    </a>
                  )}
                </div>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-3">
                {seller.contactEmail && (
                  <a
                    href={`mailto:${seller.contactEmail}`}
                    className="inline-block rounded-md bg-brass px-5 py-2.5 text-sm font-semibold text-paper transition-[transform,box-shadow] hover:-translate-y-px hover:bg-brass-deep"
                  >
                    {t("emailButton", { name })}
                  </a>
                )}
                {seller.contactPhone && (
                  <a
                    href={`tel:${seller.contactPhone.replace(/[^+\d]/g, "")}`}
                    className="text-sm font-semibold text-ink-soft hover:text-ink"
                  >
                    {seller.contactPhone}
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>

        <h2 className="mb-5 font-display text-xl font-semibold text-ink">
          {t("listingsHeading", { name })}
        </h2>
        {listings.length === 0 ? (
          <p className="text-ink-soft">{t("noListings")}</p>
        ) : (
          <div className="grid grid-cols-1 gap-5.5 sm:grid-cols-2 lg:grid-cols-3">
            {listings.map((listing, index) => {
              const photoGradient = PHOTO_GRADIENTS[index % PHOTO_GRADIENTS.length];
              switch (listing.type) {
                case "car":
                  return <CarListingCard key={listing.id} listing={listing} photoGradient={photoGradient} />;
                case "product":
                  return <ProductListingCard key={listing.id} listing={listing} photoGradient={photoGradient} />;
                case "service":
                  return <ServiceListingCard key={listing.id} listing={listing} photoGradient={photoGradient} />;
                default:
                  return <ListingCard key={listing.id} listing={listing} photoGradient={photoGradient} />;
              }
            })}
          </div>
        )}

        <Link href="/listings" className="mt-8 inline-block text-sm text-ink-soft hover:text-ink">
          {t("backHome")}
        </Link>
      </div>
    </main>
  );
}
