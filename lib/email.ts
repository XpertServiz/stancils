import { db } from "./db";
import { formatMoney } from "./money";
import { banksFor, getSettings } from "./settings";

const SITE = () => (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");

// ───────────── sending (Resend) ─────────────

/** Who receives the owner's copy of every notification: NOTIFY_ADMIN_EMAIL (comma separated), else the business email in Settings. */
export async function adminRecipients(): Promise<string[]> {
  const fromEnv = (process.env.NOTIFY_ADMIN_EMAIL || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (fromEnv.length) return fromEnv;
  const s = await getSettings();
  return s.business.email ? [s.business.email] : [];
}

/** Resend when RESEND_API_KEY is set; otherwise logs (mock provider for local dev). Never throws to the caller of the helpers below. */
export async function sendEmail(to: string | string[], subject: string, html: string, opts: { replyTo?: string } = {}) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || "Stencil and Gift Studio <orders@stencilandgiftstudio.com>";
  if (!key) {
    console.log(`[email:mock] to=${Array.isArray(to) ? to.join(",") : to} subject=${subject}`);
    return { mocked: true };
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to, subject, html, ...(opts.replyTo ? { reply_to: opts.replyTo } : {}) }),
  });
  if (!res.ok) throw new Error(`Email failed: ${res.status} ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

const safe = (p: Promise<unknown>) => p.catch((e) => console.error("[email]", String(e)));

// ───────────── building blocks ─────────────

export function esc(s: unknown) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
const nl2br = (s: string) => esc(s).replace(/\r?\n/g, "<br>");

const GREEN = "#0E2F28";
const GOLD = "#D4AF5A";
const INK = "#22242E";
const MUTED = "#6B6F7A";
const LINE = "#E6E1D3";
const BG = "#F3F0E8";

type Tone = "info" | "good" | "warn" | "bad";
const TONES: Record<Tone, [string, string]> = { info: ["#E8EEF9", "#1F3F7A"], good: ["#E3F5EC", "#1B6B45"], warn: ["#FFF3D6", "#8A5A00"], bad: ["#FDE7E4", "#A1291C"] };

/** Label / value rows. Empty values are skipped. */
export function rows(pairs: [string, unknown][]) {
  const body = pairs
    .filter(([, v]) => v !== undefined && v !== null && String(v) !== "")
    .map(([k, v]) => `<tr><td style="padding:7px 14px 7px 0;color:${MUTED};font-size:13px;vertical-align:top;white-space:nowrap">${esc(k)}</td><td style="padding:7px 0;font-size:14px;color:${INK};font-weight:600;vertical-align:top">${typeof v === "object" && v && "html" in (v as object) ? (v as { html: string }).html : esc(v)}</td></tr>`)
    .join("");
  return body ? `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse">${body}</table>` : "";
}

export function section(title: string, inner: string) {
  if (!inner) return "";
  return `<div style="margin:22px 0 0"><div style="font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:${MUTED};font-weight:700;padding-bottom:8px;border-bottom:2px solid ${GOLD};margin-bottom:10px">${esc(title)}</div>${inner}</div>`;
}

export function button(label: string, url: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 4px"><tr><td style="background:${GREEN};border-radius:8px"><a href="${esc(url)}" style="display:inline-block;padding:14px 28px;color:${GOLD};font-weight:700;font-size:15px;text-decoration:none;letter-spacing:.03em">${esc(label)}</a></td></tr></table>`;
}

type LayoutOpts = { preheader: string; badge: { text: string; tone: Tone }; title: string; intro?: string; body: string; footerNote?: string; admin?: boolean };

