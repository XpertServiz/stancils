import Link from "next/link";
import { ActionForm } from "@/components/admin/ActionForm";
import { WebsiteTabs } from "@/components/admin/WebsiteTabs";
import { Empty, PageHeader, Panel, StatusBadge } from "@/components/admin/ui";
import { approveArtQuote, saveArtLimits, saveArtPrices } from "@/app/admin/actions/custom-art";
import { requireStaff } from "@/lib/auth";
import { GARMENTS, GARMENT_KEYS, SIZE_KEYS, SIZE_NAMES, maxSizeFor } from "@/lib/cyber-art";
import { db } from "@/lib/db";
import { majorString } from "@/lib/money";
import { getArtConfig, listDesigns, readQuote } from "@/lib/services/cyber-art";
import { getCurrencies } from "@/lib/settings";

export const metadata = { title: "Custom art" };

export default async function CustomArtAdmin() {
  await requireStaff("content.edit");
  const [cfg, designs, { base }, requests] = await Promise.all([
    getArtConfig(),
    listDesigns(),
    getCurrencies(),
    db.inquiry.findMany({ where: { kind: "custom", subject: { startsWith: "Art quote:" }, status: { not: "closed" } }, orderBy: { createdAt: "desc" }, take: 50 }),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader title="Cybersigilism custom art" sub="Prices, garment fit rules and quote requests for hand-painted artwork." actions={<Link href="/custom-art" target="_blank" className="btn btn-ghost btn-sm">Open the order page</Link>} />
      <WebsiteTabs active="art" />

      <Panel title={`Quote requests (${requests.length})`}>
        {requests.length === 0 ? <Empty>No open quote requests.</Empty> : (
          <div className="space-y-4">
            {requests.map((r) => {
              const link = r.notes?.includes("/custom-art/quote?t=") ? r.notes : null;
              const q = link ? readQuote(link.split("?t=")[1]) : null;
              const mail = link ? `mailto:${r.email}?subject=${encodeURIComponent("Your artwork quote")}&body=${encodeURIComponent(`Hi ${r.name},\n\nHere is your quote and payment link:\n${link}\n\nThank you!`)}` : "";
              return (
                <div key={r.id} className="rounded-xl border border-line p-4">
                  <p className="flex flex-wrap items-center gap-2"><b>{r.subject}</b><StatusBadge s={r.status} /><span className="text-xs text-ink3">{r.createdAt.toLocaleString()}</span></p>
                  <p className="text-sm text-ink3">{r.name} · {r.email}{r.phone && ` · ${r.phone}`}</p>
                  <p className="mt-2 whitespace-pre-wrap text-sm">{r.message.split("Request ref:")[0].trim()}</p>
                  <ActionForm action={approveArtQuote} className="mt-3 flex flex-wrap items-center gap-2">
                    <input type="hidden" name="id" value={r.id} />
                    <span className="text-xs text-ink3">Total {base.code}</span>
                    <input name="total" inputMode="decimal" required defaultValue={q ? majorString(BigInt(q.total), base.exponent) : ""} placeholder="e.g. 140" aria-label="Approved total price" className="input !w-32 !py-1.5" />
                    <button className="btn btn-primary btn-sm">{link ? "Make a new link" : "Approve and make payment link"}</button>
                  </ActionForm>
                  {link && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <input readOnly value={link} aria-label="Payment link" className="input min-w-0 flex-1 !py-1.5 font-mono text-xs" />
                      <a href={mail} className="btn btn-soft btn-sm">Email again</a>
                    </div>
                  )}
                </div>
              );
            })}
            <p className="text-xs text-ink3">To close a finished or declined request, set it to “closed” in <Link href="/admin/inbox?status=all" className="underline">Inbox</Link>.</p>
          </div>
        )}
      </Panel>

      <Panel title="Size prices (per placement)">
        <ActionForm action={saveArtPrices}>
          <div className="space-y-2">
            {SIZE_KEYS.map((k) => (
              <div key={k} className="flex flex-wrap items-center gap-2">
                <b className="w-20 text-sm">{SIZE_NAMES[k]}</b>
                <input name={`guide_${k}`} defaultValue={cfg.sizes[k].guide} aria-label={`${SIZE_NAMES[k]} size guide`} className="input !w-56 !py-1.5" />
                <span className="text-xs text-ink3">{base.code}</span>
                <input name={`price_${k}`} inputMode="decimal" defaultValue={cfg.sizes[k].price === null ? "" : majorString(BigInt(cfg.sizes[k].price!), base.exponent)} placeholder="Custom quote" aria-label={`${SIZE_NAMES[k]} price per placement`} className="input !w-32 !py-1.5" />
              </div>
            ))}
          </div>
          <p className="text-xs text-ink3">Leave a price empty to make that size “custom quote”.</p>
          <p className="text-xs text-ink3">Tax / VAT (rate, label, included or added on top) is set in <Link href="/admin/settings" className="underline">Settings → Tax</Link>. It is shown as its own line in the price breakdown.</p>
          <h3 className="mt-4 font-bold">Garment price when we supply it (prepaid, added once per garment)</h3>
          <div className="space-y-2">
            {GARMENT_KEYS.map((g) => (
              <div key={g} className="flex flex-wrap items-center gap-2">
                <b className="w-20 text-sm">{GARMENTS[g].name}</b>
                <span className="text-xs text-ink3">{base.code}</span>
                <input name={`garment_${g}`} inputMode="decimal" defaultValue={cfg.garmentPrices[g] === null ? "" : majorString(BigInt(cfg.garmentPrices[g]!), base.exponent)} placeholder="Included" aria-label={`${GARMENTS[g].name} price when we supply it`} className="input !w-32 !py-1.5" />
              </div>
            ))}
          </div>
          <p className="text-xs text-ink3">Customers can ask us to supply a Black, White, Blue or Red garment. Leave a price empty or 0 and the garment is included free in the artwork price.</p>
          <label className="block"><span className="mb-1 block text-sm font-semibold">Message about the customer’s garment (shown at step 3)</span><textarea name="garmentNote" rows={2} maxLength={400} defaultValue={cfg.garmentNote} className="textarea" /></label>
          <button className="btn btn-primary btn-sm">Save prices</button>
        </ActionForm>
      </Panel>

      <Panel title="Largest size that fits each placement">
        <ActionForm action={saveArtLimits}>
          <p className="text-sm text-ink2">A bigger size than this is sent to you for review before the customer can pay. Large and X-Large artwork uses the big zones (front, back, sides, arms) instead of these spots.</p>
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
            {GARMENT_KEYS.map((g) => (
              <div key={g}>
                <h3 className="mb-2 font-bold">{GARMENTS[g].name}</h3>
                <div className="space-y-1">
                  {GARMENTS[g].places.filter((p) => !p.zone).map((p) => (
                    <label key={p.n} className="flex items-center justify-between gap-2 text-sm">
                      <span>{p.n}. {p.label}</span>
                      <select name={`max_${g}_${p.n}`} defaultValue={maxSizeFor(cfg.limits, g, p)} className="select !w-28 !py-1">{SIZE_KEYS.map((k) => <option key={k} value={k}>{SIZE_NAMES[k]}</option>)}</select>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <button className="btn btn-primary btn-sm">Save fit limits</button>
        </ActionForm>
      </Panel>

      <Panel title={`Design codes (${designs.length})`}>
        <p className="mb-3 text-sm text-ink2">Every live product with a photo in a Cybersigilism category is a design. To add one, <Link href="/admin/products" className="underline">add a product</Link> in that category. The product’s own size prices are not used for artwork orders.</p>
        <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
          {designs.map((d) => <li key={d.id} className="text-sm"><b className="text-goldink">{d.code}</b> <Link href={`/admin/products/${d.id}`} className="hover:text-accent">{d.name}</Link></li>)}
        </ul>
      </Panel>
    </div>
  );
}
