// src/app/[locale]/products/[id]/page.tsx
// Product listing detail page — mirrors the car detail page structure
// (src/components/detail-page.tsx), swapped to product
// fields (category + condition instead of make/model/year/mileage).
//
// Hidden from search engines while Buy & Sell was retired (2026-10-26 to
// 2026-12-12). Now that /products browses items again, a live item is
// indexed and in the sitemap, the same as a car (/cars/[id]).

import { jsonLdHtml, pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { DetailPage, DetailSection } from "@/components/detail-page";
import { LongCheckList, RichText, textItems } from "@/components/rich-text";
import { TrafficTracker } from "@/components/traffic-tracker";
import { getFavoriteListingIds } from "@/lib/favorites-queries";
import { recordListingView } from "@/lib/listing-views";
import { getActiveListings, getListingById, getSellerListings, getSellerProfile } from "@/lib/listings";
import { CONDITION_LABELS, PRODUCT_CATEGORY_LABELS, type ConditionKey, type ProductCategoryKey } from "@/lib/product-categories";
import { isAdminRole } from "@/lib/roles";
import { similarItems } from "@/lib/similar-listings";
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
  const tPage = await getTranslations("DetailPage");
  const tSeller = await getTranslations("SellerCard");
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

  const [seller, otherListings, allItems, favoriteIds] = await Promise.all([
    getSellerProfile(listing.ownerId),
    getSellerListings(listing.ownerId, listing.id),
    getActiveListings("product"),
    getFavoriteListingIds(user?.id),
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

  const price = currencyFormatter.format(listing.priceEurMonth);
  const details = textItems(listing.featuresText);
  const similar = similarItems(listing, allItems.filter((item) => !otherListings.some((other) => other.id === item.id)));

  return (
    <main className="flex-1 pb-28 pt-4 sm:pt-6 lg:pb-14">
      <TrafficTracker kind="listing" id={listing.id} />
      {/* Static JSON we built above, not user input. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdHtml(jsonLd)} />
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdHtml(breadcrumbJsonLd)} />
      {/* The look (2026-12-30) is in src/components/detail-page.tsx. */}
      <DetailPage
        listing={listing}
        name={listing.title}
        url={`${SITE_URL}/products/${listing.id}`}
        path={`/products/${listing.id}`}
        back={{ href: "/products", label: t("backToProducts") }}
        labels={isSold ? [t("sold")] : []}
        place={[listing.city, listing.distanceToBase].filter(Boolean).join(" · ")}
        price={price}
        shortPrice={price}
        isGone={isSold}
        facts={[
          ...(listing.productCategory
            ? [{ icon: "box" as const, value: PRODUCT_CATEGORY_LABELS[listing.productCategory as ProductCategoryKey] ?? listing.productCategory, label: t("factCategory") }]
            : []),
          ...(listing.condition
            ? [{ icon: "tag" as const, value: CONDITION_LABELS[listing.condition as ConditionKey] ?? listing.condition, label: t("factCondition") }]
            : []),
          { icon: "pin" as const, value: listing.city, label: t("factPickup") },
        ]}
        seller={seller}
        viewCount={canSeeViewCount ? t("viewCount", { count: listing.viewCount }) : null}
        favoriteIds={favoriteIds}
        rows={[
          { heading: t("similarItems"), listings: similar, link: { href: "/products", label: t("allItems") } },
          {
            heading: seller?.displayName ? tSeller("moreFromSeller", { name: seller.displayName }) : tPage("moreFromThisSeller"),
            listings: otherListings,
            link: { href: `/sellers/${listing.ownerId}`, label: tPage("viewAll") },
          },
        ]}
        sections={
          <>
            {listing.description.trim() && (
              <DetailSection heading={t("sectionAbout")}>
                <RichText text={listing.description} moreLabel={tPage("readMore")} />
              </DetailSection>
            )}
            {details.length > 0 && (
              <DetailSection heading={t("sectionDetails")}>
                <LongCheckList items={details} label={t("showAll")} />
              </DetailSection>
            )}
            {listing.goodToKnow?.trim() && (
              <DetailSection heading={t("sectionGoodToKnow")}>
                <RichText text={listing.goodToKnow} moreLabel={tPage("readMore")} />
              </DetailSection>
            )}
          </>
        }
      />
    </main>
  );
}
