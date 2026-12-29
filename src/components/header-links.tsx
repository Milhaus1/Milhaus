// src/components/header-links.tsx
// The links to the six sections in the header. Not on the homepage since
// 2026-12-29 (the owner's side): the big buttons there lead to the same
// places. Every other page keeps them, because it has no such buttons.
// A client component because the header sits in the layout, which doesn't
// know which page it's on.

"use client";

import { Link, usePathname } from "@/i18n/navigation";

export function HeaderLinks({ links, className }: { links: { href: string; label: string }[]; className: string }) {
  if (usePathname() === "/") return null;
  return (
    <nav className={className}>
      {links.map(({ href, label }) => (
        <Link key={href} href={href} className="opacity-85 transition-opacity hover:opacity-100">
          {label}
        </Link>
      ))}
    </nav>
  );
}
