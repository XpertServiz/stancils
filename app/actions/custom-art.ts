"use server";
import { z } from "zod";
import { db } from "@/lib/db";
import { GARMENTS, SIZE_NAMES, UPLOAD_MIN_PX, placeList, supplyOf, supplyText, unsuitable } from "@/lib/cyber-art";
import { ArtLine } from "@/lib/cyber-art-schema";
import { saveUpload } from "@/lib/storage";
import { sendQuoteRequestEmails } from "@/lib/email";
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
  const sup = supplyOf(a);
  const bad = unsuitable(cfg.limits, a.garment, a.size, a.places);
  const subject = `Art quote: ${ok.design.code} · ${SIZE_NAMES[a.size]} · ${GARMENTS[a.garment].name}${sup === "studio" ? ` (we supply, ${a.color})` : ""}`;
  const message = [
    `Design: ${ok.design.code} ${ok.design.name}`,
    a.upload ? `Customer picture: ${a.upload}` : "",
    `Size / garment: ${SIZE_NAMES[a.size]} / ${GARMENTS[a.garment].name} (${supplyText(a)})`,
    `Placements (${a.places.length}): ${placeList(a.garment, a.places)}`,
    bad.length ? `Check the fit: ${bad.map((p) => `${p.n} ${p.label}`).join(", ")}` : "",
    who.data.note ? `Customer note: ${who.data.note}` : "",
    "",
    encodeRef(a),
  ].filter((l, i) => l || i === 6).join("\n");
  await db.inquiry.create({ data: { kind: "custom", name: who.data.name, email: who.data.email.toLowerCase(), phone: who.data.phone || null, subject, message } });
  await db.alert.create({ data: { type: "inquiry", severity: "warning", message: `Artwork quote requested by ${who.data.name}`, link: "/admin/website/custom-art" } });
  await sendQuoteRequestEmails({
    name: who.data.name, email: who.data.email, phone: who.data.phone, subject,
    details: message.split("Request ref:")[0].split("Customer note:")[0].trim(), note: who.data.note, pictureUrl: a.upload,
  });
  return { ok: true, msg: "Request sent. We'll review it and email you a price with a payment link. Nothing has been charged." };
}

/** Customer sends their own picture for the artwork steps. High resolution only; no sign-in needed. */
export async function uploadArtwork(fd: FormData): Promise<{ ok: boolean; msg: string; url?: string }> {
  try {
    const file = fd.get("file") as File | null;
    if (!file || file.size === 0) return { ok: false, msg: "Choose a picture to upload." };
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) return { ok: false, msg: "Please upload a PNG, JPG or WEBP picture." };
    // DECISION: the host limits one request to about 4.5 MB, so the browser shrinks very large pictures first (still above the minimum size).
    if (file.size > 4_200_000) return { ok: false, msg: "That picture is too large to send (over 4 MB). Save it as a JPG or PNG under 4 MB and try again." };
    if (String(fd.get("rights")) !== "yes") return { ok: false, msg: "Please confirm you own or may use this artwork." };
    const px = Number(fd.get("px") || 0);
    if (px < UPLOAD_MIN_PX) return { ok: false, msg: `Please upload a high-resolution picture (at least ${UPLOAD_MIN_PX} pixels on its longest side).` };
    return { ok: true, msg: "Picture uploaded.", url: await saveUpload(file) };
  } catch (e) {
    return { ok: false, msg: (e as Error).message };
  }
}
