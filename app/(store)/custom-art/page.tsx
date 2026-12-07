import type { Metadata } from "next";
import Link from "next/link";
import { ArtConfigurator } from "@/components/store/ArtConfigurator";
import { GARMENT_KEYS, SIZE_KEYS, type ArtSize, type Garment } from "@/lib/cyber-art";
import { getActiveCurrency } from "@/lib/currency";
import { convertMinor } from "@/lib/money";
import { getSettings } from "@/lib/settings";
import { getArtConfig, listDesigns } from "@/lib/services/cyber-art";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Hand-Painted Cybersigilism Art on Your Clothing",
  description: "Pick a cybersigilism design, choose the size and placement, and we hand-paint it on your own T-shirt, hoodie, shirt or pants. See your price before you pay.",
  alternates: { canonical: "/custom-art" },
};

export default async function CustomArtPage({ searchParams }: { searchParams: Promise<{ design?: string; upload?: string }> }) {
  const [{ design, upload }, designs, config, { cur, base }] = await Promise.all([searchParams, listDesigns(), getArtConfig(), getActiveCurrency()]);
  const prices = Object.fromEntries(SIZE_KEYS.map((k) => {
    const p = config.sizes[k].price;
    return [k, p === null ? null : Number(convertMinor(BigInt(p), base, cur, "price"))];
  })) as Record<ArtSize, number | null>;
  const { tax } = await getSettings();
  const garmentPrices = Object.fromEntries(GARMENT_KEYS.map((g) => {
    const p = config.garmentPrices[g];
    return [g, p === null ? null : Number(convertMinor(BigInt(p), base, cur, "price"))];
  })) as Record<Garment, number | null>;
  const tee = Boolean(upload);
  return (
    <div className="mx-auto max-w-[1280px] px-4 py-10 md:px-6">
      {tee ? (
        <>
          <nav className="mb-3 text-xs text-ink3" aria-label="Breadcrumb"><Link href="/" className="hover:text-ink">Home</Link> / <Link href="/c/custom-t-shirts" className="hover:text-ink">Custom T-Shirts</Link> / <span>Your picture on a garment</span></nav>
          <h1 className="text-center font-display text-[32px] font-bold leading-tight md:text-[40px]">Put your picture on a garment</h1>
          <p className="mx-auto mb-8 mt-3 max-w-2xl text-center text-ink2">Upload your picture, choose the size, garment and placement, then see your price. Bring your own garment or let us supply one.</p>
        </>
      ) : (
        <>
          <nav className="mb-3 text-xs text-ink3" aria-label="Breadcrumb"><Link href="/" className="hover:text-ink">Home</Link> / <Link href="/c/cybersigilism-art" className="hover:text-ink">Cybersigilism Art</Link> / <span>Order hand-painted art</span></nav>
          <h1 className="text-center font-display text-[32px] font-bold leading-tight md:text-[40px]">Hand-painted art on your clothing</h1>
          <p className="mx-auto mb-8 mt-3 max-w-2xl text-center text-ink2">Six steps: design, size, garment and placement, then see your price. Bring your own garment or let us supply one, and we paint it by hand.</p>
        </>
      )}
      <ArtConfigurator garmentPrices={garmentPrices} tax={{ ratePct: tax.ratePct, inclusive: tax.inclusive, label: tax.label, us: { enabled: tax.usSalesTax.enabled, label: tax.usSalesTax.label, rates: tax.usSalesTax.rates } }} key={`${design ?? ""}${upload ?? ""}`} initialMode={upload ? "upload" : "design"} designs={designs} config={config} prices={prices} currency={{ code: cur.code, exponent: cur.exponent }} initialDesign={design} />
    </div>
  );
}