/** One branded shell for every email: logo header, status badge, content, support footer. */
export async function layout(o: LayoutOpts) {
  const s = await getSettings();
  const b = s.business;
  const [bg, fg] = TONES[o.badge.tone];
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(o.title)}</title></head>
<body style="margin:0;padding:0;background:${BG};font-family:Segoe UI,Helvetica,Arial,sans-serif;color:${INK}">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(o.preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BG};padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid ${LINE}">
  <tr><td style="background:${GREEN};padding:22px 28px">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
      <td style="padding-right:14px"><img src="${SITE()}/email-logo.png" width="56" height="56" alt="${esc(b.name)}" style="display:block;border:0"></td>
      <td><div style="font-family:Georgia,'Times New Roman',serif;font-size:22px;color:#ffffff;font-weight:700;line-height:1.1">${esc(b.name)}</div>
      <div style="font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:${GOLD};margin-top:5px">${esc(b.tagline)}</div></td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:30px 28px 10px">
    <span style="display:inline-block;background:${bg};color:${fg};font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;padding:6px 12px;border-radius:999px">${esc(o.badge.text)}</span>${o.admin ? `<span style="display:inline-block;margin-left:8px;background:#EEE;color:#555;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;padding:6px 10px;border-radius:999px">Owner copy</span>` : ""}
    <h1 style="font-family:Georgia,'Times New Roman',serif;font-size:26px;line-height:1.25;margin:16px 0 8px;color:${INK}">${esc(o.title)}</h1>
    ${o.intro ? `<p style="font-size:15px;line-height:1.6;margin:0;color:#3a3d49">${o.intro}</p>` : ""}
  </td></tr>
  <tr><td style="padding:0 28px 28px">${o.body}</td></tr>
  <tr><td style="background:#FAF8F2;border-top:1px solid ${LINE};padding:20px 28px;font-size:12px;line-height:1.7;color:${MUTED}">
    ${o.footerNote ? `<p style="margin:0 0 10px">${o.footerNote}</p>` : ""}
    <strong style="color:${INK}">${esc(b.name)}</strong><br>
    ${b.email ? `<a href="mailto:${esc(b.email)}" style="color:${MUTED}">${esc(b.email)}</a>` : ""}${b.phone ? ` · ${esc(b.phone)}` : ""}<br>
    ${esc(b.address)}<br>
    <a href="${SITE()}" style="color:${MUTED}">${SITE().replace(/^https?:\/\//, "")}</a>
  </td></tr>
</table>
<p style="font-size:11px;color:#9a9aa5;margin:14px 0 0">You are receiving this because of activity on ${SITE().replace(/^https?:\/\//, "")}.</p>
</td></tr></table></body></html>`;
}

// ───────────── orders ─────────────

type Kind = "placed" | "paid" | "receipt" | "shipped" | "delivered" | "cancelled" | "refunded";

const METHOD: Record<string, string> = { stripe: "Card (Stripe)", paypal: "PayPal", card_demo: "Card", bank: "Bank transfer", cod: "Cash on delivery", b2b_terms: "Business account (invoice)" };

type CopyArgs = { awaiting: boolean; method: string; number: string };
const COPY: Record<Kind, { badge: { text: string; tone: Tone }; subject: string; title: string; lead: (a: CopyArgs) => string; admin: { subject: string; title: string; lead: string } }> = {
  placed: {
    badge: { text: "Order received", tone: "info" },
    subject: "We've received your order",
    title: "Thank you, your order is in",
    lead: (a) => (a.awaiting ? "We've reserved your items. Your order is confirmed as soon as we receive your payment. The payment details are below." : "Your order is confirmed and we are getting it ready. Here is a full summary for your records."),
    admin: { subject: "New order", title: "A new order was placed", lead: "A customer just placed an order. Details are below." },
  },
  paid: {
    badge: { text: "Payment received", tone: "good" },
    subject: "Payment received, your order is confirmed",
    title: "We've received your payment",
    lead: () => "Thank you! Your payment went through and your order is confirmed. We'll start on it right away and keep you updated.",
    admin: { subject: "Payment received", title: "Payment received", lead: "This order is now paid. Items are reserved and production/fulfilment can begin." },
  },
  receipt: {
    badge: { text: "Receipt received", tone: "warn" },
    subject: "We received your payment receipt",
    title: "Thanks, we're checking your receipt",
    lead: () => "We received the receipt you uploaded. We'll verify the transfer and confirm your order, usually within a few hours.",
    admin: { subject: "Payment receipt uploaded: verify", title: "A bank transfer receipt needs checking", lead: "The customer uploaded a payment receipt. Please check it against the bank account and mark the order as paid." },
  },
  shipped: {
    badge: { text: "Shipped", tone: "info" },
    subject: "Your order is on its way",
    title: "Good news, your order has shipped",
    lead: () => "Your order is on its way. You can follow it with the tracking details below.",
    admin: { subject: "Order shipped", title: "Order marked as shipped", lead: "This order was marked as shipped and the customer has been notified." },
  },
  delivered: {
    badge: { text: "Delivered", tone: "good" },
    subject: "Delivered! We'd love to see it",
    title: "Your order was delivered",
    lead: () => "We hope you love it. Reply to this email with a photo of your project, or leave a review. It helps us a lot.",
    admin: { subject: "Order delivered", title: "Order marked as delivered", lead: "This order was marked as delivered. Any customer artwork pictures have been removed from storage." },
  },
  cancelled: {
    badge: { text: "Cancelled", tone: "bad" },
    subject: "Your order was cancelled",
    title: "Your order has been cancelled",
    lead: () => "This order has been cancelled and your items released. If you didn't ask for this or you already paid, please contact us and we'll help straight away.",
    admin: { subject: "Order cancelled", title: "An order was cancelled", lead: "The order was cancelled and its reserved stock released." },
  },
  refunded: {
    badge: { text: "Refund issued", tone: "warn" },
    subject: "Your refund has been issued",
    title: "We've issued your refund",
    lead: () => "Your refund has been issued to your original payment method. Banks usually take 5 to 10 business days to show it.",
    admin: { subject: "Refund issued", title: "A refund was issued", lead: "A refund was issued on this order. The ledger has been updated." },
  },
};

export async function sendOrderEmail(orderId: string, kind: Kind, extra: { refundAmount?: bigint; refundReason?: string } = {}) {
  const order = await db.order.findUnique({ where: { id: orderId }, include: { items: { include: { downloads: true } }, customer: { select: { email: true } } } });
  if (!order) return;
  const s = await getSettings();
  const cur = await db.currency.findUnique({ where: { code: order.currency } });
  const exp = cur?.exponent ?? 2;
  const m = (v: bigint) => formatMoney(v, order.currency, exp);
  const c = COPY[kind];
  const awaiting = order.paymentStatus !== "paid" && ["bank", "cod", "b2b_terms"].includes(order.paymentMethod);
  const method = METHOD[order.paymentMethod] ?? order.paymentMethod;
  const addr = (order.shipping ?? {}) as { line1?: string; line2?: string; city?: string; state?: string; postcode?: string; country?: string };
  const addressHtml = [order.name, addr.line1, addr.line2, [addr.city, addr.state, addr.postcode].filter(Boolean).join(", "), addr.country].filter(Boolean).map(esc).join("<br>");

  const items = order.items
    .map((i) => `<tr><td style="padding:10px 0;border-bottom:1px solid ${LINE};font-size:14px;line-height:1.5"><strong>${esc(i.name)}</strong><br><span style="color:${MUTED};font-size:12px">SKU ${esc(i.sku)} · ${m(i.unitPrice)} each</span></td><td style="padding:10px 0 10px 12px;border-bottom:1px solid ${LINE};text-align:center;font-size:14px;white-space:nowrap">× ${i.qty}</td><td style="padding:10px 0 10px 12px;border-bottom:1px solid ${LINE};text-align:right;font-size:14px;font-weight:700;white-space:nowrap">${m(i.total)}</td></tr>`)
    .join("");
  const tot = (k: string, v: string, strong = false) => `<tr><td colspan="2" style="padding:5px 0;text-align:right;font-size:${strong ? 16 : 13}px;color:${strong ? INK : MUTED};${strong ? "font-weight:700;" : ""}">${k}</td><td style="padding:5px 0 5px 12px;text-align:right;font-size:${strong ? 16 : 13}px;white-space:nowrap;${strong ? "font-weight:700;" : ""}">${v}</td></tr>`;
  const itemsTable = `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse">${items}
    ${tot("Subtotal", m(order.subtotal))}${order.discount > 0n ? tot(`Discount${order.discountCode ? ` (${esc(order.discountCode)})` : ""}`, "−" + m(order.discount)) : ""}${tot("Shipping", order.shippingFee > 0n ? m(order.shippingFee) : "Free")}${order.tax > 0n ? tot("Tax", m(order.tax)) : ""}
    <tr><td colspan="3" style="border-top:2px solid ${INK};padding:0"></td></tr>${tot("Total", m(order.total), true)}</table>`;

  const banks = banksFor(s.payments.banks, order.currency);
  const bankRows = banks.map((b) => `<div style="margin:0 0 10px">${rows([["Bank", b.bankName], ["Account title", b.accountTitle], ["Account number", b.accountNumber], ["IBAN", b.iban], ["Branch code", b.branchCode], ["SWIFT / BIC", b.swift]])}</div>`).join("");
  const bankBlock = kind === "placed" && order.paymentMethod === "bank" && order.paymentStatus !== "paid" && bankRows
    ? `<div style="margin:22px 0 0;border:2px solid ${GOLD};border-radius:10px;padding:16px;background:#FFFBEF"><div style="font-weight:700;margin-bottom:8px">Please transfer ${esc(m(order.total))} to${banks.length > 1 ? " any one of these accounts" : ""}:</div>${bankRows}${rows([["Payment reference", order.number]])}${s.payments.bankInstructions ? `<p style="margin:10px 0 0;font-size:13px;color:#3a3d49">${nl2br(s.payments.bankInstructions)}</p>` : ""}<p style="margin:10px 0 0;font-size:13px;color:#3a3d49">After you pay, upload your receipt from the order page so we can confirm it faster.</p></div>`
    : "";

  const downloads = order.items.flatMap((i) => i.downloads.map((d) => `<li style="margin:4px 0"><a href="${SITE()}/download/${d.token}" style="color:${GREEN};font-weight:700">${esc(i.name)}</a></li>`)).join("");
  const trackUrl = `${SITE()}/track?order=${encodeURIComponent(order.number)}&email=${encodeURIComponent(order.email)}`;
  const refundBlock = kind === "refunded" ? section("Refund", rows([["Refund amount", extra.refundAmount !== undefined ? m(extra.refundAmount) : ""], ["Reason", extra.refundReason], ["Order total", m(order.total)], ["Payment status", order.paymentStatus === "refunded" ? "Fully refunded" : "Partially refunded"]])) : "";
  const trackingBlock = order.trackingNumber ? section("Tracking", rows([["Carrier", order.carrier], ["Tracking number", order.trackingNumber]])) : "";

  const summary = section("Order summary", rows([
    ["Order number", order.number],
    ["Placed on", order.createdAt.toLocaleString("en-US", { dateStyle: "long", timeStyle: "short" })],
    ["Payment method", method],
    ["Payment status", order.paymentStatus === "paid" ? "Paid" : awaiting ? "Awaiting payment" : order.paymentStatus],
    ["Shipping method", order.shippingMethod],
  ]));
  const customerBlock = (admin: boolean) => section(admin ? "Customer" : "Delivery address", admin ? rows([["Name", order.name], ["Email", order.email], ["Phone", order.phone], ["Country", addr.country], ["Registered account", order.customer ? "Yes" : "Guest checkout"]]) + `<div style="margin-top:8px;font-size:14px;line-height:1.6"><span style="color:${MUTED};font-size:13px">Ship to</span><br>${addressHtml}</div>` : `<div style="font-size:14px;line-height:1.6">${addressHtml}</div>${order.phone ? `<div style="font-size:13px;color:${MUTED};margin-top:6px">Phone: ${esc(order.phone)}</div>` : ""}`);
  const notesBlock = (admin: boolean) => (order.notes ? section(admin ? "Customer notes and artwork" : "Your notes", admin ? `<div style="font-size:13px;line-height:1.7;word-break:break-all">${nl2br(order.notes.split(" | ").join("\n")).replace(/(https?:\/\/[^\s<]+)/g, `<a href="$1" style="color:${GREEN}">$1</a>`)}</div>` : `<div style="font-size:13px;line-height:1.6">${nl2br(order.notes.split(" | ").filter((n) => !n.startsWith("Customer artwork")).join("\n"))}</div>`) : "");

  const common = (admin: boolean) => summary + section("Items", itemsTable) + refundBlock + trackingBlock + customerBlock(admin) + notesBlock(admin);

  const customerHtml = await layout({
    preheader: `${c.subject} (${order.number})`,
    badge: kind === "placed" && awaiting ? { text: "Payment awaited", tone: "warn" } : c.badge,
    title: c.title,
    intro: `Hi ${esc(order.name.split(" ")[0] || "there")}, ${esc(c.lead({ awaiting, method, number: order.number }))}`,
    body: bankBlock + common(false) + (downloads ? section("Your downloads", `<ul style="margin:0;padding-left:18px">${downloads}</ul>`) : "") + button(kind === "placed" && order.paymentMethod === "bank" ? "Upload receipt or track order" : "Track your order", trackUrl),
    footerNote: "Questions? Just reply to this email and we'll help.",
  });
  const adminHtml = await layout({
    admin: true,
    preheader: `${c.admin.subject}: ${order.number} · ${m(order.total)}`,
    badge: kind === "placed" && awaiting ? { text: "Payment awaited", tone: "warn" } : c.badge,
    title: `${c.admin.title}: ${order.number}`,
    intro: esc(c.admin.lead),
    body: common(true) + button("Open order in admin", `${SITE()}/admin/orders/${order.id}`),
  });
  const adminTo = await adminRecipients();
  const adminSubject = `${kind === "placed" && awaiting ? "New order, payment awaited" : c.admin.subject} · ${order.number} · ${m(order.total)}`;
  await Promise.all([
    safe(sendEmail(order.email, `${kind === "placed" && awaiting ? "We've received your order, payment awaited" : c.subject} (${order.number})`, customerHtml, { replyTo: s.business.email || undefined })),
    adminTo.length ? safe(sendEmail(adminTo, adminSubject, adminHtml, { replyTo: order.email })) : Promise.resolve(),
  ]);
}

// ───────────── quotes, inquiries and other activity ─────────────

type Pair = {
  customer?: { to: string; subject: string; title: string; intro: string; badge: { text: string; tone: Tone }; body?: string; cta?: { label: string; url: string } };
  admin: { subject: string; title: string; intro: string; badge: { text: string; tone: Tone }; body?: string; cta?: { label: string; url: string }; replyTo?: string };
};

/** Sends the customer's copy and the owner's copy of one activity. */
async function sendPair(p: Pair) {
  const s = await getSettings();
  const adminTo = await adminRecipients();
  const jobs: Promise<unknown>[] = [];
  if (p.customer) {
    const c = p.customer;
    const html = await layout({ preheader: c.subject, badge: c.badge, title: c.title, intro: c.intro, body: (c.body ?? "") + (c.cta ? button(c.cta.label, c.cta.url) : ""), footerNote: "Questions? Just reply to this email and we'll help." });
    jobs.push(safe(sendEmail(c.to, c.subject, html, { replyTo: s.business.email || undefined })));
  }
  if (adminTo.length) {
    const a = p.admin;
    const html = await layout({ admin: true, preheader: a.subject, badge: a.badge, title: a.title, intro: a.intro, body: (a.body ?? "") + (a.cta ? button(a.cta.label, a.cta.url) : "") });
    jobs.push(safe(sendEmail(adminTo, a.subject, html, { replyTo: a.replyTo })));
  }
  await Promise.all(jobs);
}

const quoteBox = (text: string) => `<div style="margin:0;padding:14px 16px;background:#FAF8F2;border:1px solid ${LINE};border-radius:10px;font-size:14px;line-height:1.7">${nl2br(text)}</div>`;

/** Contact form, custom request, B2B enquiry: an acknowledgement to the customer and a full copy to the owner. */
export async function sendInquiryEmails(i: { kind: string; name: string; email: string; phone?: string | null; subject?: string | null; message: string }) {
  const label = i.kind === "custom" ? "custom request" : i.kind === "b2b" ? "business enquiry" : "message";
  await sendPair({
    customer: {
      to: i.email, subject: `We received your ${label}`, badge: { text: "Request received", tone: "info" },
      title: `Thanks ${i.name.split(" ")[0] || ""}, we've got your ${label}`,
      intro: "Our team will reply within one business day. A copy of what you sent is below.",
      body: section("Your message", quoteBox(i.message)),
    },
    admin: {
      subject: `New ${label} from ${i.name}${i.subject ? `: ${i.subject}` : ""}`, badge: { text: `New ${label}`, tone: "warn" }, replyTo: i.email,
      title: `New ${label} from ${i.name}`, intro: "A customer wrote in. Reply directly to this email to answer them.",
      body: section("Customer", rows([["Name", i.name], ["Email", i.email], ["Phone", i.phone], ["Type", i.kind], ["Subject", i.subject]])) + section("Message", quoteBox(i.message)),
      cta: { label: "Open inbox", url: `${SITE()}/admin/inbox` },
    },
  });
}

