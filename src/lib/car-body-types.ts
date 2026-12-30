// src/lib/car-body-types.ts
// Fixed vocab for a car listing's body type — same reasoning as
// product-categories.ts/service-categories.ts: exact filtering (and,
// via search-matching.ts, exact keyword matching) over free text. Added
// because neither existed anywhere before: searching "sedan" or "truck"
// on /cars always returned nothing, even for a listing that obviously
// is one, since no car's own title/make/model/description ever happens
// to contain that literal word (see the migration that added this
// column, supabase/migrations/20261021140000_add_car_body_type.sql).

export const CAR_BODY_TYPE_LABELS = {
  sedan: "Sedan",
  suv: "SUV",
  truck: "Truck",
  van: "Van / Minivan",
  wagon: "Wagon",
  hatchback: "Hatchback",
  coupe: "Coupe",
  convertible: "Convertible",
  sports_car: "Sports car",
} as const;

export type CarBodyTypeKey = keyof typeof CAR_BODY_TYPE_LABELS;
export const CAR_BODY_TYPE_KEYS = Object.keys(CAR_BODY_TYPE_LABELS) as CarBodyTypeKey[];

/** Models whose body type is the same whichever version it is. Written
 * without spaces, dots and dashes ("CX - 30" → "cx30"). */
const MODEL_BODY_TYPES: [CarBodyTypeKey, string][] = [
  [
    "suv",
    "tiguan touareg troc tcross taigo id4 id5 atlas taos q2 q3 q4 q5 q7 q8 x1 x2 x3 x4 x5 x6 x7 ix ix1 ix3 xc40 xc60 xc90 ex30 ex90 gla glb glc gle gls gclass eqa eqb qashqai juke xtrail rogue murano ariya kicks pathfinder chr rav4 highlander 4runner landcruiser yariscross arona ateca tarraco formentor karoq kodiaq kamiq enyaq mokka crossland grandland tucson tuscon santafe kona ioniq5 palisade venue sportage sorento niro stonic telluride ev6 ev9 seltos cx3 cx30 cx5 cx50 cx60 cx9 cx90 modely modelx kuga puma escape explorer edge expedition bronco broncosport ecosport mustangmache cherokee grandcherokee compass renegade wrangler avenger captur kadjar austral duster 2008 3008 5008 crv hrv pilot passport defender discovery evoque velar macan cayenne fpace epace tahoe suburban equinox traverse trailblazer blazer yukon terrain outlander asx eclipsecross forester crosstrek ascent escalade xt4 xt5",
  ],
  ["hatchback", "id3 polo up golfgte golfgti golfr corsa scala fabia ibiza yaris panda 500 fiesta twingo clio zoe i10 i20 i30 picanto rio micra leaf jazz fit aygo swift a1 i3 208 108 c1 c3 adam karl"],
  ["van", "touran sharan caddy multivan transporter caravelle idbuzz vivaro zafira zafiralife vivarozafiralife sienna odyssey pacifica carnival sedona vclass vito galaxy smax tourneo transit berlingo rifter"],
  ["sedan", "modelsdualmotorawd models model3 camry accord altima sentra jetta arteon malibu charger elantra sonata optima k5"],
  ["truck", "f150 f250 f350 ranger maverick ram ram1500 ram2500 1500 2500 silverado sierra tacoma tundra colorado canyon gladiator frontier titan ridgeline amarok hilux navara l200"],
  ["sports_car", "corvette 911 cayman boxster supra gt86 gr86 brz"],
];
const BY_MODEL = new Map(MODEL_BODY_TYPES.flatMap(([type, models]) => models.split(" ").map((model) => [model, type] as const)));

/** A car's body type: what the seller said, or else what its name says
 * ("Sportswagon") or the model is known to be. More than half of the first
 * dealer's cars came without one (57 of 92), so clicking "SUV" hid most
 * SUVs (2026-12-30). A model sold in several shapes (Golf, A4, Passat)
 * stays unknown: a wrong type is worse than none. Only used to filter and
 * search; an ad never shows a guess. */
export function bodyTypeOf(car: { bodyType: string | null; make: string | null; model: string | null; title?: string | null }): string | null {
  if (car.bodyType) return car.bodyType;
  const name = `${car.title ?? ""} ${car.model ?? ""}`;
  if (/\b(wagon|sportswagon|sports tourer|avant|variant|estate|kombi|sportbrake|sw)\b/i.test(name)) return "wagon";
  if (/\b(convertible|cabrio|cabriolet|roadster|spyder)\b/i.test(name)) return "convertible";
  if (/\bhatchback\b/i.test(name)) return "hatchback";
  if (/\b(sedan|limousine)\b/i.test(name)) return "sedan";
  const parts = (car.model ?? "").toLowerCase().split(/[\s.\-]+/).filter(Boolean);
  // The longest match wins: "Grand Cherokee" and "Yaris Cross" before "Yaris".
  for (let count = Math.min(parts.length, 4); count > 0; count--) {
    const type = BY_MODEL.get(parts.slice(0, count).join(""));
    if (type) return type;
  }
  return null;
}

/** Our own drawing of a type (public/cars/), no photo rights involved. */
export const bodyTypePicture = (type: CarBodyTypeKey) => `/cars/${type}.svg`;
