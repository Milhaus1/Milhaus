// src/app/cart/actions.ts
// Server actions for the cart — checking out pays for every item in one
// Stripe transaction rather than one per listing (it replaced an
// earlier single-item checkout route, since removed). Every item in the cart is already a saved
// `draft` listing or business, owned by the signed-in caller (ListingForm
// and the business-posting form both insert into cart_items right after
// saving their draft), or an active/expired listing being renewed for
// another 30 days from My Listings, or an ad order from /advertise —
// this just prices and pays for all of them at once, then publishes
// every one (an ad order becomes its hidden ad spots, see
// src/lib/ad-orders.ts). Listings go straight to active —
// Charlie's call (2026-10-15): with volume potentially in the hundreds a
// day, payment itself is the gate now, not his manual review; he
// monitors the live site and takes down anything that's cheating instead
// (see src/lib/listing-publish.ts for the matching free-listing path).
// Businesses still can't skip consent, though — see tryActivateBusiness
// in src/lib/businesses-queries.ts for why that one has to stay.
//
// Stripe only, not Stripe + PayPal: Stripe Checkout can itself offer
// cards, Apple Pay, Google Pay, and PayPal as payment methods (toggle in
// the Stripe Dashboard under Settings > Payment methods — no code change
// needed here), so a separate PayPal SDK integration was redundant.
// Receipts work the same way — Stripe's own "send a receipt" setting
// (Settings > Emails > Successful payments) emails the buyer after
// settlement, so there's no custom invoice-email system here either.

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getStripe } from "@/lib/stripe";
import { SITE_URL } from "@/lib/site-url";
import { tryActivateBusiness } from "@/lib/businesses-queries";
import { extendExpiry } from "@/lib/listing-expiry";
import { fulfillAdOrder } from "@/lib/ad-orders";
import { getAdOrderNames } from "@/lib/ad-orders-queries";
import { sendOrderConfirmation } from "@/lib/order-confirmation-email";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

async function getCart(userId: string) {
  const supabase = await createClient();
  const { data: items, error } = await supabase.from("cart_items").select("*").eq("user_id", userId);
  if (error) throw new Error(error.message);
  if (!items || items.length === 0) throw new Error("Your cart is empty.");

  const listingIds = items.filter((i) => i.listing_id).map((i) => i.listing_id as string);
  const businessIds = items.filter((i) => i.business_id).map((i) => i.business_id as string);
  const adOrderIds = items.filter((i) => i.ad_order_id).map((i) => i.ad_order_id as string);

  const [{ data: listings }, { data: businesses }, adOrderNames] = await Promise.all([
    listingIds.length > 0
      ? supabase.from("listings").select("id, title").in("id", listingIds)
      : Promise.resolve({ data: [] as { id: string; title: string }[] }),
    businessIds.length > 0
      ? supabase.from("businesses").select("id, name").in("id", businessIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    getAdOrderNames(adOrderIds),
  ]);

  return items.map((item) => ({
    ...item,
    name: item.listing_id
      ? (listings?.find((l) => l.id === item.listing_id)?.title ?? "Listing fee")
      : item.business_id
        ? (businesses?.find((b) => b.id === item.business_id)?.name ?? "Business listing fee")
        : (adOrderNames.get(item.ad_order_id as string) ?? "Advertising"),
  }));
}

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("You need to be signed in.");
  return user;
}

export async function removeFromCart(formData: FormData) {
  const cartItemId = formData.get("cartItemId") as string;
  const user = await requireUser();

  const supabase = await createClient();
  const { data: item } = await supabase
    .from("cart_items")
    .select("listing_id, business_id, ad_order_id")
    .eq("id", cartItemId)
    .eq("user_id", user.id)
    .single();
  if (!item) return;

  // An unpaid ad order only ever exists for its cart line; deleting it
  // takes the cart line with it (on delete cascade). Service-role since
  // buyers can only read ad_orders, guarded to this buyer's unpaid one.
  if (item.ad_order_id) {
    await createAdminClient()
      .from("ad_orders")
      .delete()
      .eq("id", item.ad_order_id)
      .eq("user_id", user.id)
      .eq("status", "cart");
  }

  // An abandoned draft has no other path to ever going live — clean it
  // up along with the cart entry rather than leaving an orphaned row.
  if (item.listing_id) await supabase.from("listings").delete().eq("id", item.listing_id).eq("status", "draft");
  if (item.business_id) await supabase.from("businesses").delete().eq("id", item.business_id).eq("status", "draft");

  await supabase.from("cart_items").delete().eq("id", cartItemId).eq("user_id", user.id);
  revalidatePath("/cart");
}