/** A customer asked for a price on artwork that needs a quote. */
export async function sendQuoteRequestEmails(q: { name: string; email: string; phone?: string | null; subject: string; details: string; note?: string; pictureUrl?: string }) {
  await sendPair({
    customer: {
      to: q.email, subject: "We received your artwork quote request", badge: { text: "Quote requested", tone: "info" },
      title: "Your quote request is with us",
      intro: `Hi ${esc(q.name.split(" ")[0])}, thank you. We'll review your request and email you a price with a secure payment link, usually within one business day. <strong>Nothing has been charged.</strong>`,
      body: section("What you asked for", quoteBox(q.details)) + (q.note ? section("Your note", quoteBox(q.note)) : ""),
    },
    admin: {
      subject: `Quote requested: ${q.subject}`, badge: { text: "Quote requested", tone: "warn" }, replyTo: q.email,
      title: "A customer needs an artwork quote", intro: "Review the request, type the total price and send the payment link from the admin page.",
      body: section("Customer", rows([["Name", q.name], ["Email", q.email], ["Phone", q.phone]])) + section("Request", quoteBox(q.details)) + (q.note ? section("Customer note", quoteBox(q.note)) : "") + (q.pictureUrl ? section("Customer picture", `<a href="${esc(q.pictureUrl)}" style="color:${GREEN};word-break:break-all">${esc(q.pictureUrl)}</a>`) : ""),
      cta: { label: "Price this quote", url: `${SITE()}/admin/website/custom-art` },
    },
  });
}

