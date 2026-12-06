/**
 * Cybersigilism hand-painted artwork: garments, numbered placement points, sizes and the rules for an order line.
 * Client-safe (no database) so the configurator and the server apply exactly the same rules.
 * Source: "Cybersigilism Website Order Process" (the owner's 6-step workflow).
 */
export const SIZE_KEYS = ["S", "M", "L", "XL"] as const;
export type ArtSize = (typeof SIZE_KEYS)[number];
export const SIZE_NAMES: Record<ArtSize, string> = { S: "Small", M: "Medium", L: "Large", XL: "X-Large" };
const rank = (s: ArtSize) => SIZE_KEYS.indexOf(s);

export const GARMENT_KEYS = ["tshirt", "hoodie", "shirt", "pants"] as const;
export type Garment = (typeof GARMENT_KEYS)[number];

/** x/y are positions on the garment drawing; "right" and "left" are the wearer's. `max` is the default largest size that fits. */
export type Place = { n: number; label: string; view: "front" | "back"; x: number; y: number; max: ArtSize; /** a big area used by Large and X-Large artwork */ zone?: boolean };
const at = (n: number, label: string, view: Place["view"], x: number, y: number, max: ArtSize): Place => ({ n, label, view, x, y, max });
// DECISION: Large and X-Large artwork covers most of a garment, so those sizes use these six big zones instead of the
// numbered spots (front, back, both sides, both arms), and Small/Medium use only the numbered spots.
const zone = (n: number, label: string, view: Place["view"], x: number, y: number): Place => ({ n, label, view, x, y, max: "XL", zone: true });

// DECISION: the workflow asks for unsuitable size/placement pairs to be reviewed but gives no limits, so these
// are starting values; the owner changes them in Admin → Website → Custom art.
const top = (y: { chest: number; center: number; low: number; sleeve: number; sx: [number, number]; sleeveMax: ArtSize; back: [number, number, number] }): Place[] => [
  at(1, "Right chest", "front", 169, y.chest, "M"),
  at(2, "Left chest", "front", 225, y.chest, "M"),
  at(3, "Center front", "front", 197, y.center, "L"),
  at(4, "Right sleeve", "front", y.sx[0], y.sleeve, y.sleeveMax),
  at(5, "Left sleeve", "front", y.sx[1], y.sleeve, y.sleeveMax),
  at(6, "Lower right front", "front", 169, y.low, "M"),
  at(7, "Lower left front", "front", 225, y.low, "M"),
  at(8, "Upper back", "back", 197, y.back[0], "L"),
  at(9, "Center back", "back", 197, y.back[1], "L"),
  at(10, "Lower back", "back", 197, y.back[2], "L"),
  zone(101, "Front", "front", 197, y.center),
  zone(102, "Back", "back", 197, y.back[1]),
  zone(103, "Right side", "front", 153, y.center),
  zone(104, "Left side", "front", 241, y.center),
  zone(105, "Right arm", "front", y.sx[0], y.sleeve),
  zone(106, "Left arm", "front", y.sx[1], y.sleeve),
];

export const GARMENTS: Record<Garment, { name: string; viewBox: string; places: Place[] }> = {
  tshirt: { name: "T-shirt", viewBox: "88 360 220 236", places: top({ chest: 422, center: 475, low: 559, sleeve: 415, sx: [118, 277], sleeveMax: "S", back: [422, 478, 557] }) },
  hoodie: {
    name: "Hoodie", viewBox: "88 758 220 274",
    places: [...top({ chest: 857, center: 910, low: 994, sleeve: 923, sx: [118, 277], sleeveMax: "M", back: [857, 913, 993] }), at(11, "Hood (outer surface)", "back", 197, 794, "M")],
  },
  shirt: { name: "Shirt", viewBox: "88 360 220 236", places: top({ chest: 422, center: 475, low: 559, sleeve: 487, sx: [118, 277], sleeveMax: "M", back: [422, 478, 557] }) },
  pants: {
    name: "Pants", viewBox: "88 768 220 270",
    places: [
      at(1, "Right thigh", "front", 163, 857, "L"), at(2, "Left thigh", "front", 231, 857, "L"),
      at(3, "Right knee", "front", 163, 924, "M"), at(4, "Left knee", "front", 231, 924, "M"),
      at(5, "Right lower leg", "front", 163, 998, "M"), at(6, "Left lower leg", "front", 231, 998, "M"),
      at(7, "Left back pocket", "back", 165, 829, "S"), at(8, "Right back pocket", "back", 230, 829, "S"),
      at(9, "Left back leg", "back", 165, 926, "L"), at(10, "Right back leg", "back", 230, 926, "L"),
      at(11, "Left back lower leg", "back", 165, 1000, "M"), at(12, "Right back lower leg", "back", 230, 1000, "M"),
      zone(101, "Front", "front", 197, 900), zone(102, "Back", "back", 197, 900),
      zone(103, "Right side", "front", 148, 940), zone(104, "Left side", "front", 246, 940),
    ],
  },
};