/** Stripe Checkout takes at most 100 lines. A normal cart has one line
 * per item, so the buyer's receipt names every ad. A bigger cart (a
 * dealer's bulk car upload — the limit there went from 100 to 500 cars
 * on 2026-12-19) is grouped instead: one line per price, e.g. "Car ad ×
 * 140". The total is the same either way, and each ad's own payment row
 * below is still written one by one, so the webhook publishes them all. */
const STRIPE_MAX_LINES = 100;
function stripeLineItems(items: { name: string; price_eur: number | string }[]) {
  const cents = (item: { price_eur: number | string }) => Math.round(Number(item.price_eur) * 100);
  if (items.length <= STRIPE_MAX_LINES) {
    return items.map((item) => ({
      price_data: { currency: "eur", product_data: { name: item.name }, unit_amount: cents(item) },
      quantity: 1,
    }));
  }
  const groups = new Map<number, { names: string[]; count: number }>();
  for (const item of items) {
    const group = groups.get(cents(item)) ?? { names: [], count: 0 };
    group.count += 1;
    if (group.names.length < 3) group.names.push(item.name);
    groups.set(cents(item), group);
  }
  return [...groups.entries()].map(([unitAmount, group]) => ({
    price_data: {
      currency: "eur",
      product_data: {
        name: `Milhaus ads × ${group.count}`,
        description: `${group.names.join(", ")}${group.count > group.names.length ? ", …" : ""}`.slice(0, 500),
      },
      unit_amount: unitAmount,
    },
    quantity: group.count,
  }));
}

export async function startCartStripeCheckout(formData: FormData) {
  const user = await requireUser();
  // The cart's required "start right away" checkbox (§ 356(4) BGB — see
  // the comment above it in src/app/cart/page.tsx). The browser already
  // refuses to submit without it; this is the server-side guarantee.
  if (formData.get("immediateStart") !== "on") {
    throw new Error("Please tick the box asking us to start right away before ordering.");
  }
  const items = await getCart(user.id);

  const session = await getStripe().checkout.sessions.create({
    mode: "payment",
    client_reference_id: user.id,
    // Pre-fills the email field on Checkout instead of making the buyer
    // retype an address we already have — it's also where Stripe's own
    // receipt email (once enabled in the Dashboard) gets sent.
    customer_email: user.email,
    metadata: { userId: user.id },
    line_items: stripeLineItems(items),
    success_url: `${SITE_URL}/cart/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${SITE_URL}/cart`,
  });

  const admin = createAdminClient();
  await admin.from("listing_payments").insert(
    items.map((item) => ({
      listing_id: item.listing_id,
      business_id: item.business_id,
      ad_order_id: item.ad_order_id,
      provider: "stripe",
      provider_reference: session.id,
      amount_eur: item.price_eur,
      status: "pending",
      // Proof of when the buyer asked for the service to start straight
      // away — needed if they later withdraw and Charlie keeps a share.
      immediate_start_requested_at: new Date().toISOString(),
    })),
  );

  redirect(session.url!);
}

/** Called from the Stripe success page once it's confirmed the session
 * actually paid. Publishes every listing tied to this payment reference
 * straight to active (payment is the whole gate now — see this file's
 * header comment), tries to do the same for every business (still needs
 * consent confirmed too, via tryActivateBusiness), and empties the cart
 * for whoever just paid. Idempotent: the `.eq("status", "pending")` /
 * `.eq("status", "draft")` guards mean a repeat call (a refreshed success
 * page) doesn't re-process or error. */
