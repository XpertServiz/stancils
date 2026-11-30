"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { requestArtQuote } from "@/app/actions/custom-art";
import { GARMENTS, GARMENT_KEYS, SIZE_KEYS, SIZE_NAMES, needsQuote, unsuitable, type ArtConfig, type ArtSize, type Garment } from "@/lib/cyber-art";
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

const pick = (on: boolean) => `rounded-xl border-2 p-3 text-left transition ${on ? "border-stone bg-mustard/15" : "border-line hover:border-ink3"}`;

export function ArtConfigurator({ designs, config, prices, currency, initialDesign }: {
  designs: Design[];
  config: ArtConfig;
  /** price per placement in the shopper's currency (minor units); null = custom quote */
  prices: Record<ArtSize, number | null>;
  currency: { code: string; exponent: number };
  initialDesign?: string;
}) {
  const { add } = useCart();
  const [designId, setDesignId] = useState(designs.find((d) => d.slug === initialDesign)?.id ?? "");
  const [size, setSize] = useState<ArtSize | "">("");
  const [garment, setGarment] = useState<Garment | "">("");
  const [places, setPlaces] = useState<number[]>([]);
  const [agree, setAgree] = useState(false);
  const [search, setSearch] = useState("");
  const [added, setAdded] = useState(false);
  const [quoteState, sendQuote, sending] = useActionState(requestArtQuote, null);

  const money = (m: number) => formatMoney(m, currency.code, currency.exponent);
  const design = designs.find((d) => d.id === designId);
  const q = search.trim().toLowerCase();
  const shown = q ? designs.filter((d) => `${d.code} ${d.name}`.toLowerCase().includes(q)) : designs;
  const flagged = garment && size ? unsuitable(config.limits, garment, size, places) : [];
  const complete = Boolean(design && size && garment && places.length);
  const quoteNeeded = complete && needsQuote(config, garment as Garment, size as ArtSize, places);
  const unit = size ? prices[size] : null;
  const total = unit !== null && places.length ? unit * places.length : null;
  const missing = !design ? "a design" : !size ? "an artwork size" : !garment ? "a garment" : !places.length ? "at least one placement" : "";

  const touch = () => setAdded(false);
  const toggle = (n: number) => { touch(); setPlaces((p) => (p.includes(n) ? p.filter((x) => x !== n) : [...p, n].sort((a, b) => a - b))); };
  // placement numbers mean different spots on each garment, so a new garment starts empty
  const chooseGarment = (g: Garment) => { touch(); if (g !== garment) setPlaces([]); setGarment(g); };
  const label = (n: number) => (garment ? GARMENTS[garment].places.find((p) => p.n === n)?.label : "");

  const addLine = () => {
    if (!complete || quoteNeeded || !agree) return;
    add({ art: { designId, size: size as ArtSize, garment: garment as Garment, places }, qty: 1 });
    setAdded(true);
  };
  const another = () => {
    setDesignId(""); setSize(""); setGarment(""); setPlaces([]); setAgree(false); setAdded(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.7fr_1fr] [&>*]:min-w-0">
      <div className="space-y-5">
        <Step n={1} title="Select artwork design" hint="Choose by picture or design code.">
          {designs.length > 6 && <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search code or name, e.g. CS-001" aria-label="Search designs" className="input mb-3" />}
          {designs.length === 0 && <p className="text-ink2">New designs are on the way. <Link href="/contact" className="underline">Contact us</Link> for a custom piece.</p>}
          {designs.length > 0 && shown.length === 0 && <p className="text-ink2">No design matches “{search}”.</p>}
          <div className="grid max-h-[520px] grid-cols-2 gap-3 overflow-y-auto p-0.5 sm:grid-cols-3 md:grid-cols-4" role="radiogroup" aria-label="Artwork design">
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
          </div>
        </Step>

        <Step n={2} title="Choose artwork size" hint="Measured along the longest side of the artwork. The price is for each placement.">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" role="radiogroup" aria-label="Artwork size">
            {SIZE_KEYS.map((k) => (
              <button key={k} type="button" role="radio" aria-checked={size === k} onClick={() => { touch(); setSize(k); }} className={pick(size === k)}>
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
        </Step>

        <Step n={4} title="Placement views" hint="Right and left mean the wearer’s right and left.">
          {garment ? <GarmentMap garment={garment} selected={places} flagged={flagged.map((p) => p.n)} onToggle={toggle} /> : <p className="text-ink2">Choose a garment above to see its front and back.</p>}
        </Step>

        <Step n={5} title="Select artwork placement(s)" hint="Tap numbers on the drawing, or tick them here. One design and size is used for every placement.">
          {!garment && <p className="text-ink2">Choose a garment first.</p>}
          {garment && (
            <ul className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
              {GARMENTS[garment].places.map((p) => (
                <li key={p.n}>
                  <label className="flex cursor-pointer items-center gap-2 py-1 text-sm">
                    <input type="checkbox" checked={places.includes(p.n)} onChange={() => toggle(p.n)} />
                    <b className="w-5 tabular">{p.n}</b>{p.label}
                  </label>
                </li>
              ))}
            </ul>
          )}
          {flagged.length > 0 && size && (
            <p className="mt-3 rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm" role="alert">
              {SIZE_NAMES[size]} artwork may not fit: <b>{flagged.map((p) => `${p.n} ${p.label}`).join(", ")}</b>. Choose a smaller size, remove the spot, or send it to us for review.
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
          <div>
            <dt className="text-ink2">Selected placements</dt>
            <dd className="mt-1 font-semibold">
              {places.length === 0 ? "—" : (
                <ul>{places.map((n) => <li key={n} className="flex justify-between gap-2"><span>{n} · {label(n)}</span><button type="button" onClick={() => toggle(n)} aria-label={`Remove ${label(n)}`} className="text-ink3 hover:text-danger">✕</button></li>)}</ul>
              )}
            </dd>
          </div>
          <div className="flex justify-between gap-3"><dt className="text-ink2">Number of placements</dt><dd className="font-semibold tabular">{places.length}{total !== null && !quoteNeeded && ` × ${money(unit!)}`}</dd></div>
        </dl>
        <div className="flex items-baseline justify-between border-t border-line pt-3">
          <span className="font-bold">Estimated artwork subtotal</span>
          <span className="text-xl font-bold tabular text-goldink">{quoteNeeded ? "Quote" : total === null ? "—" : money(total)}</span>
        </div>
        <p className="text-xs text-ink3">The garment is not included. Tax and shipping, if any, are shown at checkout. All artwork is hand-painted, not printed.</p>

        {!complete && <p className="text-sm text-ink2">To continue, choose {missing}.</p>}

        {complete && !quoteNeeded && !added && (
          <>
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1" /><span>I will supply the garment, and I understand its suitability is confirmed before painting starts.</span></label>
            <button type="button" onClick={addLine} disabled={!agree} className="btn btn-primary w-full disabled:opacity-50">Add to bag</button>
          </>
        )}
        {added && (
          <div className="space-y-2">
            <p className="text-sm font-semibold text-mint">✓ Added to your bag.</p>
            <Link href="/checkout" className="btn btn-primary w-full">Proceed to payment</Link>
            <button type="button" onClick={another} className="btn btn-ghost w-full">Add another design or size</button>
          </div>
        )}

        {quoteNeeded && (quoteState?.ok ? (
          <p className="rounded-lg bg-mint/15 p-3 text-sm" role="status">{quoteState.msg}</p>
        ) : (
          <form action={sendQuote} className="space-y-2">
            <p className="text-sm font-semibold">This one needs a quote before payment. Nothing is charged now.</p>
            <input type="hidden" name="selection" value={JSON.stringify({ designId, size, garment, places })} />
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
