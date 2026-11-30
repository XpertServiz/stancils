import type { Metadata } from "next";
import Link from "next/link";
import { ArtConfigurator } from "@/components/store/ArtConfigurator";
import { SIZE_KEYS, type ArtSize } from "@/lib/cyber-art";
import { getActiveCurrency } from "@/lib/currency";
import { convertMinor } from "@/lib/money";
import { getArtConfig, listDesigns } from "@/lib/services/cyber-art";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Hand-Painted Cybersigilism Art on Your Clothing",
  description: "Pick a cybersigilism design, choose the size and placement, and we hand-paint it on your own T-shirt, hoodie, shirt or pants. See your price before you pay.",
  alternates: { canonical: "/custom-art" },
};

export default async function CustomArtPage({ searchParams }: { searchParams: Promise<{ design?: string }> }) {
  const [{ design }, designs, config, { cur, base }] = await Promise.all([searchParams, listDesigns(), getArtConfig(), getActiveCurrency()]);
  const prices = Object.fromEntries(SIZE_KEYS.map((k) => {
    const p = config.sizes[k].price;
    return [k, p === null ? null : Number(convertMinor(BigInt(p), base, cur, "price"))];
  })) as Record<ArtSize, number | null>;
  return (
    <div className="mx-auto max-w-[1280px] px-4 py-10 md:px-6">
      <nav className="mb-3 text-xs text-ink3" aria-label="Breadcrumb"><Link href="/" className="hover:text-ink">Home</Link> / <Link href="/c/cybersigilism-art" className="hover:text-ink">Cybersigilism Art</Link> / <span>Order hand-painted art</span></nav>
      <h1 className="text-center font-display text-[32px] font-bold leading-tight md:text-[40px]">Hand-painted art on your clothing</h1>
      <p className="mx-auto mb-8 mt-3 max-w-2xl text-center text-ink2">Six steps: design, size, garment and placement, then see your price. You supply the garment and we paint it by hand.</p>
      <ArtConfigurator key={design ?? ""} designs={designs} config={config} prices={prices} currency={{ code: cur.code, exponent: cur.exponent }} initialDesign={design} />
    </div>
  );
}
