/**
 * Cart → payment → order.
 * createCheckout re-checks and re-prices everything, freezes it in a `checkouts` row and opens Stripe.
 * fulfillCheckout runs from the webhook or the success page, whichever is first, and creates the order exactly once.
 */
import { and, eq, sql } from "drizzle-orm";
import { EMAIL_RE } from "@/lib/format";
import type { PriceCode, Priced } from "@/lib/pricing";
import type { Actor } from "./auth/actor";
import { findCode, loadCart, type CartLine } from "./cart";
import * as t from "./db/schema";
import type { Db } from "./db/types";
import type { PayMode } from "./env";
import { UserError } from "./errors";
import { sendEmail } from "./email";

export interface PaySession { id: string; paid: boolean; checkoutId: string | null; subtotal: number | null; tax: number; total: number | null; paymentIntentId: string | null; address: t.Address | null; phone: string | null }
export interface Payments {
  create(a: { checkoutId: string; email: string; lines: { name: string; description: string; unitCents: number; qty: number }[]; discountCents: number; discountName: string; shipping: { name: string; cents: number }; origin: string }): Promise<{ id: string; url: string }>;
  get(id: string): Promise<PaySession | null>;
}
interface Payload { name: string; lines: CartLine[]; priced: Priced; code: PriceCode | null; shippingName: string }

export interface CheckoutInput { email: string; name: string; rateId?: string; code?: string; fitmentOk: boolean; remindOk: boolean }

export async function createCheckout(db: Db, pay: Payments, a: Actor, input: CheckoutInput, mode: PayMode, origin: string) {
  if (mode === "off") throw new UserError("Checkout isn't open yet. Payments haven't been connected.");
  const email = input.email.trim().toLowerCase(), name = input.name.trim().slice(0, 100);
  if (!name) throw new UserError("Please enter your name.");
  if (!EMAIL_RE.test(email)) throw new UserError("Please enter a valid email address.");
  if (!input.fitmentOk) throw new UserError("Please confirm that the vehicle on each item is yours.");
  const code = input.code?.trim() ? await findCode(db, input.code) : null;
  const { cart, lines, priced, rate, blocked } = await loadCart(db, a, { rateId: input.rateId, code, mode });
  if (!cart || !lines.length) throw new UserError("Your cart is empty.");
  if (blocked) throw new UserError("Something in your cart can't be ordered. Go back to your cart to fix it.");
  if (!rate) throw new UserError("No shipping method is available right now.");
  if (code && !priced.codeDiscountCents && code.kind !== "free_shipping") throw new UserError("Your order doesn't meet the minimum for that code.");
  if (priced.totalCents < 50) throw new UserError("The total is too low to charge a card.");
  await db.update(t.carts).set({ email, remindOk: input.remindOk }).where(eq(t.carts.id, cart.id));
  const payload: Payload = { name, lines, priced, code, shippingName: rate.name };
  const [co] = await db.insert(t.checkouts).values({ cartId: cart.id, customerId: a.customer?.id, email, mode, payload, totalCents: priced.totalCents }).returning();
  const discountCents = priced.bundleDiscountCents + priced.codeDiscountCents;
  const session = await pay.create({
    checkoutId: co.id, email, origin, discountCents, discountName: [...priced.bundles.map((b) => b.name), ...(priced.codeDiscountCents ? [code!.code] : [])].join(" + ").slice(0, 40),
    lines: lines.flatMap((l, i) => [
      { name: l.snapshot.productName, description: [l.snapshot.vehicle, l.snapshot.kitName, l.snapshot.designName, l.snapshot.variantName, l.snapshot.materialName].filter(Boolean).join(" · "), unitCents: priced.lines[i].unitCents, qty: l.qty },
      ...(l.price.designFeeCents ? [{ name: "Custom design", description: `Design work for ${l.snapshot.productName}`, unitCents: l.price.designFeeCents, qty: 1 }] : []),
    ]),
    shipping: { name: rate.name, cents: priced.shippingCents },
  });
  await db.update(t.checkouts).set({ stripeSessionId: session.id }).where(eq(t.checkouts.id, co.id));
  return { url: session.url, checkoutId: co.id };
}