export async function settleCartPayment(providerReference: string) {
  const admin = createAdminClient();

  const { data: payments } = await admin
    .from("listing_payments")
    .select("listing_id, business_id, ad_order_id, amount_eur, immediate_start_requested_at")
    .eq("provider_reference", providerReference)
    .eq("status", "pending");

  if (!payments || payments.length === 0) return;

  await admin
    .from("listing_payments")
    .update({ status: "succeeded", updated_at: new Date().toISOString() })
    .eq("provider_reference", providerReference)
    .eq("status", "pending");

  const listingIds = payments.filter((p) => p.listing_id).map((p) => p.listing_id as string);
  const businessIds = payments.filter((p) => p.business_id).map((p) => p.business_id as string);
  const adOrderIds = payments.filter((p) => p.ad_order_id).map((p) => p.ad_order_id as string);

  if (listingIds.length > 0) {
    // A cart line for a listing that's already active or expired is a
    // paid 30-day renewal from My Listings (renewMyListing), not a new
    // post — looked up before the draft update below, which would
    // otherwise make a brand-new listing look like a renewal too.
    const { data: renewals } = await admin
      .from("listings")
      .select("id")
      .in("id", listingIds)
      .in("status", ["active", "expired"]);

    await admin
      .from("listings")
      .update({ status: "active", status_changed_at: new Date().toISOString() })
      .in("id", listingIds)
      .eq("status", "draft");

    await extendExpiry(admin, (renewals ?? []).map((listing) => listing.id as string));
  }
  if (businessIds.length > 0) {
    await admin
      .from("businesses")
      .update({ status: "pending_review" })
      .in("id", businessIds)
      .eq("status", "draft");
    // Payment's done — if consent was somehow already confirmed first
    // (an email reply can beat a slow card issuer, in theory), this is
    // what actually takes it the rest of the way to active.
    for (const businessId of businessIds) {
      await tryActivateBusiness(businessId);
    }
  }

  for (const adOrderId of adOrderIds) {
    await fulfillAdOrder(admin, adOrderId);
  }

  // Find whoever owns these and clear their cart — a payment reference
  // only ever belongs to one user's checkout.
  const ownerId = await findPaymentOwner(listingIds, businessIds, adOrderIds);
  if (ownerId) {
    await admin.from("cart_items").delete().eq("user_id", ownerId);
    await sendCartOrderConfirmation(ownerId, providerReference, payments);
  }
}

// The § 312f BGB contract confirmation (src/lib/order-confirmation-email.ts).
// Runs once per payment: settleCartPayment returns early above when a
// refreshed success page finds nothing still pending.
async function sendCartOrderConfirmation(
  ownerId: string,
  providerReference: string,
  payments: {
    listing_id: string | null;
    business_id: string | null;
    ad_order_id: string | null;
    amount_eur: number | string;
    immediate_start_requested_at: string | null;
  }[],
) {
  const admin = createAdminClient();
  const { data: owner } = await admin.auth.admin.getUserById(ownerId);
  const to = owner.user?.email;
  if (!to) return;

  const listingIds = payments.filter((p) => p.listing_id).map((p) => p.listing_id as string);
  const businessIds = payments.filter((p) => p.business_id).map((p) => p.business_id as string);
  const adOrderIds = payments.filter((p) => p.ad_order_id).map((p) => p.ad_order_id as string);
  const [{ data: listings }, { data: businesses }, adOrderNames] = await Promise.all([
    listingIds.length > 0
      ? admin.from("listings").select("id, title").in("id", listingIds)
      : Promise.resolve({ data: [] as { id: string; title: string }[] }),
    businessIds.length > 0
      ? admin.from("businesses").select("id, name").in("id", businessIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    getAdOrderNames(adOrderIds),
  ]);

  await sendOrderConfirmation({
    to,
    orderedAt: new Date(),
    reference: providerReference.slice(-12),
    immediateStartRequested: payments.some((p) => p.immediate_start_requested_at),
    items: payments.map((p) => ({
      amountEur: Number(p.amount_eur),
      name: p.listing_id
        ? `Listing: ${listings?.find((l) => l.id === p.listing_id)?.title ?? "listing fee"}`
        : p.business_id
          ? `Business listing: ${businesses?.find((b) => b.id === p.business_id)?.name ?? "business"}`
          : (adOrderNames.get(p.ad_order_id as string) ?? "Advertising"),
    })),
  });
}

async function findPaymentOwner(
  listingIds: string[],
  businessIds: string[],
  adOrderIds: string[],
): Promise<string | null> {
  const admin = createAdminClient();
  if (listingIds.length > 0) {
    const { data } = await admin.from("listings").select("owner_id").eq("id", listingIds[0]).single();
    return data?.owner_id ?? null;
  }
  if (businessIds.length > 0) {
    const { data } = await admin.from("businesses").select("owner_id").eq("id", businessIds[0]).single();
    return data?.owner_id ?? null;
  }
  if (adOrderIds.length > 0) {
    const { data } = await admin.from("ad_orders").select("user_id").eq("id", adOrderIds[0]).single();
    return data?.user_id ?? null;
  }
  return null;
}
