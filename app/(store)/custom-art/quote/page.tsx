import type { Metadata } from "next";
import Link from "next/link";
import { ArtQuoteAccept } from "@/components/store/ArtQuoteAccept";
import { GARMENTS, SIZE_NAMES, placeList, supplyText } from "@/lib/cyber-art";
import { getActiveCurrency } from "@/lib/currency";
import { convertMinor, formatMoney } from "@/lib/money";
import { checkSelection, listDesigns, quoteUsed, readQuote } from "@/lib/services/cyber-art";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your artwork quote", robots: { index: false, follow: false } };

export default async function ArtQuotePage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const t = (await searchParams).t;
  const q = readQuote(t);
  const ok = q ? checkSelection(q, await listDesigns()) : null;
  const used = q ? await quoteUsed(q.id) : false;
  const { cur, base } = await getActiveCurrency();
  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <h1 className="mb-6 text-center font-display text-[32px] font-bold">Your artwork quote</h1>
      {!q || !ok || used ? (
        <div className="space-y-4 text-center">
          <p className="text-ink2">{used ? "This quote has already been used for an order." : "This quote link isn't valid any more. Contact us and we'll send a new one."}</p>
          <Link href="/contact" className="btn btn-primary">Contact us</Link>
        </div>
      ) : (
        <div className="space-y-4 rounded-2xl bg-s1 p-6">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-ink2">Design</dt><dd className="text-right font-semibold">{ok.design.code} · {ok.design.name}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-ink2">Artwork size / garment</dt><dd className="text-right font-semibold">{SIZE_NAMES[q.size]} / {GARMENTS[q.garment].name} ({supplyText(q)})</dd></div>
            <div><dt className="text-ink2">Placements</dt><dd className="mt-1 font-semibold">{placeList(q.garment, ok.places)}</dd></div>
          </dl>
          <div className="flex items-baseline justify-between border-t border-line pt-3"><span className="font-bold">Approved artwork total</span><span className="text-xl font-bold text-goldink">{formatMoney(convertMinor(BigInt(q.total), base, cur, "price"), cur.code, cur.exponent)}</span></div>
          <p className="text-xs text-ink3">For one garment{q.supply === "studio" ? ", which we supply" : ", which you supply"}. Tax and shipping, if any, are shown at checkout. Valid until {new Date(q.exp).toLocaleDateString("en-US", { dateStyle: "long" })}.</p>
          <ArtQuoteAccept selection={{ designId: q.designId, size: q.size, garment: q.garment, places: ok.places, supply: q.supply, color: q.color, upload: q.upload, quote: t }} />
        </div>
      )}
    </div>
  );
}