export type ArtConfig = {
  /** price per placement in base-currency minor units; null = "custom quote" */
  sizes: Record<ArtSize, { price: number | null; guide: string }>;
  /** owner overrides of the largest size per placement, keyed "tshirt:4" */
  limits: Record<string, ArtSize>;
  garmentNote: string;
  /** price of a garment WE supply, per garment, base-currency minor units; null = needs a quote */
  garmentPrices: Record<Garment, number | null>;
};

export const ART_DEFAULTS: ArtConfig = {
  sizes: {
    S: { price: 2500, guide: "Up to 4 inches" },
    M: { price: 3500, guide: "Over 4 to 8 inches" },
    L: { price: 7000, guide: "Over 8 to 14 inches" },
    XL: { price: null, guide: "Over 14 inches" },
  },
  limits: {},
  garmentNote: "Supply your own garment, or let us supply one. Either way we confirm it is suitable before painting starts.",
  // DECISION: until the owner sets a price, a garment we supply is included at no extra charge (so checkout never stops at "Quote").
  garmentPrices: { tshirt: 0, hoodie: 0, shirt: 0, pants: 0 },
};

export const SUPPLY_KEYS = ["self", "studio"] as const;
export type Supply = (typeof SUPPLY_KEYS)[number];
/** Colours of a garment we supply. */
export const GARMENT_COLORS = ["Black", "White", "Blue", "Red"] as const;
export type GarmentColor = (typeof GARMENT_COLORS)[number];

/** The customer's own picture instead of a catalogue design. */
export const UPLOAD_ID = "upload";
export const UPLOAD_MIN_PX = 1200;

export type ArtSelection = {
  /** a design id, or UPLOAD_ID when the customer sends their own picture */
  designId: string;
  size: ArtSize;
  garment: Garment;
  places: number[];
  /** who provides the garment; older carts have none and mean "self" */
  supply?: Supply;
  /** colour of the garment when we supply it */
  color?: GarmentColor;
  /** URL of the customer's uploaded picture (only with UPLOAD_ID) */
  upload?: string;
  /** signed token for an approved quote */
  quote?: string;
};

export const supplyOf = (a: Pick<ArtSelection, "supply">): Supply => a.supply ?? "self";
export const isZone = (g: Garment, n: number) => Boolean(GARMENTS[g].places.find((p) => p.n === n)?.zone);
/** Places offered at a size: big zones for Large/X-Large, numbered spots for Small/Medium. */
export const placesFor = (g: Garment, size: ArtSize | "") => GARMENTS[g].places.filter((p) => (size === "L" || size === "XL" ? p.zone : !p.zone));
export const supplyText = (a: Pick<ArtSelection, "supply" | "color">) => (supplyOf(a) === "studio" ? `we supply it${a.color ? `, ${a.color}` : ""}` : "you supply it");

export const maxSizeFor = (limits: ArtConfig["limits"], g: Garment, p: Place): ArtSize => limits[`${g}:${p.n}`] ?? p.max;

/** Sorted, de-duplicated placement numbers that exist on this garment. */
export const cleanPlaces = (g: Garment, places: number[]) => [...new Set(places)].filter((n) => GARMENTS[g].places.some((p) => p.n === n)).sort((a, b) => a - b);

/** Selected placements that don't suit the chosen size (a zone with a small size, a numbered spot with a big one, or a spot that is too small). */
export function unsuitable(limits: ArtConfig["limits"], g: Garment, size: ArtSize, places: number[]): Place[] {
  const big = size === "L" || size === "XL";
  return GARMENTS[g].places.filter((p) => places.includes(p.n) && (p.zone ? !big : big || rank(size) > rank(maxSizeFor(limits, g, p))));
}

/** True when the price can't be calculated online and a quote must be approved before payment. */
export const needsQuote = (cfg: Pick<ArtConfig, "sizes" | "limits" | "garmentPrices">, g: Garment, size: ArtSize, places: number[], supply: Supply = "self") =>
  cfg.sizes[size].price === null || unsuitable(cfg.limits, g, size, places).length > 0 || (supply === "studio" && cfg.garmentPrices[g] === null);

export const placeList = (g: Garment, places: number[]) =>
  cleanPlaces(g, places).map((n) => `${n} ${GARMENTS[g].places.find((p) => p.n === n)!.label}`).join(", ");

/** Cart line identity — the browser and the server must build the same key. */
export const artKey = (a: ArtSelection) =>
  `a:${a.designId}${a.upload ? `@${a.upload.slice(-24)}` : ""}:${a.size}:${a.garment}:${[...new Set(a.places)].sort((x, y) => x - y).join(".")}:${supplyOf(a)}${supplyOf(a) === "studio" ? a.color ?? "" : ""}${a.quote ? `:${a.quote.slice(-12)}` : ""}`;

/** Which collections hold the artwork designs (and so use this order process). */
export const isArtCollection = (c: { slug: string; name: string }) => /cyber|sigil/i.test(`${c.slug} ${c.name}`);

/** Custom T-Shirt collections: ordered with the artwork steps using the customer's own uploaded picture. */
export const isTeeCollection = (c: { slug: string; name: string }) => !isArtCollection(c) && /t-?shirt|tees?/i.test(`${c.slug} ${c.name}`);
