"use server";
import { z } from "zod";
import { db } from "@/lib/db";
import { GARMENTS, SIZE_NAMES, placeList, unsuitable } from "@/lib/cyber-art";
import { ArtLine } from "@/lib/cyber-art-schema";
import { checkSelection, encodeRef, getArtConfig, listDesigns } from "@/lib/services/cyber-art";

type R = { ok: boolean; msg: string } | null;

const Contact = z.object({
  name: z.string().min(1).max(120),
  email: z.string().email(),
  phone: z.string().max(40).optional(),
  note: z.string().max(1000).optional(),
  website: z.string().max(0).optional(), // honeypot
});

/** X-Large or a size that doesn't fit: nothing is paid until the owner approves a price. */
export async function requestArtQuote(_: R, fd: FormData): Promise<R> {
  const who = Contact.safeParse(Object.fromEntries(fd));
  if (!who.success) return { ok: false, msg: "Please add your name and a valid email." };
  let raw: unknown;
  try { raw = JSON.parse(String(fd.get("selection"))); } catch { return { ok: false, msg: "Please choose your artwork again." }; }
  const sel = ArtLine.safeParse(raw);
  const ok = sel.success ? checkSelection(sel.data, await listDesigns()) : null;
  if (!sel.success || !ok) return { ok: false, msg: "Please choose a design, size, garment and at least one placement." };
  const a = { ...sel.data, places: ok.places, quote: undefined };
  const cfg = await getArtConfig();
  const bad = unsuitable(cfg.limits, a.garment, a.size, a.places);
  const subject = `Art quote: ${ok.design.code} · ${SIZE_NAMES[a.size]} · ${GARMENTS[a.garment].name}`;
  const message = [
    `Design: ${ok.design.code} ${ok.design.name}`,
    `Size / garment: ${SIZE_NAMES[a.size]} / ${GARMENTS[a.garment].name}`,
    `Placements (${a.places.length}): ${placeList(a.garment, a.places)}`,
    bad.length ? `Check the fit: ${bad.map((p) => `${p.n} ${p.label}`).join(", ")}` : "",
    who.data.note ? `Customer note: ${who.data.note}` : "",
    "",
    encodeRef(a),
  ].filter((l, i) => l || i === 5).join("\n");
  await db.inquiry.create({ data: { kind: "custom", name: who.data.name, email: who.data.email.toLowerCase(), phone: who.data.phone || null, subject, message } });
  await db.alert.create({ data: { type: "inquiry", severity: "warning", message: `Artwork quote requested by ${who.data.name}`, link: "/admin/website/custom-art" } });
  return { ok: true, msg: "Request sent. We'll review it and email you a price with a payment link. Nothing has been charged." };
}
