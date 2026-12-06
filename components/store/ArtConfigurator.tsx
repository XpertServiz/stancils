"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { requestArtQuote, uploadArtwork } from "@/app/actions/custom-art";
import { compressImage } from "@/components/admin/compress";
import { GARMENTS, GARMENT_COLORS, GARMENT_KEYS, SIZE_KEYS, SIZE_NAMES, UPLOAD_ID, UPLOAD_MIN_PX, needsQuote, placesFor, unsuitable, type ArtConfig, type ArtSize, type Garment, type GarmentColor, type Supply } from "@/lib/cyber-art";
import { formatMoney } from "@/lib/money";
import { thumb } from "@/lib/img";
import { useCart } from "./CartContext";
import { GarmentMap } from "./GarmentMap";

type Design = { id: string; slug: string; name: string; code: string; image: string | null };

function Step({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line p-4 sm:p-5" aria-labelledby={`step-${n}`}>
      <h2 id={`step-${n}`} className="flex items-center gap-3 font-display text-[24px] font-bold leading-tight">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-stone font-sans text-sm text-mustard">{n}</span>
        {title}
      </h2>
      {hint && <p className="mt-1 text-sm text-ink2">{hint}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

const dn = (n: number) => (n > 99 ? n - 100 : n);
const pick = (on: boolean) => `rounded-xl border-2 p-3 text-left transition ${on ? "border-stone bg-mustard/15" : "border-line hover:border-ink3"}`;

export function ArtConfigurator({ designs, config, prices, garmentPrices, currency, tax, initialDesign, initialMode = "design" }: {
  designs: Design[];
  config: ArtConfig;
  /** price per placement in the shopper's currency (minor units); null = custom quote */
  prices: Record<ArtSize, number | null>;
  /** price of a garment we supply, shopper's currency; null = quote */
  garmentPrices: Record<Garment, number | null>;
  /** shop tax settings */
  tax: { ratePct: number; inclusive: boolean; label: string };
  currency: { code: string; exponent: number };
  initialDesign?: string;
  initialMode?: "design" | "upload";
}) {
  const { add } = useCart();
  const [designId, setDesignId] = useState(designs.find((d) => d.slug === initialDesign)?.id ?? "");
  const [size, setSize] = useState<ArtSize | "">("");
  const [garment, setGarment] = useState<Garment | "">("");
  const [places, setPlaces] = useState<number[]>([]);
  const [supply, setSupply] = useState<Supply | "">("");
  const [color, setColor] = useState<GarmentColor | "">("");
  const [mode, setMode] = useState<"design" | "upload">(initialMode);
  const [upload, setUpload] = useState<{ url: string; name: string } | null>(null);
  const [rights, setRights] = useState(false);
  const [uploadMsg, setUploadMsg] = useState("");
  const [uploading, setUploading] = useState(false);
  const [search, setSearch] = useState("");
  const [added, setAdded] = useState(false);
  const [quoteState, sendQuote, sending] = useActionState(requestArtQuote, null);

  const money = (m: number) => formatMoney(m, currency.code, currency.exponent);
  const chosenFromShop = mode === "design" && Boolean(designs.find((d) => d.slug === initialDesign));
  const design = mode === "upload" ? (upload ? { id: UPLOAD_ID, slug: "", name: "Your own artwork", code: "UPLOAD", image: upload.url } : undefined) : designs.find((d) => d.id === designId);
  const q = search.trim().toLowerCase();
  const shown = q ? designs.filter((d) => `${d.code} ${d.name}`.toLowerCase().includes(q)) : designs;
  const flagged = garment && size ? unsuitable(config.limits, garment, size, places) : [];
  const complete = Boolean(design && size && garment && places.length);
  const supplied = supply === "self" || (supply === "studio" && Boolean(color));
  const quoteNeeded = complete && supplied && needsQuote(config, garment as Garment, size as ArtSize, places, supply as Supply);
  const unit = size ? prices[size] : null;
  const fee = supply === "studio" && garment ? garmentPrices[garment] : 0;
  const total = unit !== null && places.length && fee !== null ? unit * places.length + fee : null;
  const missing = !design ? (mode === "upload" ? "your picture" : "a design") : !size ? "an artwork size" : !garment ? "a garment" : !supply ? "who supplies the garment" : supply === "studio" && !color ? "a garment colour" : !places.length ? "at least one placement" : "";
  const ready = complete && supplied;
  const selection = { designId: mode === "upload" ? UPLOAD_ID : designId, size, garment, places, supply, color: supply === "studio" ? color : undefined, upload: mode === "upload" ? upload?.url : undefined };

  const taxAmt = total === null ? 0 : tax.ratePct <= 0 ? 0 : tax.inclusive ? Math.round(total - total / (1 + tax.ratePct / 100)) : Math.round((total * tax.ratePct) / 100);
  const grand = total === null ? 0 : tax.inclusive ? total : total + taxAmt;
  const touch = () => setAdded(false);
  const chooseSize = (k: ArtSize) => {
    touch(); setSize(k);
    // Small/Medium use numbered spots; Large/X-Large use the big zones, so drop picks that no longer apply
    if (garment) { const ok = new Set(placesFor(garment, k).map((p) => p.n)); setPlaces((p) => p.filter((n) => ok.has(n))); }
  };
  const onFile = async (f: File | undefined) => {
    setUploadMsg(""); setUpload(null); touch();
    if (!f) return;
    if (!rights) { setUploadMsg("Please confirm you own or may use this artwork first."); return; }
    setUploading(true);
    try {
      const bmp = await createImageBitmap(f).catch(() => null);
      if (!bmp) { setUploadMsg("We couldn't read that picture. Try a PNG or JPG."); return; }
      const px = Math.max(bmp.width, bmp.height);
      if (px < UPLOAD_MIN_PX) { setUploadMsg(`That picture is too small (${px} px). Please upload a high-resolution picture, at least ${UPLOAD_MIN_PX} px on its longest side.`); return; }
      const small = await compressImage(f, 3600, 0.92);
      const fd = new FormData();
      fd.set("file", small); fd.set("rights", "yes"); fd.set("px", String(px));
      const r = await uploadArtwork(fd);
      if (!r.ok || !r.url) { setUploadMsg(r.msg); return; }
      setUpload({ url: r.url, name: f.name });
    } finally { setUploading(false); }
  };
  const toggle = (n: number) => { touch(); setPlaces((p) => (p.includes(n) ? p.filter((x) => x !== n) : [...p, n].sort((a, b) => a - b))); };
  // placement numbers mean different spots on each garment, so a new garment starts empty
  const chooseGarment = (g: Garment) => { touch(); if (g !== garment) setPlaces([]); setGarment(g); };
  const label = (n: number) => (garment ? GARMENTS[garment].places.find((p) => p.n === n)?.label : "");
  const chooseSupply = (v: Supply) => { touch(); setSupply((c) => (c === v ? "" : v)); if (v === "self") setColor(""); };

  const addLine = () => {
    if (!ready || quoteNeeded) return;
    add({ art: { ...selection, size: size as ArtSize, garment: garment as Garment, supply: supply as Supply, color: selection.color || undefined }, qty: 1 });
    setAdded(true);
  };
  const another = () => {
    setDesignId(""); setSize(""); setGarment(""); setPlaces([]); setSupply(""); setColor(""); setUpload(null); setRights(false); setMode("design"); setAdded(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.7fr_1fr] [&>*]:min-w-0">
      <div className="space-y-5">
        <Step n={1} title={mode === "upload" ? "Upload your picture" : "Select artwork design"} hint={mode === "upload" ? "Send a high-resolution picture of the artwork you want painted." : chosenFromShop ? "Your chosen design." : "Choose by picture or design code."}>
          {mode === "upload" && (
            <div className="space-y-3">
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} className="mt-1" /><span>I own this artwork or have the right to use it.</span></label>
              <input type="file" accept="image/png,image/jpeg,image/webp" aria-label="High-resolution picture" disabled={!rights || uploading} onChange={(e) => onFile(e.target.files?.[0])} className="input" />
              <p className="text-xs text-ink3">PNG, JPG or WEBP, at least {UPLOAD_MIN_PX} px on the longest side, under 4 MB. X-Large is not available for your own picture.</p>
              {uploading && <p className="text-sm text-ink2">Uploading…</p>}
              {uploadMsg && <p className="text-sm text-danger" role="alert">{uploadMsg}</p>}
              {upload && (
                <div className="flex items-center gap-3 rounded-xl border border-line p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={upload.url} alt="Your uploaded artwork" className="h-20 w-20 rounded-lg bg-s1 object-contain" />
                  <p className="text-sm"><b className="text-mint">✓ Uploaded</b><br /><span className="text-ink2">{upload.name}</span></p>
                </div>
              )}
            </div>
          )}
          {mode === "design" && !chosenFromShop && designs.length > 6 && <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search code or name, e.g. CS-001" aria-label="Search designs" className="input mb-3" />}
          {mode === "design" && !chosenFromShop && designs.length === 0 && <p className="text-ink2">New designs are on the way. <Link href="/contact" className="underline">Contact us</Link> for a custom piece.</p>}
          {mode === "design" && !chosenFromShop && designs.length > 0 && shown.length === 0 && <p className="text-ink2">No design matches “{search}”.</p>}
          {mode === "design" && chosenFromShop && design && (
            <div className="flex items-center gap-3 rounded-xl border-2 border-stone bg-mustard/15 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {design.image && <img src={thumb(design.image)!} alt={design.name} className="h-20 w-20 rounded-lg bg-s1 object-cover" />}
              <p className="text-sm"><b className="text-goldink">{design.code}</b><br />{design.name}<br /><Link href="/c/cybersigilism-art" className="text-xs underline">Choose a different design</Link></p>
            </div>
          )}
          {mode === "design" && !chosenFromShop && <div className="grid max-h-[520px] grid-cols-2 gap-3 overflow-y-auto p-0.5 sm:grid-cols-3 md:grid-cols-4" role="radiogroup" aria-label="Artwork design">
            {shown.map((d) => (
              <button key={d.id} type="button" role="radio" aria-checked={d.id === designId} onClick={() => { touch(); setDesignId(d.id); }} className={`${pick(d.id === designId)} !p-2`}>
                <span className="block aspect-square overflow-hidden rounded-lg bg-s1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {d.image && <img src={thumb(d.image)!} alt={d.name} loading="lazy" className="h-full w-full object-cover" />}
                </span>
                <span className="mt-1.5 block text-xs font-bold text-goldink">{d.code}</span>
                <span className="line-clamp-1 text-sm">{d.name}</span>
              </button>
            ))}
          </div>}
        </Step>

        <Step n={2} title="Choose artwork size" hint="Measured along the longest side of the artwork. The price is for each placement.">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" role="radiogroup" aria-label="Artwork size">
            {SIZE_KEYS.filter((k) => !(mode === "upload" && k === "XL")).map((k) => (
              <button key={k} type="button" role="radio" aria-checked={size === k} onClick={() => chooseSize(k)} className={pick(size === k)}>
                <b className="block">{SIZE_NAMES[k]}</b>
                <span className="block text-xs text-ink2">{config.sizes[k].guide}</span>
                <span className="mt-1 block text-sm font-semibold text-goldink">{prices[k] === null ? "Custom quote" : `from ${money(prices[k]!)}`}</span>
              </button>
            ))}
          </div>
        </Step>

        <Step n={3} title="Select garment type" hint={config.garmentNote}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" role="radiogroup" aria-label="Garment type">
            {GARMENT_KEYS.map((k) => (
              <button key={k} type="button" role="radio" aria-checked={garment === k} onClick={() => chooseGarment(k)} className={`${pick(garment === k)} text-center font-bold`}>{GARMENTS[k].name}</button>
            ))}
          </div>
          <div className="mt-4 space-y-3 border-t border-line pt-4">
            <p className="text-sm font-semibold">Who supplies the garment?</p>
            <label className="flex cursor-pointer items-start gap-2 text-sm"><input type="checkbox" checked={supply === "self"} onChange={() => chooseSupply("self")} className="mt-1" /><span>I will supply the garment, and I understand its suitability is confirmed before painting starts.</span></label>
            <label className="flex cursor-pointer items-start gap-2 text-sm"><input type="checkbox" checked={supply === "studio"} onChange={() => chooseSupply("studio")} className="mt-1" /><span>You will supply the garment, and I understand its suitability is confirmed before painting starts.</span></label>
            {supply === "studio" && (
              <div role="radiogroup" aria-label="Garment colour" className="flex flex-wrap items-center gap-2 pl-6">
                <span className="text-sm text-ink2">Colour (choose one):</span>
                {GARMENT_COLORS.map((c) => (
                  <button key={c} type="button" role="radio" aria-checked={color === c} onClick={() => { touch(); setColor(c); }} className={`${pick(color === c)} !px-3 !py-1.5 text-sm font-bold`}>{c}</button>
                ))}
              </div>
            )}
          </div>
        </Step>

        <Step n={4} title="Placement views" hint="Right and left mean the wearer’s right and left.">
          {garment && !size && <p className="mb-2 text-sm text-ink2">Choose an artwork size first, because Large and X-Large use the big zones.</p>}
          {garment && size ? <GarmentMap garment={garment} size={size} selected={places} flagged={flagged.map((p) => p.n)} onToggle={toggle} /> : <p className="text-ink2">{garment ? "" : "Choose a garment above to see its front and back."}</p>}
        </Step>

        <Step n={5} title="Select artwork placement(s)" hint={size === "L" || size === "XL" ? "Large and X-Large artwork covers most of the garment, so choose front, back, sides or arms." : "Tap numbers on the drawing, or tick them here. One design and size is used for every placement."}>
          {!garment && <p className="text-ink2">Choose a garment first.</p>}
          {garment && (
            <ul className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
              {placesFor(garment, size).map((p) => (
                <li key={p.n}>
                  <label className="flex cursor-pointer items-center gap-2 py-1 text-sm">
                    <input type="checkbox" checked={places.includes(p.n)} onChange={() => toggle(p.n)} />
                    <b className="w-5 tabular">{dn(p.n)}</b>{p.label}
                  </label>
                </li>
              ))}
            </ul>
          )}
          {flagged.length > 0 && size && (
            <p className="mt-3 rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm" role="alert">
              {SIZE_NAMES[size]} artwork may not fit: <b>{flagged.map((p) => `${dn(p.n)} ${p.label}`).join(", ")}</b>. Choose a smaller size, remove the spot, or send it to us for review.
            </p>
          )}
        </Step>
      </div>

      <aside className="h-fit space-y-4 rounded-2xl bg-s1 p-5 lg:sticky lg:top-24" aria-live="polite">
        <h2 className="flex items-center gap-3 font-display text-[24px] font-bold">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-stone font-sans text-sm text-mustard">6</span>
          Order summary
        </h2>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between gap-3"><dt className="text-ink2">Design</dt><dd className="text-right font-semibold">{design ? `${design.code} · ${design.name}` : "—"}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-ink2">Artwork size / garment</dt><dd className="text-right font-semibold">{size ? SIZE_NAMES[size] : "—"} / {garment ? GARMENTS[garment].name : "—"}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-ink2">Garment</dt><dd className="text-right font-semibold">{supply === "self" ? "You bring it" : supply === "studio" ? `We supply${color ? `: ${color}` : ""}` : "—"}</dd></div>
          <div>
            <dt className="text-ink2">Selected placements</dt>
            <dd className="mt-1 font-semibold">
              {places.length === 0 ? "—" : (
                <ul>{places.map((n) => <li key={n} className="flex justify-between gap-2"><span>{dn(n)} · {label(n)}</span><button type="button" onClick={() => toggle(n)} aria-label={`Remove ${label(n)}`} className="text-ink3 hover:text-danger">✕</button></li>)}</ul>
              )}
            </dd>
          </div>
        </dl>
        <div className="space-y-1.5 border-t border-line pt-3 text-sm">
          <p className="font-bold">Price breakdown</p>
          <div className="flex justify-between gap-3"><span className="text-ink2">Artwork ({places.length} × {unit !== null ? money(unit) : "—"})</span><span className="tabular">{unit !== null && places.length ? money(unit * places.length) : "—"}</span></div>
          {supply === "studio" && garment && <div className="flex justify-between gap-3"><span className="text-ink2">{GARMENTS[garment].name} we supply{color ? ` (${color})` : ""}</span><span className="tabular">{fee === null ? "—" : fee === 0 ? "Included" : money(fee)}</span></div>}
          <div className="flex justify-between gap-3 border-t border-line pt-1.5"><span className="font-semibold">Subtotal</span><span className="font-semibold tabular">{quoteNeeded ? "Quote" : total === null ? "—" : money(total)}</span></div>
          {taxAmt > 0 && <div className="flex justify-between gap-3"><span className="text-ink2">{tax.label} ({tax.ratePct}%){tax.inclusive ? " included" : ""}</span><span className="tabular">{money(taxAmt)}</span></div>}
          <div className="flex items-baseline justify-between gap-3 border-t-2 border-ink pt-2"><span className="font-bold">Total{tax.inclusive || taxAmt === 0 ? "" : ` with ${tax.label}`}</span><span className="text-xl font-bold tabular text-goldink">{quoteNeeded ? "Quote" : total === null ? "—" : money(grand)}</span></div>
        </div>
        <p className="text-xs text-ink3">{supply === "studio" ? "The garment is included in the price." : "The garment is not included."} Shipping and US sales tax (by delivery state) are added at checkout.{initialMode === "upload" ? "" : " All artwork is hand-painted, not printed."}</p>

        {!ready && <p className="text-sm text-ink2">To continue, choose {missing}.</p>}

        {ready && !quoteNeeded && !added && <button type="button" onClick={addLine} className="btn btn-primary w-full">Add to bag</button>}
        {added && (
          <div className="space-y-2">
            <p className="text-sm font-semibold text-mint">✓ Added to your bag.</p>
            <Link href="/checkout" className="btn btn-primary w-full">Proceed to payment</Link>
            <button type="button" onClick={another} className="btn btn-ghost w-full">Add another design or size</button>
          </div>
        )}

        {quoteNeeded && mode === "upload" && <p className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm" role="alert">That size doesn't fit the highlighted placement. Choose a smaller size or remove that placement to continue to checkout.</p>}

        {quoteNeeded && mode !== "upload" && (quoteState?.ok ? (
          <p className="rounded-lg bg-mint/15 p-3 text-sm" role="status">{quoteState.msg}</p>
        ) : (
          <form action={sendQuote} className="space-y-2">
            <p className="text-sm font-semibold">This one needs a quote before payment. Nothing is charged now.</p>
            <input type="hidden" name="selection" value={JSON.stringify(selection)} />
            <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
            <input name="name" required placeholder="Your name" aria-label="Your name" className="input" />
            <input name="email" type="email" required placeholder="Email" aria-label="Email" className="input" />
            <input name="phone" placeholder="Phone (optional)" aria-label="Phone" className="input" />
            <textarea name="note" rows={3} maxLength={1000} placeholder="Anything we should know? (optional)" aria-label="Note" className="textarea" />
            <button className="btn btn-primary w-full" disabled={sending}>{sending ? "Sending…" : "Request a quote"}</button>
            {quoteState && !quoteState.ok && <p className="text-sm text-danger" role="alert">{quoteState.msg}</p>}
          </form>
        ))}
      </aside>
    </div>
  );
}
