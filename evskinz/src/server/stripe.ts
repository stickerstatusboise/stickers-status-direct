import Stripe from "stripe";
import { simulatedPayments, type Payments } from "./checkout";
import type { Db } from "./db/types";
import { payMode } from "./env";

let client: Stripe | null = null;
export function stripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  const local = process.env.STRIPE_API_HOST?.split(":"); // stand-in server for local tests only
  return (client ??= new Stripe(key, local ? { host: local[0], port: Number(local[1]), protocol: "http" } : {}));
}
export const getPayments = (db: Db): Payments => (payMode() === "simulated" ? simulatedPayments(db) : stripePayments());

export function stripePayments(): Payments {
  return {
    async create(a) {
      const s = stripe();
      const coupon = a.discountCents ? await s.coupons.create({ amount_off: a.discountCents, currency: "usd", duration: "once", name: a.discountName || "Discount", max_redemptions: 1 }, { idempotencyKey: `coupon-${a.checkoutId}` }) : null;
      const taxed = process.env.STRIPE_TAX_ENABLED === "true";
      // Payment methods aren't listed here, so Stripe shows cards, Apple Pay, Google Pay and Link where supported
      const session = await s.checkout.sessions.create({
        mode: "payment", customer_email: a.email, client_reference_id: a.checkoutId, metadata: { checkoutId: a.checkoutId }, payment_intent_data: { metadata: { checkoutId: a.checkoutId } },
        line_items: a.lines.map((l) => ({ quantity: l.qty, price_data: { currency: "usd", unit_amount: l.unitCents, ...(taxed ? { tax_behavior: "exclusive" as const } : {}), product_data: { name: l.name, description: l.description.slice(0, 500) || undefined } } })),
        ...(coupon ? { discounts: [{ coupon: coupon.id }] } : {}),
        shipping_address_collection: { allowed_countries: ["US"] }, phone_number_collection: { enabled: true },
        shipping_options: [{ shipping_rate_data: { type: "fixed_amount", display_name: a.shipping.name, fixed_amount: { amount: a.shipping.cents, currency: "usd" }, ...(taxed ? { tax_behavior: "exclusive" as const } : {}) } }],
        automatic_tax: { enabled: taxed },
        success_url: `${a.origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`, cancel_url: `${a.origin}/checkout?canceled=1`,
      }, { idempotencyKey: `checkout-${a.checkoutId}` });
      if (!session.url) throw new Error("Stripe didn't return a checkout page");
      return { id: session.id, url: session.url };
    },
    async get(id) {
      if (!/^cs_[A-Za-z0-9_]+$/.test(id)) return null;
      const s = await stripe().checkout.sessions.retrieve(id).catch((e) => { if (e instanceof Stripe.errors.StripeInvalidRequestError) return null; throw e; });
      if (!s) return null;
      const ship = s.collected_information?.shipping_details, d = ship?.address;
      return { id: s.id, paid: s.payment_status === "paid", checkoutId: s.client_reference_id, subtotal: s.amount_subtotal, tax: s.total_details?.amount_tax ?? 0, total: s.amount_total, paymentIntentId: typeof s.payment_intent === "string" ? s.payment_intent : (s.payment_intent?.id ?? null), phone: s.customer_details?.phone ?? null,
        address: d ? { name: ship?.name ?? "", line1: d.line1 ?? "", line2: d.line2 ?? "", city: d.city ?? "", state: d.state ?? "", zip: d.postal_code ?? "" } : null };
    },
  };
}
/** Same key twice = same refund, so a double click can't pay back twice */
export const stripeRefund = async (paymentIntentId: string, amount: number, refundId: string) => (await stripe().refunds.create({ payment_intent: paymentIntentId, amount }, { idempotencyKey: `refund-${refundId}` })).id;
