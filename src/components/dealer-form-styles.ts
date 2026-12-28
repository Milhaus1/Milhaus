// src/components/dealer-form-styles.ts
// Class names shared by the Admin → Dealers pages (server) and form
// (client): a server page can't use plain values from a "use client" file.

export const adminInputClass =
  "w-full rounded-md border border-canvas-deep bg-paper px-3 py-2.5 text-[0.95rem] text-charcoal placeholder:text-charcoal/40 focus:border-olive focus:outline-none";
export const adminButtonClass =
  "rounded-md bg-brass px-5 py-2.5 text-sm font-semibold text-paper hover:bg-brass-deep disabled:cursor-not-allowed disabled:opacity-60";
