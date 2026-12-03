import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Star } from "lucide-react";
import { db } from "@/lib/db";
import { getActiveCurrency, getCountry, getUnits } from "@/lib/currency";
import { variantPrice } from "@/lib/services/pricing";
import { cardInclude, SHOWN, toCard } from "@/lib/catalog";
import { isArtCollection } from "@/lib/cyber-art";
import { getArtConfig } from "@/lib/services/cyber-art";
import { convertMinor, formatMoney } from "@/lib/money";
import { getSettings } from "@/lib/settings";
import { getLiveSales, saleCovers } from "@/lib/sales";
import { DesignArt } from "@/components/DesignArt";
import { Markdown } from "@/components/Markdown";
import { ProductBuy, type BuyVariant } from "@/components/store/ProductBuy";
import { ProductGallery } from "@/components/store/ProductGallery";
import { RepeatCalculator } from "@/components/store/RepeatCalculator";
import { ProductGrid } from "@/components/store/ProductCard";
import { ReviewForm } from "@/components/store/ReviewForm";

type P = { params: Promise<{ slug: string }> };

const load = (slug: string) =>
  db.product.findUnique({
    where: { slug },
    include: {
      variants: { where: { active: true }, include: { prices: true, material: true }, orderBy: { sort: "asc" } },
      collections: { include: { collection: true } },
      images: { orderBy: { sort: "asc" } },
      reviews: { where: { status: "published" }, orderBy: { createdAt: "desc" }, take: 20 },
    },
  });

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const p = await load((await params).slug);
  if (!p) return {};
  const img = p.images[0]?.url;
  const art = p.collections.some((c) => isArtCollection(c.collection));
  return {
    title: p.seoTitle?.replace(/ \| .*$/, "") ?? p.name,
    description: art ? `${p.name}: cybersigilism artwork hand-painted on your own T-shirt, hoodie, shirt or pants. Choose size and placement and see your price.`.slice(0, 160) : p.seoDesc ?? `${p.name}${p.collections[0] ? ` — ${p.collections[0].collection.name}` : ""}. ${p.shortDesc ? `${p.shortDesc.replace(/\s+/g, " ").slice(0, 90)}. ` : ""}Choose your size. Made to order, shipped from Stencil and Gift Studio.`.slice(0, 160),
    alternates: { canonical: `/p/${p.slug}` },
    openGraph: { title: p.name, description: p.shortDesc ?? undefined, images: [img ?? `/og/${p.slug}`] },
    robots: p.status === "ACTIVE" ? undefined : { index: false },
  };
}

