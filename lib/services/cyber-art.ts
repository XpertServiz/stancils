import { createHmac, timingSafeEqual } from "crypto";
import { db } from "../db";
import { clearMemo, memo } from "../memo";
import { ART_DEFAULTS, GARMENT_COLORS, GARMENT_KEYS, SIZE_KEYS, UPLOAD_ID, cleanPlaces, supplyOf, type ArtConfig, type ArtSelection } from "../cyber-art";

const CONFIG_KEY = "cyberArt";
const CODES_KEY = "cyberArtCodes";

export async function getArtConfig(): Promise<ArtConfig> {
  const row = await memo("art:config", () => db.setting.findUnique({ where: { key: CONFIG_KEY } }));
  const v = (row?.value ?? {}) as Partial<ArtConfig>;
  return {
    sizes: Object.fromEntries(SIZE_KEYS.map((k) => [k, { ...ART_DEFAULTS.sizes[k], ...v.sizes?.[k] }])) as ArtConfig["sizes"],
    limits: v.limits ?? {},
    garmentNote: v.garmentNote || ART_DEFAULTS.garmentNote,
    garmentPrices: { ...ART_DEFAULTS.garmentPrices, ...v.garmentPrices },
  };
}

export async function saveArtConfig(value: ArtConfig) {
  await db.setting.upsert({ where: { key: CONFIG_KEY }, create: { key: CONFIG_KEY, value }, update: { value } });
  clearMemo("art:config");
}

export const artWhere = {
  OR: [
    { slug: { contains: "cyber", mode: "insensitive" as const } },
    { slug: { contains: "sigil", mode: "insensitive" as const } },
    { name: { contains: "cyber", mode: "insensitive" as const } },
    { name: { contains: "sigil", mode: "insensitive" as const } },
  ],
};

export type ArtDesign = { id: string; slug: string; name: string; code: string; image: string | null };

/**
 * The design catalogue: every live product with a photo in a cybersigilism category.
 * DECISION: each design gets a permanent code (CS-001 …) the first time it is listed; codes are stored, so deleting
 * one product never renumbers the others.
 */
export async function listDesigns(): Promise<ArtDesign[]> {
  const products = await db.product.findMany({
    where: { status: "ACTIVE", images: { some: {} }, collections: { some: { collection: artWhere } } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, slug: true, name: true, images: { orderBy: { sort: "asc" }, take: 1, select: { url: true } } },
  });
  const codes = await codesFor(products.map((p) => p.id));
  return products.map((p) => ({ id: p.id, slug: p.slug, name: p.name, image: p.images[0]?.url ?? null, code: codes[p.id] })).sort((a, b) => a.code.localeCompare(b.code, "en", { numeric: true }));
}

type Codes = { next: number; map: Record<string, string> };

