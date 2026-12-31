// src/components/category-icons.tsx
// The pictograms on the tiles of Buy & Sell and Services, and each
// category's color, in the style of the event types (event-icon.tsx): solid
// shapes on a 24 × 24 grid, drawn here (2026-12-31).

import type { BusinessCategoryKey } from "@/lib/businesses";
import type { ProductCategoryKey } from "@/lib/product-categories";

export const PRODUCT_COLORS: Record<ProductCategoryKey, string> = {
  furniture: "#A81E2D",
  electronics: "#2B6CB0",
  household: "#C9641A",
  baby_kids: "#2C7D48",
  clothing: "#54409F",
  other: "#8A4B2A",
};

export const BUSINESS_COLORS: Record<BusinessCategoryKey, string> = {
  car_sales: "#A81E2D",
  auto_repair: "#C9641A",
  moving_relocation: "#2B6CB0",
  real_estate: "#2C7D48",
  legal_financial: "#54409F",
  food_dining: "#B8860B",
  health_wellness: "#167C80",
  shopping_retail: "#A03A75",
  other: "#8A4B2A",
};

const line = { fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round" } as const;

type Shape = (cut: string) => React.ReactNode;

const SHAPES: Record<ProductCategoryKey | BusinessCategoryKey, Shape> = {
  // A sofa
  furniture: () => (
    <>
      <path d="M5 9V7.500A3 3 0 0 1 8 4.500h8a3 3 0 0 1 3 3V9a3.200 3.200 0 0 0-2.500 3.100V13h-9v-.9A3.200 3.200 0 0 0 5 9Z" />
      <path d="M4 10.300a2 2 0 0 1 2 2v2.200h12v-2.200a2 2 0 1 1 3 1.700v3.500a1.500 1.500 0 0 1-1.500 1.500H19V21h-2v-2H7v2H5v-2h-.5A1.500 1.500 0 0 1 3 17.500V14a2 2 0 0 1 1-3.700Z" />
    </>
  ),
  // A television
  electronics: (cut) => (
    <>
      <rect x="2" y="4" width="20" height="13" rx="2" />
      <path d="M4.200 6.200h15.600v8.600H4.200Z" fill={cut} />
      <path d="M10.500 8v5l4.200-2.500ZM11 17h2v2h3.500v2h-9v-2H11Z" />
    </>
  ),
  // A table lamp
  household: () => <path d="M8.300 3h7.400L19 12.500H5ZM11 13.500h2V18h2.500a2 2 0 0 1 2 2v1h-11v-1a2 2 0 0 1 2-2H11Z" />,
  // A pram
  baby_kids: (cut) => (
    <>
      <path d="M11 3v7.500H2.700A8.300 7.500 0 0 1 11 3ZM2.700 12H19a7 6 0 0 1-6.500 5.500h-3A7 6 0 0 1 2.700 12Z" />
      <path d="M18.500 12V8.500a2 2 0 0 1 2-2H22" {...line} strokeWidth={1.9} />
      <circle cx="7" cy="19.500" r="2.300" />
      <circle cx="15" cy="19.500" r="2.300" />
      <circle cx="7" cy="19.500" r=".8" fill={cut} />
      <circle cx="15" cy="19.500" r=".8" fill={cut} />
    </>
  ),
  // A shirt
  clothing: () => <path d="M8 3 2 6.500l2 5 2.700-1V21h10.600V10.500l2.700 1 2-5L16 3a4 3.500 0 0 1-8 0Z" />,
  // A car from the front
  car_sales: (cut) => (
    <>
      <path d="M6.200 5.200A2.500 2.500 0 0 1 8.600 3.500h6.800a2.500 2.500 0 0 1 2.400 1.700l1.600 4.600a3 3 0 0 1 2.100 2.900V19a1.300 1.300 0 0 1-1.300 1.300h-1.400A1.300 1.300 0 0 1 17.500 19v-1h-11v1a1.300 1.300 0 0 1-1.300 1.300H3.800A1.300 1.300 0 0 1 2.500 19v-6.300a3 3 0 0 1 2.100-2.900Z" />
      <path d="M8 5.800h8l1.300 3.900H6.700Z" fill={cut} />
      <circle cx="6.300" cy="13.800" r="1.400" fill={cut} />
      <circle cx="17.700" cy="13.800" r="1.400" fill={cut} />
    </>
  ),
  // A wrench
  auto_repair: () => (
    <path d="M21.300 6.300a5.600 5.600 0 0 1-7.400 7L7.200 20a2.400 2.400 0 0 1-3.400-3.400l6.800-6.700a5.600 5.600 0 0 1 7-7.300l-3.300 3.300.6 3.200 3.200.6Z" />
  ),
  // A moving truck
  moving_relocation: (cut) => (
    <>
      <path d="M1.500 5.500h12.500V17H1.500ZM15.200 8.500h3.600l3.700 4.300V17h-7.300Z" />
      <path d="M16.700 10h1.500l2.100 2.600h-3.600Z" fill={cut} />
      <circle cx="6" cy="17.500" r="3.200" fill={cut} />
      <circle cx="17.800" cy="17.500" r="3.200" fill={cut} />
      <circle cx="6" cy="17.500" r="2.200" />
      <circle cx="17.800" cy="17.500" r="2.200" />
    </>
  ),
  // A house
  real_estate: () => <path d="M12 2.500 22.500 11.800l-1.400 1.500L20 12.300V21h-5.500v-6h-5v6H4v-8.700l-1.100 1L1.500 11.800Z" />,
  // Scales
  legal_financial: () => (
    <>
      <path d="M11 2.500h2V19h4v2H7v-2h4ZM1.800 13.500h7.400a3.700 3.400 0 0 1-7.400 0ZM14.800 13.500h7.400a3.700 3.400 0 0 1-7.400 0Z" />
      <path d="M4.500 6h15M5.500 6l-3 7.500M5.500 6l3 7.500M18.500 6l-3 7.500M18.500 6l3 7.500" {...line} strokeWidth={1.4} />
    </>
  ),
  // Knife and fork, as for food events
  food_dining: () => (
    <path d="M5.500 2.500v6M8 2.500v6M10.500 2.500v6M5.500 8.500a2.500 2.500 0 0 0 5 0M8 11v10.500M17.500 21.500V2.500c-2.600 1.500-3.500 4.500-3.500 7.500v3h3.500" {...line} strokeWidth={2} />
  ),
  // A heart with a pulse
  health_wellness: (cut) => (
    <>
      <path d="M12 21C5 16 2 12.500 2 8.600A5.400 5.400 0 0 1 12 6a5.400 5.400 0 0 1 10 2.600C22 12.500 19 16 12 21Z" />
      <path d="M3 11.500h5.200l1.700-3 2.700 6 1.700-3H21" {...line} stroke={cut} strokeWidth={1.7} />
    </>
  ),
  // A shopping bag
  shopping_retail: (cut) => (
    <>
      <path d="M4.500 8h15L21 21.500H3Z" />
      <path d="M8.500 8V6.500a3.500 3.500 0 0 1 7 0V8" {...line} strokeWidth={1.9} />
      <path d="M8.500 11.500a3.500 3.500 0 0 0 7 0" {...line} stroke={cut} strokeWidth={1.7} />
    </>
  ),
  // An open box
  other: () => <path d="M2.500 4h19v4.500h-19ZM3.800 10h16.400v10.500H3.800ZM9.500 12.200h5v1.800h-5Z" fillRule="evenodd" />,
};

/** `cutout`: the color behind it, for the parts that are cut out. */
export function CategoryIcon({ category, cutout, className }: { category: ProductCategoryKey | BusinessCategoryKey; cutout: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      {SHAPES[category](cutout)}
    </svg>
  );
}