/** The owner approved a quote: the customer gets the secure payment link automatically. */
export async function sendQuoteReadyEmail(q: { name: string; email: string; link: string; total: string; details: string; validUntil: string }) {
  await sendPair({
    customer: {
      to: q.email, subject: "Your artwork quote is ready", badge: { text: "Quote ready", tone: "good" },
      title: `Your quote: ${q.total}`,
      intro: `Hi ${esc(q.name.split(" ")[0])}, your artwork has been priced. Review it and pay securely with the button below. The link is valid until ${esc(q.validUntil)} and works for one order.`,
      body: section("Your artwork", quoteBox(q.details)) + section("Price", rows([["Approved artwork total", q.total], ["Valid until", q.validUntil]])),
      cta: { label: "Review and pay", url: q.link },
    },
    admin: {
      subject: `Quote sent to ${q.name}: ${q.total}`, badge: { text: "Quote sent", tone: "info" }, replyTo: q.email,
      title: `Quote sent to ${q.name}`, intro: "The payment link was emailed to the customer automatically.",
      body: section("Quote", rows([["Customer", `${q.name} <${q.email}>`], ["Total", q.total], ["Valid until", q.validUntil]]) + quoteBox(q.details)) + section("Payment link", `<a href="${esc(q.link)}" style="color:${GREEN};word-break:break-all;font-size:12px">${esc(q.link)}</a>`),
    },
  });
}

