"use server";
import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import { requirePermission } from "@/lib/auth";
import { GARMENTS, GARMENT_KEYS, SIZE_KEYS, SIZE_NAMES, maxSizeFor, type ArtConfig, type ArtSize } from "@/lib/cyber-art";
import { db } from "@/lib/db";
import { formatMoney, parseMajor } from "@/lib/money";
import { sendQuoteReadyEmail } from "@/lib/email";
import { checkSelection, decodeRef, getArtConfig, listDesigns, saveArtConfig, signQuote } from "@/lib/services/cyber-art";
import { getCurrencies } from "@/lib/settings";

type R = { ok: boolean; msg: string } | null;

const done = () => {
  revalidatePath("/", "layout");
  revalidatePath("/admin/website/custom-art");
};

export async function saveArtPrices(_: R, fd: FormData): Promise<R> {
  const staff = await requirePermission("pricing.edit");
  const { base } = await getCurrencies();
  const old = await getArtConfig();
  const sizes = {} as ArtConfig["sizes"];
  for (const k of SIZE_KEYS) {
    const typed = String(fd.get(`price_${k}`) ?? "").trim();
    if (typed && !/^\d+([.,]\d+)?$/.test(typed)) return { ok: false, msg: `${SIZE_NAMES[k]}: type a number, or leave it empty for “custom quote”.` };
    const price = typed ? Number(parseMajor(typed.replace(",", "."), base.exponent)) : null;
    if (price !== null && price <= 0) return { ok: false, msg: `${SIZE_NAMES[k]}: the price must be more than zero.` };
    sizes[k] = { price, guide: String(fd.get(`guide_${k}`) ?? "").replace(/[<>]/g, "").trim().slice(0, 60) || old.sizes[k].guide };
  }
  const garmentPrices = {} as ArtConfig["garmentPrices"];
  for (const g of GARMENT_KEYS) {
    const typed = String(fd.get(`garment_${g}`) ?? "").trim();
    if (typed && !/^\d+([.,]\d+)?$/.test(typed)) return { ok: false, msg: `${GARMENTS[g].name} (we supply): type a number, or leave it empty for “quote”.` };
    garmentPrices[g] = typed ? Number(parseMajor(typed.replace(",", "."), base.exponent)) : null;
  }
  const garmentNote = String(fd.get("garmentNote") ?? "").replace(/[<>]/g, "").trim().slice(0, 400);
  const next = { ...old, sizes, garmentPrices, garmentNote: garmentNote || old.garmentNote };
  await saveArtConfig(next);
  await audit(staff.id, "art.prices", "Setting", "cyberArt", old, next);
  done();
  return { ok: true, msg: "Saved. The shop shows the new prices now." };
}

export async function saveArtLimits(_: R, fd: FormData): Promise<R> {
  const staff = await requirePermission("content.edit");
  const old = await getArtConfig();
  const limits: ArtConfig["limits"] = {};
  for (const g of GARMENT_KEYS) {
    for (const p of GARMENTS[g].places.filter((x) => !x.zone)) {
      const v = String(fd.get(`max_${g}_${p.n}`) ?? "") as ArtSize;
      if (SIZE_KEYS.includes(v) && v !== maxSizeFor({}, g, p)) limits[`${g}:${p.n}`] = v;
    }
  }
  await saveArtConfig({ ...old, limits });
  await audit(staff.id, "art.limits", "Setting", "cyberArt", old.limits, limits);
  done();
  return { ok: true, msg: "Fit limits saved." };
}

/** Approve a quote request at a total price and make the customer's payment link. */
export async function approveArtQuote(_: R, fd: FormData): Promise<R> {
  const staff = await requirePermission("pricing.edit");
  const inquiry = await db.inquiry.findUnique({ where: { id: String(fd.get("id")) } });
  const ref = inquiry ? decodeRef(inquiry.message) : null;
  const ok = ref ? checkSelection(ref, await listDesigns()) : null;
  if (!inquiry || !ref || !ok) return { ok: false, msg: "This design is no longer in the shop, so a link can't be made." };
  const { base } = await getCurrencies();
  const total = Number(parseMajor(String(fd.get("total") ?? "").replace(/[^\d.]/g, ""), base.exponent));
  if (!(total > 0)) return { ok: false, msg: "Type the total price for this artwork." };
  const token = signQuote({ id: inquiry.id.slice(-10), designId: ref.designId, size: ref.size, garment: ref.garment, places: ok.places, supply: ref.supply, color: ref.color, upload: ref.upload, total, exp: Date.now() + 30 * 86400_000 });
  const link = `${(process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "")}/custom-art/quote?t=${token}`;
  await db.inquiry.update({ where: { id: inquiry.id }, data: { status: "in_progress", notes: link } });
  await audit(staff.id, "art.quote", "Inquiry", inquiry.id, null, { total });
  const exp = new Date(Date.now() + 30 * 86400_000).toLocaleDateString("en-US", { dateStyle: "long" });
  await sendQuoteReadyEmail({
    name: inquiry.name, email: inquiry.email, link, validUntil: exp, total: formatMoney(BigInt(total), base.code, base.exponent),
    details: inquiry.message.split("Request ref:")[0].trim(),
  });
  done();
  return { ok: true, msg: "Payment link created and emailed to the customer. It works for 30 days." };
}
