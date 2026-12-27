// src/app/[locale]/products/[id]/page.tsx
// Product listing detail page — mirrors the car detail page structure
// (same photo gallery, same public SellerCard), swapped to product
// fields (category + condition instead of make/model/year/mileage).
//
// Hidden from search engines while Buy & Sell was retired (2026-10-26 to
// 2026-12-12). Now that /products browses items again, a live item is
// indexed and in the sitemap, the same as a car (/cars/[id]).

import { pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { DetailColumns, DetailIconSvg, FactGrid, SidebarBox, SidebarRows } from "@/components/detail-layout";
import { ListingContact } from "@/components/listing-contact";
import { ListingPhotoGallery } from "@/components/listing-photo-gallery";
import { PostSections } from "@/components/post-sections";
import { ReportListingButton } from "@/components/report-listing-button";
import { SellerCard } from "@/components/seller-card";
import { TrafficTracker } from "@/components/traffic-tracker";
import { Link } from "@/i18n/navigation";
import { recordListingView } from "@/lib/listing-views";
import { getListingById, getSellerListings, getSellerProfile } from "@/lib/listings";
import { CONDITION_LABELS, PRODUCT_CATEGORY_LABELS, type ConditionKey, type ProductCategoryKey } from "@/lib/product-categories";
import { isAdminRole } from "@/lib/roles";
import { SITE_URL } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

type Params = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const listing = await getListingById(id);
  if (!listing || listing.type !== "product") {
    return { title: "Listing not found", robots: { index: false, follow: false } };
  }

  const title = `${listing.title} · ${currencyFormatter.format(listing.priceEurMonth)}`;
  return {
    ...pageMetadata({
      locale: await getLocale(),
      path: `/products/${listing.id}`,
      title,
      description: listing.description || listing.title,
      images: listing.photos.slice(0, 1),
    }),
    robots: listing.status === "active" ? { index: true, follow: true } : { index: false, follow: false },
  };
}


export default async function ProductDetailPage({ params }: { params: Params }) {
  const { id } = await params;
  const listing = await getListingById(id);
  if (!listing || listing.type !== "product") notFound();

  const t = await getTranslations("ProductDetail");
  const isSold = listing.status === "rented";

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const isOwner = user?.id === listing.ownerId;
  // Charlie's own account is "owner" role (admin-equivalent, see
  // src/lib/roles.ts), not the lister on any real listing — he can't
  // see the view count at all without this, since isOwner alone would
  // never be true for him on someone else's listing.
  let isAdminViewer = false;
  if (user && !isOwner) {
    const { data: viewerProfile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
    isAdminViewer = isAdminRole(viewerProfile?.role);
  }
  const canSeeViewCount = isOwner || isAdminViewer;
  await recordListingView(listing.id, user?.id ?? null, listing.ownerId);

  const [seller, otherListings] = await Promise.all([
    getSellerProfile(listing.ownerId),
    getSellerListings(listing.ownerId, listing.id),
  ]);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: listing.title,
    description: listing.description || undefined,
    url: `${SITE_URL}/products/${listing.id}`,
    image: listing.photos.length > 0 ? listing.photos : undefined,
    itemCondition: listing.condition ? `https://schema.org/${listing.condition === "new" ? "NewCondition" : "UsedCondition"}` : undefined,
    offers: {
      "@type": "Offer",
      price: listing.priceEurMonth,
      priceCurrency: "USD",
      availability: isSold ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
    },
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Milhaus", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Buy & Sell", item: `${SITE_URL}/products` },
      { "@type": "ListItem", position: 3, name: listing.title, item: `${SITE_URL}/products/${listing.id}` },
    ],
  };

  return (
    <main className="flex-1 py-10">
      <TrafficTracker kind="listing" id={listing.id} />
      {/* Static JSON we built above, not user input. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
      {/* Same layout as homes and cars (Charlie's mockups, 2026-12-14):
          title and boxed facts left, contact box right, then About this
          item | Details | Good to know. */}
      <div className="mx-auto max-w-[1120px] px-8">
        <Link href="/products" className="mb-6 inline-block text-sm text-ink-soft hover:text-ink">
          {t("backToProducts")}
        </Link>

        <ListingPhotoGallery photos={listing.photos} alt={listing.title} />

        <DetailColumns
          header={
            <div>
              <h1 className="font-body text-3xl font-semibold text-ink">{listing.title}</h1>
              <p className="mt-1 flex items-center gap-1.5 text-ink-soft">
                <DetailIconSvg icon="pin" className="h-4 w-4" />
                {listing.city}
                {listing.distanceToBase ? ` · ${listing.distanceToBase}` : ""}
              </p>
            </div>
          }
          sidebar={
            <SidebarBox>
              <div className="flex items-start justify-between gap-3">
                <div className="font-body text-3xl font-semibold text-ink">{currencyFormatter.format(listing.priceEurMonth)}</div>
                <span
                  className={`mt-1.5 inline-block rounded-[3px] px-2 py-0.5 font-body text-[0.7rem] font-semibold uppercase tracking-wider ${
                    isSold ? "bg-rust/10 text-rust line-through" : "bg-olive/15 text-olive-deep"
                  }`}
                >
                  {isSold ? t("sold") : t("availableStatus")}
                </span>
              </div>
              <SidebarRows
                rows={[
                  [t("factCondition"), listing.condition ? (CONDITION_LABELS[listing.condition as ConditionKey] ?? listing.condition) : null],
                  [t("factLocation"), listing.city],
                ]}
              />
              <ListingContact seller={seller} listingUrl={`${SITE_URL}/products/${listing.id}`} listingTitle={listing.title} />
              {canSeeViewCount && (
                <p className="mt-3 text-center font-body text-xs text-ink-soft">{t("viewCount", { count: listing.viewCount })}</p>
              )}
            </SidebarBox>
          }
        >
          <FactGrid
            facts={[
              ...(listing.productCategory
                ? [{ icon: "box" as const, value: PRODUCT_CATEGORY_LABELS[listing.productCategory as ProductCategoryKey] ?? listing.productCategory, label: t("factCategory") }]
                : []),
              ...(listing.condition
                ? [{ icon: "tag" as const, value: CONDITION_LABELS[listing.condition as ConditionKey] ?? listing.condition, label: t("factCondition") }]
                : []),
              { icon: "pin" as const, value: listing.city, label: t("factPickup") },
            ]}
          />

          <PostSections
            showAllLabel={t("showAll")}
            sections={[
              { icon: "box", heading: t("sectionAbout"), text: listing.description },
              { icon: "list", heading: t("sectionDetails"), text: listing.featuresText, asList: true },
              { icon: "info", heading: t("sectionGoodToKnow"), text: listing.goodToKnow },
            ]}
          />

          {seller && (
            <SellerCard
              seller={seller}
              ownerId={listing.ownerId}
              listingTitle={listing.title}
              listingUrl={`${SITE_URL}/products/${listing.id}`}
              otherListings={otherListings}
            />
          )}

          <ReportListingButton listingId={listing.id} returnPath={`/products/${listing.id}`} />
        </DetailColumns>
      </div>
    </main>
  );
}
