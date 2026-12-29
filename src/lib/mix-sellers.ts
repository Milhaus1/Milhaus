// src/lib/mix-sellers.ts
// The order of the Cars page (Charlie's side, 2026-12-28), and since
// 2026-12-29 which ads the homepage's rows show on a visit. It used to be
// newest first, so a dealer's bulk upload sat at the top as one block: 94
// of the 122 cars on the live site were one dealer's, all before anyone
// else's. With more dealers joining, no one should own the first row.
//
// Works like dealing cards: each round takes one random car from every
// seller who has any left, in a random seller order. So every seller has
// the same chance of the first spot, however many cars they have, and
// nobody shows twice in a row while others still have cars. A dealer with
// far more cars than everyone else combined still fills the end of the
// list; there is nothing left to mix them with.

import type { Listing } from "@/lib/types";

export function shuffled<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** A new random order on every call: call it on the server, once per page
 * load, never while rendering a client component. */
export function mixSellers<T extends Pick<Listing, "ownerId">>(listings: T[]): T[] {
  const bySeller = new Map<string, T[]>();
  for (const listing of shuffled(listings)) {
    const own = bySeller.get(listing.ownerId);
    if (own) own.push(listing);
    else bySeller.set(listing.ownerId, [listing]);
  }

  const mixed: T[] = [];
  let sellers = [...bySeller.values()];
  let last: string | null = null;
  while (sellers.length > 0) {
    const round = shuffled(sellers);
    // The seller who ended the last round doesn't also start this one.
    if (round.length > 1 && round[0][0].ownerId === last) round.push(round.shift()!);
    for (const own of round) mixed.push(own.pop()!);
    last = mixed[mixed.length - 1].ownerId;
    sellers = sellers.filter((own) => own.length > 0);
  }
  return mixed;
}
