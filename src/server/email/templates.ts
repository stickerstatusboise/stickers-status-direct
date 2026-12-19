/**
 * Email wording and layout. Pure functions: data in, { subject, html, text } out, so they're easy to test and edit.
 * Customer emails stay plain-spoken (no printing jargon). HTML uses tables and inline styles because email apps
 * ignore most modern CSS.
 */
import { getMaterial, getProduct, getShape, getShipping } from "@/lib/catalog";
import { esc, fmtDate, fmtQty, money, trackUrl } from "@/lib/format";
import type { Address } from "../db/schema";

export const CUSTOMER_EMAILS = ["received", "proof_ready", "production", "shipped", "delivered", "cancelled"] as const;
export const STAFF_EMAILS = ["staff_new_order", "staff_changes_requested", "staff_approved"] as const;
export type EmailKind = (typeof CUSTOMER_EMAILS)[number] | (typeof STAFF_EMAILS)[number];

export interface EmailContext {
  siteUrl: string;
  order: {
    number: string;
    name: string;
    email: string;
    phone: string | null;
    company: string | null;
    shipAddress: Address;
    shipMethod: string;
    subtotalCents: number;
    shippingCents: number;
    taxCents: number;
    totalCents: number;
    isRush: boolean;
    dueAt: Date | null;
  };
  items: {
    productId: string;
    shape: string;
    material: string;
    widthIn: number;
    heightIn: number;
    qty: number;
    priceCents: number;
    designHelp: boolean;
    enhance: boolean;
    rush: boolean;
  }[];
  /** The latest proof (proof emails and staff alerts). */
  proof?: {
    version: number;
    staffMessage: string | null;
    customerNote: string | null;
  } | null;
  shipment?: {
    carrier: string;
    trackingNumber: string;
    eta: Date | null;
  } | null;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

const C = {
  black: "#0D0B0B",
  red: "#E1102B",
  ink: "#1c1919",
  muted: "#6b6262",
  line: "#e7e2e2",
  soft: "#f6f3f3",
};
const FONT = "Arial,Helvetica,sans-serif";

const firstName = (name: string) => name.trim().split(/\s+/)[0] || "there";
const inches = (n: number) => `${Number(n.toFixed(2))}"`;
const itemName = (it: EmailContext["items"][number]) => getProduct(it.productId).name;
const itemSpec = (it: EmailContext["items"][number]) =>
  `${inches(it.widthIn)} × ${inches(it.heightIn)} · ${getShape(it.shape).name} · ${getMaterial(it.material).name} · ${fmtQty(it.qty)} pcs`;

// ---- building blocks -------------------------------------------------------------------------------------------

const p = (html: string) => `<p style="margin:0 0 14px;font:16px/1.5 ${FONT};color:${C.ink}">${html}</p>`;
const small = (html: string) => `<p style="margin:0 0 10px;font:13px/1.5 ${FONT};color:${C.muted}">${html}</p>`;
const h1 = (text: string) =>
  `<h1 style="margin:0 0 16px;font:900 28px/1.1 ${FONT};text-transform:uppercase;letter-spacing:.01em;color:${C.black}">${esc(text)}</h1>`;
const button = (href: string, label: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 20px"><tr><td style="background:${C.red};border-radius:999px">` +
  `<a href="${esc(href)}" style="display:inline-block;padding:14px 26px;font:700 16px ${FONT};color:#fff;text-decoration:none">${esc(label)}</a></td></tr></table>`;
const quote = (label: string, text: string) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px"><tr><td style="background:${C.soft};border-left:4px solid ${C.red};padding:12px 14px;font:15px/1.5 ${FONT};color:${C.ink}">` +
  `<b>${esc(label)}</b><br>${esc(text).replace(/\n/g, "<br>")}</td></tr></table>`;

function itemsTable(ctx: EmailContext, withTotals: boolean) {
  const rows = ctx.items
    .map((it) => {
      const extras = [it.designHelp && "Design help", it.enhance && "Image enhancement", it.rush && "Rush"].filter(Boolean).join(" · ");
      return (
        `<tr><td style="padding:10px 0;border-bottom:1px solid ${C.line};font:15px/1.4 ${FONT};color:${C.ink}"><b>${esc(itemName(it))}</b><br>` +
        `<span style="font-size:13px;color:${C.muted}">${esc(itemSpec(it))}${extras ? ` · ${esc(extras)}` : ""}</span></td>` +
        `<td align="right" style="padding:10px 0;border-bottom:1px solid ${C.line};font:15px ${FONT};color:${C.ink};white-space:nowrap">${money(it.priceCents)}</td></tr>`
      );
    })
    .join("");
  const o = ctx.order;
  const line = (label: string, value: string, bold = false) =>
    `<tr><td style="padding:4px 0;font:${bold ? "700 " : ""}15px ${FONT};color:${C.ink}">${label}</td><td align="right" style="padding:4px 0;font:${bold ? "700 " : ""}15px ${FONT};color:${C.ink}">${value}</td></tr>`;
  const totals = withTotals
    ? line("Subtotal", money(o.subtotalCents)) +
      line(`Shipping (${esc(getShipping(o.shipMethod).name)})`, o.shippingCents ? money(o.shippingCents) : "FREE") +
      line("Tax", money(o.taxCents)) +
      line("Total", money(o.totalCents), true)
    : "";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px">${rows}${totals}</table>`;
}

const itemsText = (ctx: EmailContext) => ctx.items.map((it) => `- ${itemName(it)}: ${itemSpec(it)} (${money(it.priceCents)})`).join("\n");

function layout(preheader: string, body: string, footerNote: string) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:0;background:${C.soft}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.soft}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border-radius:14px;overflow:hidden">
<tr><td style="background:${C.black};padding:18px 24px;font:900 20px ${FONT};letter-spacing:.02em;text-transform:uppercase;color:#fff">Sticker Status <span style="color:${C.red}">Direct</span></td></tr>
<tr><td style="padding:28px 24px 12px">${body}</td></tr>
<tr><td style="padding:16px 24px 24px;border-top:1px solid ${C.line}">${small(footerNote)}${small("Sticker Status · Boise, Idaho")}</td></tr>
</table></td></tr></table></body></html>`;
}

const CUSTOMER_FOOTER = "Questions? Just reply to this email and a real person at the shop will answer.";

// ---- the emails ------------------------------------------------------------------------------------------------

type Builder = (ctx: EmailContext) => RenderedEmail;

const orderUrl = (ctx: EmailContext, hash = "") => `${ctx.siteUrl}/account/orders/${ctx.order.number}${hash}`;
const adminUrl = (ctx: EmailContext) => `${ctx.siteUrl}/admin/orders/${ctx.order.number}`;
const signInHint = "To see it, sign in with this email address. We'll send you a sign-in link.";

const builders: Record<EmailKind, Builder> = {
  received(ctx) {
    const o = ctx.order;
    const designOnly = ctx.items.every((i) => i.designHelp);
    const next = designOnly
      ? "Our designer will start on your artwork and send you a digital proof to check."
      : "We'll check your artwork and send you a digital proof, usually within 1 business day.";
    return {
      subject: `Order ${o.number} received. Thanks!`,
      html: layout(
        `Thanks, ${firstName(o.name)}! Your proof is next.`,
        h1("Thanks for your order!") +
          p(`Hi ${esc(firstName(o.name))}, we got order <b>${o.number}</b>. Here's what happens next:`) +
          p(`<b>1.</b> ${next}<br><b>2.</b> You approve it, or tell us what to change.<br><b>3.</b> We print your stickers and ship them.`) +
          p("Nothing prints until you approve your proof.") +
          itemsTable(ctx, true) +
          button(orderUrl(ctx), "View your order") +
          small(signInHint),
        CUSTOMER_FOOTER,
      ),
      text: `Thanks for your order, ${firstName(o.name)}!

We got order ${o.number}. What happens next:
1. ${next}
2. You approve it, or tell us what to change.
3. We print your stickers and ship them.

Nothing prints until you approve your proof.

${itemsText(ctx)}
Total: ${money(o.totalCents)}

View your order: ${orderUrl(ctx)}
${signInHint}

${CUSTOMER_FOOTER}`,
    };
  },

  proof_ready(ctx) {
    const o = ctx.order;
    const v = ctx.proof?.version ?? 1;
    const msg = ctx.proof?.staffMessage?.trim();
    const revised = v > 1;
    return {
      subject: revised ? `Your revised proof for ${o.number} is ready` : `Your proof for ${o.number} is ready`,
      html: layout(
        "Take a look and approve it, or tell us what to change.",
        h1(revised ? "Your revised proof is ready" : "Your proof is ready") +
          p(
            `Hi ${esc(firstName(o.name))}, ${revised ? `we updated your proof (version ${v})` : "your proof"} for order <b>${o.number}</b> is ready to check. ` +
              "Look over the spelling, colors and size, then approve it or tell us what to change.",
          ) +
          (msg ? quote("From the Sticker Status team:", msg) : "") +
          p("Nothing prints until you approve it.") +
          button(orderUrl(ctx, "#proof"), "Review your proof") +
          small(signInHint),
        CUSTOMER_FOOTER,
      ),
      text: `Hi ${firstName(o.name)},

${revised ? `We updated your proof (version ${v})` : "Your proof"} for order ${o.number} is ready to check. Look over the spelling, colors and size, then approve it or tell us what to change.
${msg ? `\nFrom the Sticker Status team: ${msg}\n` : ""}
Nothing prints until you approve it.

Review your proof: ${orderUrl(ctx, "#proof")}
${signInHint}

${CUSTOMER_FOOTER}`,
    };
  },

  production(ctx) {
    const o = ctx.order;
    const due = o.dueAt ? fmtDate(o.dueAt) : null;
    const ship = getShipping(o.shipMethod);
    const when = due ? `We aim to have them printed by <b>${due}</b>, then they ship ${esc(ship.name.toLowerCase())} (${esc(ship.eta.toLowerCase())}).` : "";
    return {
      subject: `Proof approved: ${o.number} is being made`,
      html: layout(
        "Your stickers are in line to print.",
        h1("Approved! We're making your stickers") +
          p(`Thanks for approving your proof, ${esc(firstName(o.name))}. Order <b>${o.number}</b> is now in line to print.${when ? ` ${when}` : ""}`) +
          p("We'll email you the tracking number as soon as it ships.") +
          button(orderUrl(ctx), "Track your order"),
        CUSTOMER_FOOTER,
      ),
      text: `Thanks for approving your proof, ${firstName(o.name)}. Order ${o.number} is now in line to print.${due ? ` We aim to have them printed by ${due}, then they ship ${ship.name.toLowerCase()} (${ship.eta.toLowerCase()}).` : ""}

We'll email you the tracking number as soon as it ships.

Track your order: ${orderUrl(ctx)}

${CUSTOMER_FOOTER}`,
    };
  },

  shipped(ctx) {
    const o = ctx.order;
    const s = ctx.shipment;
    const track = s ? trackUrl(s.carrier, s.trackingNumber) : orderUrl(ctx);
    const eta = s?.eta ? ` Estimated delivery: <b>${fmtDate(s.eta)}</b>.` : "";
    return {
      subject: `Your stickers shipped (${o.number})`,
      html: layout(
        "They're on the way.",
        h1("Your stickers are on the way") +
          p(`Good news, ${esc(firstName(o.name))}: order <b>${o.number}</b> just shipped.${eta}`) +
          (s ? p(`${esc(s.carrier)} tracking number: <b>${esc(s.trackingNumber)}</b>`) : "") +
          button(track, "Track your package"),
        CUSTOMER_FOOTER,
      ),
      text: `Good news, ${firstName(o.name)}: order ${o.number} just shipped.${s?.eta ? ` Estimated delivery: ${fmtDate(s.eta)}.` : ""}
${s ? `${s.carrier} tracking number: ${s.trackingNumber}\n` : ""}
Track your package: ${track}

${CUSTOMER_FOOTER}`,
    };
  },

  delivered(ctx) {
    const o = ctx.order;
    return {
      subject: `Delivered: ${o.number}`,
      html: layout(
        "Enjoy your stickers!",
        h1("Delivered!") +
          p(`Order <b>${o.number}</b> was delivered. We hope you love them, ${esc(firstName(o.name))}.`) +
          p("Need more? You can reorder from your account anytime.") +
          button(orderUrl(ctx), "View your order"),
        CUSTOMER_FOOTER,
      ),
      text: `Order ${o.number} was delivered. We hope you love them, ${firstName(o.name)}.

Need more? You can reorder from your account anytime: ${orderUrl(ctx)}

${CUSTOMER_FOOTER}`,
    };
  },

  cancelled(ctx) {
    const o = ctx.order;
    return {
      subject: `Order ${o.number} was cancelled`,
      html: layout(
        "Your order was cancelled.",
        h1("Order cancelled") +
          p(`Hi ${esc(firstName(o.name))}, order <b>${o.number}</b> was cancelled.`) +
          p("If you have questions, or didn't expect this, just reply to this email."),
        CUSTOMER_FOOTER,
      ),
      text: `Hi ${firstName(o.name)}, order ${o.number} was cancelled.

If you have questions, or didn't expect this, just reply to this email.`,
    };
  },

  staff_new_order(ctx) {
    const o = ctx.order;
    const flags = [
      ctx.items.some((i) => i.designHelp) && "DESIGN HELP",
      ctx.items.some((i) => i.enhance) && "IMAGE ENHANCEMENT (Topaz)",
      o.isRush && "RUSH",
    ].filter(Boolean) as string[];
    return {
      subject: `New order ${o.number}: ${money(o.totalCents)}${flags.length ? ` · ${flags.join(" · ")}` : ""}`,
      html: layout(
        `${o.name} · ${money(o.totalCents)}`,
        h1(`New order ${o.number}`) +
          (flags.length ? p(`<b style="color:${C.red}">${flags.map(esc).join(" · ")}</b>`) : "") +
          p(`<b>${esc(o.name)}</b>${o.company ? ` (${esc(o.company)})` : ""}<br>${esc(o.email)}${o.phone ? ` · ${esc(o.phone)}` : ""}`) +
          itemsTable(ctx, true) +
          button(adminUrl(ctx), "Open order"),
        "Staff alert from StickerStatusDirect.com.",
      ),
      text: `New order ${o.number}: ${money(o.totalCents)}
${flags.length ? flags.join(" · ") + "\n" : ""}
${o.name}${o.company ? ` (${o.company})` : ""}
${o.email}${o.phone ? ` · ${o.phone}` : ""}

${itemsText(ctx)}

Open order: ${adminUrl(ctx)}`,
    };
  },

  staff_changes_requested(ctx) {
    const o = ctx.order;
    const v = ctx.proof?.version ?? 1;
    const note = ctx.proof?.customerNote ?? "";
    return {
      subject: `Changes requested on ${o.number} (proof v${v})`,
      html: layout(
        note.slice(0, 90),
        h1(`Changes requested on ${o.number}`) +
          p(`${esc(o.name)} asked for changes on proof v${v}:`) +
          quote("Customer's note:", note) +
          button(adminUrl(ctx), "Open order and send a revised proof"),
        "Staff alert from StickerStatusDirect.com.",
      ),
      text: `${o.name} asked for changes on proof v${v} of ${o.number}:

"${note}"

Open order: ${adminUrl(ctx)}`,
    };
  },

  staff_approved(ctx) {
    const o = ctx.order;
    const due = o.dueAt ? fmtDate(o.dueAt) : "no due date";
    return {
      subject: `${o.number} approved${o.isRush ? " · RUSH" : ""}, due ${due}`,
      html: layout(
        `Proof v${ctx.proof?.version ?? 1} approved`,
        h1(`${o.number} approved`) +
          p(`${esc(o.name)} approved proof v${ctx.proof?.version ?? 1}. It's locked as the production artwork and the order is in the production queue.`) +
          p(`<b>Due ${esc(due)}</b>${o.isRush ? ` · <b style="color:${C.red}">RUSH</b>` : ""}`) +
          itemsTable(ctx, false) +
          button(adminUrl(ctx), "Open order"),
        "Staff alert from StickerStatusDirect.com.",
      ),
      text: `${o.name} approved proof v${ctx.proof?.version ?? 1} of ${o.number}. Due ${due}${o.isRush ? " · RUSH" : ""}.

${itemsText(ctx)}

Open order: ${adminUrl(ctx)}`,
    };
  },
};

export const isEmailKind = (k: string): k is EmailKind => k in builders;

export function renderEmail(kind: EmailKind, ctx: EmailContext): RenderedEmail {
  return builders[kind](ctx);
}