async function codesFor(ids: string[]): Promise<Record<string, string>> {
  const read = (v: unknown): Codes => ({ next: 1, map: {}, ...((v ?? {}) as Partial<Codes>) });
  const current = read((await db.setting.findUnique({ where: { key: CODES_KEY } }))?.value);
  if (ids.every((id) => current.map[id])) return current.map;
  return db.$transaction(async (tx) => {
    // one writer at a time, so two visitors can't hand out the same code
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${CODES_KEY}))`;
    const c = read((await tx.setting.findUnique({ where: { key: CODES_KEY } }))?.value);
    for (const id of ids) if (!c.map[id]) c.map[id] = `CS-${String(c.next++).padStart(3, "0")}`;
    await tx.setting.upsert({ where: { key: CODES_KEY }, create: { key: CODES_KEY, value: c }, update: { value: c } });
    return c.map;
  });
}

/** Checks an untrusted selection: known design, size and garment, at least one placement that exists on the garment. */
/** Only pictures stored by our own upload code count as customer artwork. */
const trustedUpload = (u: string) => {
  if (u.startsWith("/uploads/")) return !u.includes("..");
  try {
    const h = new URL(u);
    return h.protocol === "https:" && (h.hostname === "utfs.io" || h.hostname.endsWith(".ufs.sh") || h.hostname.endsWith(".utfs.io"));
  } catch {
    return false;
  }
};

export function checkSelection(a: ArtSelection, designs: ArtDesign[]) {
  let design: ArtDesign | undefined;
  if (a.designId === UPLOAD_ID) {
    // DECISION: a customer's own picture is allowed up to Large (no X-Large) and is ordered like a design.
    if (!a.upload || !trustedUpload(a.upload) || a.size === "XL") return null;
    design = { id: UPLOAD_ID, slug: "", name: "Your own artwork", code: "UPLOAD", image: a.upload };
  } else design = designs.find((d) => d.id === a.designId);
  if (!design) return null;
  if (!SIZE_KEYS.includes(a.size) || !GARMENT_KEYS.includes(a.garment)) return null;
  if (supplyOf(a) === "studio" && !GARMENT_COLORS.includes(a.color as never)) return null;
  const places = cleanPlaces(a.garment, a.places ?? []);
  return places.length ? { design, places } : null;
}

// ───────────── approved quotes ─────────────

/** What the owner approved: this exact selection, at this total (base minor units), until `exp`. */
export type ArtQuote = { id: string; designId: string; size: ArtSelection["size"]; garment: ArtSelection["garment"]; places: number[]; supply?: ArtSelection["supply"]; color?: ArtSelection["color"]; upload?: string; total: number; exp: number };

function secret() {
  const s = process.env.AUTH_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET is not set, so quote links can't be signed.");
  return "dev-secret-change-me-dev-secret-change-me";
}
const sign = (body: string) => createHmac("sha256", secret()).update(`art-quote:${body}`).digest("base64url");

export function signQuote(q: ArtQuote) {
  const body = Buffer.from(JSON.stringify(q)).toString("base64url");
  return `${body}.${sign(body)}`;
}

/** Returns the quote only when the signature is ours and it has not expired. */
export function readQuote(token: string | undefined | null): ArtQuote | null {
  const [body, mac] = (token ?? "").split(".");
  if (!body || !mac) return null;
  const a = Buffer.from(sign(body));
  const b = Buffer.from(mac);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const q = JSON.parse(Buffer.from(body, "base64url").toString()) as ArtQuote;
    return q.exp > Date.now() ? q : null;
  } catch {
    return null;
  }
}

export const quoteMatches = (q: ArtQuote, a: ArtSelection, places: number[]) =>
  q.designId === a.designId && q.size === a.size && q.garment === a.garment && q.places.join(".") === places.join(".") &&
  supplyOf(q) === supplyOf(a) && (supplyOf(q) === "self" || q.color === a.color) && (q.upload ?? "") === (a.upload ?? "");

/** An approved quote pays for one order. Unpaid, abandoned checkouts don't use it up. */
export async function quoteUsed(id: string) {
  const hit = await db.orderItem.findFirst({
    where: { sku: { endsWith: `-Q${id}` }, order: { OR: [{ paymentStatus: { not: "unpaid" } }, { status: "CONFIRMED" }] } },
    select: { id: true },
  });
  return Boolean(hit);
}

// ───────────── quote requests (kept in the inbox) ─────────────

const REF = "Request ref: ";
export const encodeRef = (a: ArtSelection) => REF + Buffer.from(JSON.stringify([a.designId, a.size, a.garment, a.places, a.supply ?? "self", a.color ?? null, a.upload ?? null])).toString("base64url");

export function decodeRef(message: string): ArtSelection | null {
  const i = message.lastIndexOf(REF); // ours is appended after anything the customer typed
  if (i < 0) return null;
  try {
    const [designId, size, garment, places, supply, color, upload] = JSON.parse(Buffer.from(message.slice(i + REF.length).trim(), "base64url").toString());
    return { designId, size, garment, places, supply: supply ?? "self", color: color ?? undefined, upload: upload ?? undefined };
  } catch {
    return null;
  }
}