export default async function ProductPage({ params }: P) {
  const { slug } = await params;
  const p = await load(slug);
  if (!p || p.status === "ARCHIVED") {
    const r = await db.redirect.findUnique({ where: { from: `/p/${slug}` } });
    if (r) return <meta httpEquiv="refresh" content={`0;url=${r.to}`} />;
    notFound();
  }
  const [{ cur, base }, units, country, settings, sales] = await Promise.all([getActiveCurrency(), getUnits(), getCountry(), getSettings(), getLiveSales()]);
  const tracked = p.type === "STOCK_PHYSICAL" || p.type === "TOOL";
  const colNames = p.collections.map((c) => c.collection.name);
  const onSale = sales.some((s) => saleCovers(s, colNames));
  const isArt = p.collections.some((c) => isArtCollection(c.collection));
  // DECISION: products in a Custom T-Shirts collection are ordered with the artwork steps and the customer's own picture.
  const isTee = !isArt && p.collections.some((c) => /t-?shirt|tee/i.test(`${c.collection.slug} ${c.collection.name}`));
  const teeConfig = isTee ? await getArtConfig() : null;
  const teePrices = teeConfig ? Object.entries(teeConfig.sizes).flatMap(([k, s]) => (s.price === null || k === "XL" ? [] : [s.price])) : [];
  const artFromTee = teePrices.length ? BigInt(Math.min(...teePrices)) : null;
  const artConfig = isArt ? await getArtConfig() : null;
  const artPrices = artConfig ? Object.values(artConfig.sizes).flatMap((s) => (s.price === null ? [] : [s.price])) : [];
  const artFrom = artPrices.length ? BigInt(Math.min(...artPrices)) : null;
  const variants: BuyVariant[] = p.variants.map((v) => {
    const { price, compareAt } = variantPrice(v, cur, base);
    const available = v.isDigital || !tracked ? null : Math.max(0, v.onHand - v.reserved);
    return {
      id: v.id, name: v.name, isDigital: v.isDigital, widthMm: v.widthMm, heightMm: v.heightMm, material: v.material?.name ?? null,
      price: formatMoney(price, cur.code, cur.exponent), compareAt: compareAt && compareAt > price ? formatMoney(compareAt, cur.code, cur.exponent) : null,
      available,
      stockLabel: v.isDigital ? "Instant download after payment" : !tracked ? "Made to order · cut and shipped in 2–3 business days" : available === 0 ? "Sold out" : available! <= 5 ? `Only ${available} left · ships in 24h` : "In stock · ships within 24h",
    };
  });
  const zones = await db.shippingZone.findMany({ include: { rates: { where: { active: true }, orderBy: { priceBase: "asc" } } } });
  const zone = zones.find((z) => z.countries.includes(country)) ?? zones.find((z) => z.countries.includes("*"));
  const fastest = zone?.rates.reduce((a, r) => (r.minDays < a.minDays ? r : a), zone.rates[0]);
  const related = await db.product.findMany({
    where: { ...SHOWN, id: { not: p.id }, collections: { some: { collectionId: { in: p.collections.map((c) => c.collectionId) } } } },
    include: cardInclude, orderBy: { salesCount: "desc" }, take: 4,
  });
  const isWall = p.collections.some((c) => ["wall", "floor-tile", "wall-and-canvas-stencils"].includes(c.collection.slug)) && p.repeatWmm;
  const site = (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "");
  const abs = (u: string) => (/^https?:\/\//.test(u) ? u : `${site}${u}`);
  const baseVariant = p.variants.find((v) => !v.isDigital) ?? p.variants[0];
  const ld = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    description: p.shortDesc ?? p.description?.slice(0, 300),
    sku: baseVariant?.sku,
    image: p.images.length ? p.images.map((i) => abs(i.url)) : [`${site}/og/${p.slug}`],
    brand: { "@type": "Brand", name: settings.business.name },
    ...(p.ratingCount > 0 ? { aggregateRating: { "@type": "AggregateRating", ratingValue: p.ratingAvg.toFixed(1), reviewCount: p.ratingCount } } : {}),
    offers: isArt ? (artFrom === null ? undefined : { "@type": "Offer", priceCurrency: base.code, price: (Number(artFrom) / 10 ** base.exponent).toFixed(base.exponent), availability: "https://schema.org/InStock", url: `${site}/p/${p.slug}`, seller: { "@type": "Organization", name: settings.business.name } }) : p.variants.map((v) => ({
      "@type": "Offer",
      sku: v.sku,
      priceCurrency: base.code,
      price: (Number(v.basePrice) / 10 ** base.exponent).toFixed(base.exponent),
      availability: v.isDigital || !tracked || v.onHand - v.reserved > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: `${site}/p/${p.slug}`,
      itemCondition: "https://schema.org/NewCondition",
      priceValidUntil: new Date(Date.now() + 365 * 864e5).toISOString().slice(0, 10),
      seller: { "@type": "Organization", name: settings.business.name },
    })),
  };
  const first = p.collections[0]?.collection;
  const crumbs = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: site || "/" }, ...(first ? [{ "@type": "ListItem", position: 2, name: first.name, item: `${site}/c/${first.slug}` }] : []), { "@type": "ListItem", position: first ? 3 : 2, name: p.name }] };
  const tab = "border-t border-line py-4";

  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-24 pt-8 md:px-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(crumbs).replace(/</g, "\\u003c") }} />
      <nav className="mb-5 text-xs text-ink3" aria-label="Breadcrumb">
        <Link href="/" className="hover:text-ink">Home</Link>
        {first && <> / <Link href={`/c/${first.slug}`} className="hover:text-ink">{first.name}</Link></>}
        {" "}/ <span>{p.name}</span>
      </nav>
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.05fr_1fr] lg:gap-12 [&>*]:min-w-0">
        <ProductGallery
          name={p.name}
          images={p.images.map((i) => ({ url: i.url, alt: i.alt ?? p.name }))}
          fallback={p.designSvg ? <DesignArt svg={p.designSvg} colors={p.layerColors} uid={`pd${p.id}`} title={p.name} className="h-full w-full p-10 text-accent" /> : <span className="diag absolute inset-0 grid place-items-center font-semibold text-ink3">Photo coming soon</span>}
        />
        <div className="space-y-5">
          <div>
            {first && <span className="mb-1 block text-xs uppercase tracking-[.1em] text-goldink">{first.name}</span>}
            <h1 className="font-display text-[34px] font-bold leading-[1.05] md:text-[40px]">{p.name}</h1>
            {p.ratingCount > 0 && <a href="#reviews" className="mt-2 flex items-center gap-1 text-sm text-ink2"><Star size={14} className="fill-mustard text-mustard" />{p.ratingAvg.toFixed(1)} · {p.ratingCount} reviews</a>}
          </div>
          {isTee ? (
            <div className="space-y-3 rounded-[10px] border border-line bg-s1 p-5">
              {artFromTee !== null && <p className="text-2xl font-bold text-goldink">from {formatMoney(convertMinor(artFromTee, base, cur, "price"), cur.code, cur.exponent)} <span className="text-sm font-normal text-ink2">per placement</span></p>}
              <p className="text-sm text-ink2">Upload your own high-resolution picture, then choose the artwork size, your garment (yours or ours, in Black, White, Blue or Red) and where it goes.</p>
              <Link href="/custom-art?upload=1" className="btn btn-primary w-full">Upload your picture and customize</Link>
            </div>
          ) : isArt ? (
            <div className="space-y-3 rounded-[10px] border border-line bg-s1 p-5">
              {artFrom !== null && <p className="text-2xl font-bold text-goldink">from {formatMoney(convertMinor(artFrom, base, cur, "price"), cur.code, cur.exponent)} <span className="text-sm font-normal text-ink2">per placement</span></p>}
              <p className="text-sm text-ink2">Hand-painted, not printed, on clothing you supply. Choose the artwork size, your garment and where it goes.</p>
              <Link href={`/custom-art?design=${p.slug}`} className="btn btn-primary w-full">Customize this design</Link>
            </div>
          ) : (
            <ProductBuy name={p.name} variants={variants} units={units} whatsapp={settings.business.whatsapp} sale={onSale} />
          )}
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-ink2">
            <span className="text-mint">✓</span>
            <span>{fastest ? `Delivery to ${country}: ${fastest.minDays}–${fastest.maxDays} days` : "Ships worldwide"}</span>
          </p>
          <div className="text-sm">
            <details open className={tab}><summary className="cursor-pointer font-bold">Description</summary><div className="mt-3">{p.description ? <Markdown text={p.description} /> : <p className="text-ink2">{isArt ? "A cybersigilism design, painted by hand on your clothing." : "Reusable stencil, cut from durable material for crisp, repeatable results."}</p>}</div></details>
            {isArt ? (
              <details className={`${tab} border-b`}><summary className="cursor-pointer font-bold">Your garment &amp; shipping</summary><p className="mt-3 text-ink2">{artConfig!.garmentNote} Shipping, if any, is shown at checkout. See <Link href="/legal/shipping" className="text-accent underline">shipping details</Link>.</p></details>
            ) : (
              <>
                <details className={tab}><summary className="cursor-pointer font-bold">Material &amp; Care</summary><p className="mt-3 text-ink2">Cut from flexible reusable mylar. After use, wipe gently with a damp cloth, dry flat and store without bending. Do not soak or scrub.</p></details>
                <details className={`${tab} border-b`}><summary className="cursor-pointer font-bold">Shipping &amp; Returns</summary><p className="mt-3 text-ink2">Shipping is calculated at checkout. Unused items can be returned within 30 days. If your stencil arrives damaged, we will replace it free. See <Link href="/legal/shipping" className="text-accent underline">shipping details</Link>.</p></details>
              </>
            )}
          </div>
        </div>
      </div>

      {isWall && <div className="mt-12"><RepeatCalculator repeatWmm={p.repeatWmm!} repeatHmm={p.repeatHmm ?? p.repeatWmm!} units={units} /></div>}

      <section id="reviews" className="mt-16">
        <h2 className="mb-6 text-2xl font-bold">Customer reviews {p.ratingCount > 0 && <span className="text-ink3">({p.ratingCount})</span>}</h2>
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.4fr_1fr] [&>*]:min-w-0">
          <div className="space-y-4">
            {p.reviews.length === 0 && <p className="text-ink2">No reviews yet — be the first to share your project.</p>}
            {p.reviews.map((r) => (
              <article key={r.id} className="rounded-[10px] border border-line p-5">
                <div className="mb-1 flex gap-0.5">{Array.from({ length: 5 }, (_, i) => <Star key={i} size={14} className={i < r.rating ? "fill-mustard text-mustard" : "text-line"} />)}</div>
                {r.title && <p className="font-semibold">{r.title}</p>}
                <p className="text-sm text-ink2">{r.body}</p>
                <p className="mt-2 text-xs text-ink3">{r.name} · {r.createdAt.toLocaleDateString("en-GB")} {r.verified && <span className="badge badge-mint ml-1">Verified purchase</span>}</p>
                {r.reply && <p className="mt-3 rounded-lg bg-s1 p-3 text-xs text-ink2"><b>Reply:</b> {r.reply}</p>}
              </article>
            ))}
          </div>
          <ReviewForm productId={p.id} />
        </div>
      </section>

      {related.length > 0 && (
        <section className="mt-16">
          <h2 className="mb-6 text-center font-display text-[28px] font-bold">You may also like</h2>
          <ProductGrid cards={related.map((r) => toCard(r, cur, base))} />
        </section>
      )}
    </div>
  );
}
