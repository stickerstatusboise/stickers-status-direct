/**
 * Read-only queries for staff pages. Callers must check the staff role first (requireStaff).
 */
import { asc, desc, eq, inArray } from "drizzle-orm";
import type { ArtKey } from "@/lib/catalog";
import { customers, emails, files, internalNotes, orderEvents, orderItems, orders, proofs } from "./db/schema";
import type { Db } from "./db/types";
import { getOrderDetail } from "./queries";

/** Every order, newest first, with its first item and thumbnail art, for the admin table. */
export async function listAdminOrders(db: Db) {
  const rows = await db.select().from(orders).orderBy(desc(orders.createdAt));
  const ids = rows.map((o) => o.id);
  if (!ids.length) return [];
  const [items, artFiles, approvedProofs] = await Promise.all([
    db.select().from(orderItems).where(inArray(orderItems.orderId, ids)).orderBy(asc(orderItems.position)),
    db
      .select({
        orderId: files.orderId,
        sampleArt: files.sampleArt,
        kind: files.kind,
      })
      .from(files)
      .where(inArray(files.orderId, ids)),
    db.select({ orderId: proofs.orderId, fileId: proofs.fileId }).from(proofs).where(inArray(proofs.orderId, ids)),
  ]);
  return rows.map((order) => {
    const art = artFiles.find((f) => f.orderId === order.id && f.kind !== "proof" && f.sampleArt)?.sampleArt ?? null;
    return {
      order,
      first: items.find((i) => i.orderId === order.id) ?? null,
      itemCount: items.filter((i) => i.orderId === order.id).length,
      proofCount: approvedProofs.filter((p) => p.orderId === order.id).length,
      art: art as ArtKey | null,
    };
  });
}

export type AdminOrderRow = Awaited<ReturnType<typeof listAdminOrders>>[number];

/** Everything the staff order page shows, including staff-only notes, the full activity log and email status. */
export async function getAdminOrder(db: Db, number: string) {
  const d = await getOrderDetail(db, number);
  if (!d) return null;
  const [notes, events, [customer], sentEmails] = await Promise.all([
    db.select().from(internalNotes).where(eq(internalNotes.orderId, d.order.id)).orderBy(asc(internalNotes.createdAt)),
    db.select().from(orderEvents).where(eq(orderEvents.orderId, d.order.id)).orderBy(asc(orderEvents.createdAt)),
    db.select().from(customers).where(eq(customers.id, d.order.customerId)),
    db.select().from(emails).where(eq(emails.orderId, d.order.id)).orderBy(asc(emails.createdAt)),
  ]);
  return {
    ...d,
    notes,
    allEvents: events,
    customer: customer ?? null,
    emails: sentEmails,
  };
}

export type AdminOrder = NonNullable<Awaited<ReturnType<typeof getAdminOrder>>>;
