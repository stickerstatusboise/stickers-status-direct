/** Order workflow: status moves, proofs, notes, shipping, refunds. Every change is logged and emailed when customers care. */
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { money } from "@/lib/format";
import { isProduction, productionBlock, STATUS, type GateItem, type OrderStatus } from "@/lib/status";
import * as t from "./db/schema";
import type { Db } from "./db/types";
import { sendEmail } from "./email";
import { UserError } from "./errors";

export async function orderDetail(db: Db, where: { id: string } | { number: string }) {
  const [order] = await db.select().from(t.orders).where("id" in where ? eq(t.orders.id, where.id) : eq(t.orders.number, where.number.trim().toUpperCase()));
  if (!order) return null;
  const items = await db.select().from(t.orderItems).where(eq(t.orderItems.orderId, order.id)).orderBy(asc(t.orderItems.position));
  const ids = items.map((i) => i.id), reqIds = items.flatMap((i) => (i.requestId ? [i.requestId] : []));
  const [proofRows, events, notes, refundRows, requests, reviewed] = await Promise.all([
    ids.length ? db.select().from(t.proofs).where(inArray(t.proofs.orderItemId, ids)).orderBy(desc(t.proofs.version)) : [],
    db.select().from(t.orderEvents).where(eq(t.orderEvents.orderId, order.id)).orderBy(desc(t.orderEvents.createdAt)),
    db.select().from(t.internalNotes).where(eq(t.internalNotes.orderId, order.id)).orderBy(desc(t.internalNotes.createdAt)),
    db.select().from(t.refunds).where(eq(t.refunds.orderId, order.id)).orderBy(desc(t.refunds.createdAt)),
    reqIds.length ? db.select().from(t.designRequests).where(inArray(t.designRequests.id, reqIds)) : [],
    ids.length ? db.select({ id: t.reviews.orderItemId }).from(t.reviews).where(inArray(t.reviews.orderItemId, ids)) : [],
  ]);
  const full = items.map((i) => ({ ...i, proofs: proofRows.filter((p) => p.orderItemId === i.id), request: requests.find((r) => r.id === i.requestId) ?? null, reviewed: reviewed.some((r) => r.id === i.id) }));
  const gate: GateItem[] = full.map((i) => ({ kind: i.kind, latestProof: i.proofs[0]?.status ?? null }));
  return { order, items: full, events, notes, refunds: refundRows, block: productionBlock({ paymentStatus: order.paymentStatus, items: gate }), hasCustom: items.some((i) => i.kind === "custom"), hasProof: proofRows.length > 0 };
}
export type OrderDetail = NonNullable<Awaited<ReturnType<typeof orderDetail>>>;
const must = async (db: Db, id: string) => { const d = await orderDetail(db, { id }); if (!d) throw new UserError("Order not found."); return d; };

/** Stages customers get an email for (the rest just show on the tracker) */
const EMAILS: Partial<Record<OrderStatus, (o: t.Order) => string>> = {
  preparing: () => "Everything is approved and your order is moving into production.",
  shipped: (o) => `Your skins are on the way.${o.trackingNumber ? `\n\n${o.carrier ?? "Tracking"}: ${o.trackingNumber}` : ""}`,
  delivered: () => "Your order shows as delivered. The install guide for your skin is on the product page and in the box.",
  cancelled: () => "Your order has been cancelled. If you're owed a refund, we'll email you separately when it's sent.",
};

export async function setStatus(db: Db, orderId: string, status: OrderStatus, actor: string) {
  const d = await must(db, orderId);
  if (d.order.status === status) return;
  if (d.order.status === "cancelled") throw new UserError("This order is cancelled.");
  if (isProduction(status) && d.block) throw new UserError(d.block);
  const [o] = await db.update(t.orders).set({ status, ...(status === "shipped" ? { shippedAt: new Date() } : {}) }).where(and(eq(t.orders.id, orderId), eq(t.orders.status, d.order.status))).returning();
  if (!o) throw new UserError("Someone else just changed this order. Reload and try again.");
  await db.insert(t.orderEvents).values({ orderId, status, text: STATUS[status].label, actor });
  const mail = EMAILS[status];
  if (mail) await sendEmail(db, { to: o.email, subject: `Order ${o.number}: ${STATUS[status].label.toLowerCase()}`, body: `Hi ${o.name},\n\n${mail(o)}`, link: { label: "Track your order", path: `/track?order=${o.number}` } });
}

