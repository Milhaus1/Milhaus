// src/components/car-type-icon.tsx
// A side view per body type, for the tiles on the Cars page: cream on navy,
// the windows and hubs showing the tile's own color (the owner's side,
// 2026-12-30). They replaced toy-like drawings in eight colors. Each type
// has a color for its tile's edge, like the event types; the chosen tile is
// filled with it.
// All drawn here on a 240 × 84 grid, front to the right.

import type { CarBodyTypeKey } from "@/lib/car-body-types";

export const CAR_TYPE_COLORS: Record<CarBodyTypeKey, string> = {
  suv: "#A81E2D",
  sedan: "#C9641A",
  wagon: "#54409F",
  hatchback: "#B8860B",
  van: "#2B6CB0",
  truck: "#2C7D48",
  coupe: "#167C80",
  convertible: "#8A4B2A",
  sports_car: "#A03A75",
};

type Shape = {
  body: string;
  windows?: string;
  /** Lines between the windows. */
  posts: string;
  /** Roof rails, a spoiler, a windscreen and seats. */
  extra?: string;
  /** Where the wheels are. */
  wheels: [number, number];
};

const SHAPES: Record<CarBodyTypeKey, Shape> = {
  suv: {
    body: "M37 66H22Q15 66 15 59V41C16 26 22 13 36 12H116C133 12 146 21 160 34C186 34.5 206 35.5 216 38Q225 41 226 52V58Q226 66 218 66H201 A17 17 0 0 0 167 66 H71 A17 17 0 0 0 37 66Z",
    windows: "M25 34C27 24 31 17.5 39 17H114C128 17 138 24 149 34Z",
    posts: "M66 17L64 34M108 17L110 34",
    extra: "M42 8H108",
    wheels: [54, 184],
  },
  sedan: {
    body: "M37 66H22Q14 66 14 58V48Q14 41 23 39.5L52 37C66 26 80 19 102 19H112C132 19 146 28 162 38C188 39 211 42 219 47Q226 52 226 59Q226 66 218 66H201 A17 17 0 0 0 167 66 H71 A17 17 0 0 0 37 66Z",
    windows: "M64 37C75 28.5 86 24 102 24H111C127 24 138 30 149 37.5Z",
    posts: "M106 24L107 37",
    wheels: [54, 184],
  },
  wagon: {
    body: "M37 66H22Q14 66 14 58V46C15 33 25 20 42 19H110C131 19 146 28 162 38C188 39 211 42 219 47Q226 52 226 59Q226 66 218 66H201 A17 17 0 0 0 167 66 H71 A17 17 0 0 0 37 66Z",
    windows: "M26 38C29 29 35 24 44 24H109C126 24 138 30 149 38Z",
    posts: "M68 24L64 38M106 24L107 38",
    extra: "M46 15H102",
    wheels: [54, 184],
  },
  hatchback: {
    body: "M45 66H33Q25 66 25 58V46C28 34 40 17 60 16H108C128 16 142 26 157 37C180 38 201 41 209 46Q216 51 216 59Q216 66 208 66H195 A17 17 0 0 0 161 66 H79 A17 17 0 0 0 45 66Z",
    windows: "M42 36C48 27 54 21.5 63 21H107C123 21 134 28 144 36.5Z",
    posts: "M98 21L99 36",
    wheels: [62, 178],
  },
  van: {
    body: "M35 66H20Q13 66 13 59V20Q13 9 24 9H140C160 9 176 22 190 38C206 40 218 44 223 49Q228 54 228 60Q228 66 220 66H205 A17 17 0 0 0 171 66 H69 A17 17 0 0 0 35 66Z",
    windows: "M22 33V20Q22 15 28 15H138C153 15 165 23 176 35L22 33Z",
    posts: "M66 15L66 33.5M116 15L118 34",
    wheels: [52, 188],
  },
  truck: {
    body: "M33 66H20Q13 66 13 59V38H90L93 19Q94 13 101 13H128C143 13 152 22 163 35C189 36 212 39 220 45Q226 50 226 58Q226 66 218 66H203 A17 17 0 0 0 169 66 H67 A17 17 0 0 0 33 66Z",
    windows: "M99 35L101 21Q102 18 105 18H127C138 18 146 25 153 35Z",
    posts: "M124 18L125 35M90 38L90 62",
    wheels: [50, 186],
  },
  coupe: {
    body: "M37 66H22Q14 66 14 58V50Q14 44 24 42C48 38 70 21 104 20.5C130 20 146 30 164 40.5C190 42 212 45 220 50Q226 54 226 60Q226 66 218 66H201 A17 17 0 0 0 167 66 H71 A17 17 0 0 0 37 66Z",
    windows: "M60 38.5C74 30 88 25.5 104 25.5C126 25 138 32 150 40Z",
    posts: "M114 25.6L118 39",
    wheels: [54, 184],
  },
  convertible: {
    body: "M37 66H22Q14 66 14 58V50Q14 43 24 42L64 40L148 41C178 42 212 45 220 50Q226 54 226 60Q226 66 218 66H201 A17 17 0 0 0 167 66 H71 A17 17 0 0 0 37 66Z",
    posts: "",
    extra: "M152 41L130 22M78 40C78 30 82 28 86 29C91 30 91 36 90 40M108 40.5C108 30 112 28 116 29C121 30 121 36 120 40.5",
    wheels: [54, 184],
  },
  sports_car: {
    body: "M37 66H20Q13 66 13 59V51Q14 45 26 43C52 40 76 25 108 24.5C134 24 150 34 168 44C196 46 216 50 222 54Q227 58 227 61Q227 66 219 66H203 A17 17 0 0 0 169 66 H71 A17 17 0 0 0 37 66Z",
    windows: "M74 38C86 32 96 29 108 29C128 28.8 140 35 152 43Z",
    posts: "M120 29.6L124 41",
    extra: "M16 40H40",
    wheels: [54, 186],
  },
};

/** `cutout`: the color behind it, for the windows and hubs. */
export function CarTypeIcon({ type, cutout, className }: { type: CarBodyTypeKey; cutout: string; className?: string }) {
  const { body, windows, posts, extra, wheels } = SHAPES[type];
  return (
    <svg viewBox="0 0 240 84" fill="currentColor" stroke="none" strokeLinecap="round" className={className} aria-hidden="true">
      <path d={body} />
      {windows && <path d={windows} fill={cutout} />}
      <path d={posts} stroke="currentColor" strokeWidth={4} />
      {extra && <path d={extra} fill="none" stroke="currentColor" strokeWidth={3.5} />}
      {wheels.map((x) => (
        <g key={x}>
          <circle cx={x} cy={63} r={13} />
          <circle cx={x} cy={63} r={6} fill={cutout} />
        </g>
      ))}
    </svg>
  );
}