/** Business account application. */
export async function sendBusinessApplicationEmails(a: { name: string; email: string; company: string; country?: string; taxId?: string | null; notes?: string | null }) {
  await sendPair({
    customer: {
      to: a.email, subject: "We received your business application", badge: { text: "Application received", tone: "info" },
      title: "Thanks for applying", intro: `Hi ${esc(a.name.split(" ")[0])}, we're reviewing the application for <strong>${esc(a.company)}</strong> and will reply within one business day.`,
    },
    admin: {
      subject: `Business application: ${a.company}`, badge: { text: "Needs approval", tone: "warn" }, replyTo: a.email,
      title: `Business application from ${a.company}`, intro: "A customer applied for a business (wholesale) account.",
      body: section("Application", rows([["Company", a.company], ["Contact", `${a.name} <${a.email}>`], ["Country", a.country], ["Tax ID", a.taxId], ["Notes", a.notes]])),
      cta: { label: "Review application", url: `${SITE()}/admin/b2b` },
    },
  });
}

/** A new review is waiting for approval (owner only). */
export async function sendReviewNoticeEmail(r: { name: string; email: string; rating: number; title?: string | null; body?: string | null; product?: string | null; flagged?: boolean }) {
  const adminTo = await adminRecipients();
  if (!adminTo.length) return;
  const html = await layout({
    admin: true, preheader: `New ${r.rating}-star review from ${r.name}`, badge: { text: r.rating <= 3 ? "Low rating" : "New review", tone: r.rating <= 3 ? "bad" : "info" },
    title: `New ${r.rating}★ review from ${r.name}`, intro: `A review is waiting for your approval${r.flagged ? " (flagged by the spam filter)" : ""}.`,
    body: section("Review", rows([["Rating", "★".repeat(r.rating) + "☆".repeat(5 - r.rating)], ["Product", r.product], ["Customer", `${r.name} <${r.email}>`], ["Title", r.title]]) + (r.body ? quoteBox(r.body) : "")) + button("Moderate reviews", `${SITE()}/admin/reviews`),
  });
  await safe(sendEmail(adminTo, `New ${r.rating}★ review from ${r.name}`, html, { replyTo: r.email }));
}