export async function ship(db: Db, orderId: string, carrier: string, tracking: string, actor: string) {
  if (!carrier.trim() || !tracking.trim()) throw new UserError("Enter the carrier and tracking number.");
  const d = await must(db, orderId);
  if (d.block) throw new UserError(d.block);
  await db.update(t.orders).set({ carrier: carrier.trim().slice(0, 40), trackingNumber: tracking.trim().slice(0, 80) }).where(eq(t.orders.id, orderId));
  if (d.order.status === "shipped") await db.insert(t.orderEvents).values({ orderId, text: `Tracking updated: ${carrier} ${tracking}`, actor });
  else await setStatus(db, orderId, "shipped", actor);
}

export async function sendProof(db: Db, itemId: string, fileId: string, note: string, actor: string) {
  const [item] = await db.select().from(t.orderItems).where(eq(t.orderItems.id, itemId));
  if (!item) throw new UserError("Item not found.");
  const d = await must(db, item.orderId);
  if (isProduction(d.order.status) || d.order.status === "cancelled") throw new UserError("This order is already past the proof stage.");
  const mine = d.items.find((i) => i.id === itemId)!.proofs;
  if (mine[0]?.status === "approved") throw new UserError("The customer already approved a proof for this item.");
  const [f] = await db.select().from(t.files).where(and(eq(t.files.id, fileId), eq(t.files.purpose, "proof"), eq(t.files.status, "ready")));
  if (!f) throw new UserError("Upload the proof file first.");
  const version = (mine[0]?.version ?? 0) + 1;
  await db.transaction(async (tx) => {
    await tx.insert(t.proofs).values({ orderItemId: itemId, version, fileId, staffNote: note.trim().slice(0, 2000) });
    await tx.update(t.orders).set({ status: "awaiting_approval" }).where(eq(t.orders.id, item.orderId));
    await tx.insert(t.orderEvents).values({ orderId: item.orderId, status: "awaiting_approval", text: `Proof v${version} sent for ${item.snapshot.productName}`, actor });
  });
  await sendEmail(db, { to: d.order.email, subject: `Your proof is ready: order ${d.order.number}`, body: `Hi ${d.order.name},\n\nYour artwork proof is ready to review. We won't print anything until you approve it.`, link: { label: "Review your proof", path: `/account/orders/${d.order.number}` } });
}

/** The customer's answer. Approving the last open proof moves the order into production by itself. */
export async function answerProof(db: Db, customerId: string, proofId: string, approve: boolean, note: string) {
  const [r] = await db.select({ p: t.proofs, i: t.orderItems, o: t.orders }).from(t.proofs).innerJoin(t.orderItems, eq(t.orderItems.id, t.proofs.orderItemId)).innerJoin(t.orders, eq(t.orders.id, t.orderItems.orderId)).where(and(eq(t.proofs.id, proofId), eq(t.orders.customerId, customerId)));
  if (!r) throw new UserError("Proof not found.");
  if (r.o.status === "cancelled" || r.p.status !== "sent") throw new UserError("This proof has already been answered.");
  const text = note.trim().slice(0, 2000);
  if (!approve) {
    if (!text) throw new UserError("Tell us what to change.");
    const used = (await db.select().from(t.proofs).where(and(eq(t.proofs.orderItemId, r.i.id), eq(t.proofs.status, "changes_requested")))).length;
    if (r.i.kind === "custom" && used >= r.i.revisionLimit) throw new UserError(`You've used the ${r.i.revisionLimit} revisions included with this design. Contact us and we'll sort out the next step.`);
  }
  await db.transaction(async (tx) => {
    const [done] = await tx.update(t.proofs).set({ status: approve ? "approved" : "changes_requested", customerNote: text, answeredAt: new Date() }).where(and(eq(t.proofs.id, proofId), eq(t.proofs.status, "sent"))).returning();
    if (!done) throw new UserError("This proof has already been answered.");
    await tx.insert(t.orderEvents).values({ orderId: r.o.id, status: approve ? null : "designing", text: approve ? `Proof v${r.p.version} approved for ${r.i.snapshot.productName}` : `Changes requested on proof v${r.p.version}: ${text}`, actor: "Customer" });
    if (!approve) await tx.update(t.orders).set({ status: "designing" }).where(eq(t.orders.id, r.o.id));
  });
  if (approve && !(await must(db, r.o.id)).block) await setStatus(db, r.o.id, "preparing", "System");
}