export async function fulfillCheckout(db: Db, pay: Payments, sessionId: string): Promise<t.Order | null> {
  const s = await pay.get(sessionId);
  if (!s?.paid || !s.checkoutId) return null;
  const result = await db.transaction(async (tx) => {
    const [co] = await tx.select().from(t.checkouts).where(eq(t.checkouts.id, s.checkoutId!)).for("update");
    if (!co || co.stripeSessionId !== s.id) throw new Error("No checkout matches this payment");
    if (co.orderId) return { order: (await tx.select().from(t.orders).where(eq(t.orders.id, co.orderId)))[0], fresh: false };
    if (s.total != null && s.total - s.tax !== co.totalCents) {
      await tx.update(t.checkouts).set({ status: "mismatch" }).where(eq(t.checkouts.id, co.id));
      return { order: null, fresh: false, mismatch: `Checkout ${co.id}: paid ${s.total} (tax ${s.tax}), expected ${co.totalCents}` };
    }
    const p = co.payload as Payload;
    const ship: t.Address = s.address ?? { name: p.name, line1: "", line2: "", city: "", state: "", zip: "" };
    let [customer] = co.customerId ? await tx.select().from(t.customers).where(eq(t.customers.id, co.customerId)) : [];
    if (!customer) [customer] = await tx.insert(t.customers).values({ email: co.email, name: p.name, phone: s.phone }).onConflictDoUpdate({ target: t.customers.email, set: { name: sql`case when ${t.customers.name} = '' then excluded.name else ${t.customers.name} end` } }).returning();
    const [order] = await tx.insert(t.orders).values({
      customerId: customer.id, email: co.email, name: p.name, phone: s.phone, shipTo: ship, mode: co.mode, subtotalCents: p.priced.subtotalCents, bundleDiscountCents: p.priced.bundleDiscountCents, codeDiscountCents: p.priced.codeDiscountCents, discountCode: p.code?.code ?? null,
      shippingName: p.shippingName, shippingCents: p.priced.shippingCents, taxCents: s.tax, totalCents: s.total ?? co.totalCents, stripePaymentIntentId: s.paymentIntentId,
    }).returning();
    await tx.insert(t.orderItems).values(p.lines.map((l, i) => ({ orderId: order.id, position: i, kind: l.kind, ...l.ids, doc: l.doc, snapshot: l.snapshot, qty: l.qty, unitCents: p.priced.lines[i].unitCents, designFeeCents: l.price.designFeeCents, lineCents: p.priced.lines[i].lineCents, revisionLimit: l.revisionLimit })));
    for (const l of p.lines) if (l.ids.requestId) await tx.update(t.designRequests).set({ status: "paid", orderId: order.id, customerId: customer.id }).where(eq(t.designRequests.id, l.ids.requestId));
    if (p.code) await tx.update(t.discountCodes).set({ uses: sql`${t.discountCodes.uses} + 1` }).where(eq(t.discountCodes.code, p.code.code));
    await tx.insert(t.orderEvents).values({ orderId: order.id, status: "received", text: "Order placed and paid", actor: "Customer" });
    await tx.update(t.checkouts).set({ status: "completed", orderId: order.id }).where(eq(t.checkouts.id, co.id));
    // guest_hash is freed so this browser can start a new cart
    if (co.cartId) await tx.update(t.carts).set({ convertedAt: new Date(), guestHash: null }).where(and(eq(t.carts.id, co.cartId)));
    return { order, fresh: true };
  });
  // Outside the transaction so the "mismatch" mark is kept for staff to look at
  if (result.mismatch) throw new Error(result.mismatch);
  if (result.fresh && result.order) await sendEmail(db, { to: result.order.email, subject: `Order ${result.order.number} received`, body: `Thanks for your order, ${result.order.name}.\n\nWe have your payment and we'll email you as your order moves through the shop.`, link: { label: "View your order", path: `/track?order=${result.order.number}` } });
  return result.order;
}

/** Local development only: pretends the customer paid. env.payMode() never returns "simulated" in production. */
export function simulatedPayments(db: Db): Payments {
  return {
    create: async ({ checkoutId, origin }) => ({ id: `sim_${checkoutId}`, url: `${origin}/checkout/success?session_id=sim_${checkoutId}` }),
    get: async (id) => {
      const [co] = await db.select().from(t.checkouts).where(eq(t.checkouts.stripeSessionId, id));
      return co?.mode === "simulated" ? { id, paid: true, checkoutId: co.id, subtotal: null, tax: 0, total: co.totalCents, paymentIntentId: null, phone: null, address: { name: (co.payload as Payload).name, line1: "123 Demo Street", line2: "", city: "Boise", state: "ID", zip: "83702" } } : null;
    },
  };
}