export async function addNote(db: Db, orderId: string, text: string, author: string) {
  if (!text.trim()) throw new UserError("Write a note first.");
  await db.insert(t.internalNotes).values({ orderId, text: text.trim().slice(0, 4000), author });
}
export async function allowRevision(db: Db, itemId: string, actor: string) {
  const [i] = await db.select().from(t.orderItems).where(eq(t.orderItems.id, itemId));
  if (!i) return;
  await db.update(t.orderItems).set({ revisionLimit: i.revisionLimit + 1 }).where(eq(t.orderItems.id, itemId));
  await db.insert(t.orderEvents).values({ orderId: i.orderId, text: `Revision limit raised to ${i.revisionLimit + 1}`, actor, customerVisible: false });
}

/** Reserves the amount first, then calls Stripe, so two people can't refund the same money. */
export async function refundOrder(db: Db, orderId: string, amountCents: number, reason: string, actor: string, send: (pi: string, cents: number, refundId: string) => Promise<string>) {
  const r = await db.transaction(async (tx) => {
    const [o] = await tx.select().from(t.orders).where(eq(t.orders.id, orderId)).for("update");
    if (!o) throw new UserError("Order not found.");
    if (o.mode === "simulated" || !o.stripePaymentIntentId) throw new UserError("This order wasn't paid through Stripe, so there's nothing to refund.");
    if (!Number.isInteger(amountCents) || amountCents <= 0) throw new UserError("Enter an amount to refund.");
    if (amountCents > o.totalCents - o.refundedCents) throw new UserError(`Only ${money(o.totalCents - o.refundedCents)} is left to refund.`);
    const refundedCents = o.refundedCents + amountCents;
    await tx.update(t.orders).set({ refundedCents, paymentStatus: refundedCents === o.totalCents ? "refunded" : "partially_refunded" }).where(eq(t.orders.id, orderId));
    const [row] = await tx.insert(t.refunds).values({ orderId, amountCents, reason: reason.slice(0, 500), createdBy: actor }).returning();
    return { o, row };
  });
  try {
    const stripeRefundId = await send(r.o.stripePaymentIntentId!, amountCents, r.row.id);
    await db.update(t.refunds).set({ status: "done", stripeRefundId }).where(eq(t.refunds.id, r.row.id));
  } catch (e) {
    console.error("[refund]", e);
    await db.transaction(async (tx) => {
      const [o] = await tx.select().from(t.orders).where(eq(t.orders.id, orderId)).for("update");
      const left = o.refundedCents - amountCents;
      await tx.update(t.orders).set({ refundedCents: left, paymentStatus: left ? "partially_refunded" : "paid" }).where(eq(t.orders.id, orderId));
      await tx.update(t.refunds).set({ status: "failed" }).where(eq(t.refunds.id, r.row.id));
    });
    throw new UserError("Stripe didn't accept the refund, so nothing was sent. Check the payment in your Stripe dashboard.");
  }
  await db.insert(t.orderEvents).values({ orderId, text: `Refunded ${money(amountCents)}`, actor });
  await sendEmail(db, { to: r.o.email, subject: `Refund for order ${r.o.number}`, body: `Hi ${r.o.name},\n\nWe've refunded ${money(amountCents)} to your original payment method. Banks usually take a few business days to show it.` });
}
