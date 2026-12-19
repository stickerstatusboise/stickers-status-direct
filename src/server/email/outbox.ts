/**
 * The email outbox. Order actions queue a row (in the same transaction as the change, so it's queued exactly once);
 * deliverEmails() sends whatever is waiting. It runs right after each request, and daily as a safety net.
 */
import { and, asc, desc, eq, inArray, lt, or, sql } from "drizzle-orm";
import { emails, notifications, orderItems, orders, proofs, shipments } from "../db/schema";
import type { Db } from "../db/types";
import type { Mailer } from "./mailer";
import { isEmailKind, renderEmail, type EmailContext, type EmailKind } from "./templates";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export const MAX_ATTEMPTS = 5;

/** Queue an email to the order's customer. */
export async function queueCustomerEmail(
  tx: Tx | Db,
  input: {
    orderId: string;
    to: string;
    kind: EmailKind;
    notificationId?: string;
  },
) {
  await tx.insert(emails).values({
    orderId: input.orderId,
    notificationId: input.notificationId,
    audience: "customer",
    kind: input.kind,
    toEmail: input.to,
  });
}

/** Queue an alert to the shop (sent to SHOP_EMAIL). */
export async function queueStaffEmail(tx: Tx | Db, input: { orderId: string; kind: EmailKind }) {
  await tx.insert(emails).values({ orderId: input.orderId, audience: "staff", kind: input.kind });
}

async function loadContext(db: Db, orderId: string, siteUrl: string): Promise<EmailContext | null> {
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId));
  if (!order) return null;
  const [items, [proof], [shipment]] = await Promise.all([
    db.select().from(orderItems).where(eq(orderItems.orderId, orderId)).orderBy(asc(orderItems.position)),
    db.select().from(proofs).where(eq(proofs.orderId, orderId)).orderBy(desc(proofs.version)).limit(1),
    db.select().from(shipments).where(eq(shipments.orderId, orderId)).orderBy(desc(shipments.shippedAt)).limit(1),
  ]);
  return {
    siteUrl,
    order,
    items,
    proof: proof
      ? {
          version: proof.version,
          staffMessage: proof.staffMessage,
          customerNote: proof.customerNote,
        }
      : null,
    shipment: shipment ?? null,
  };
}

export interface DeliverOptions {
  siteUrl: string;
  /** Where staff alerts go; staff emails are skipped when there's none. */
  shopEmail: string | null;
  limit?: number;
}

/**
 * Send waiting emails. Rows are claimed first (so two runs at once never send the same email) and each send carries
 * an idempotency key, so even a crash between "sent" and "marked sent" can't email someone twice.
 */
export async function deliverEmails(db: Db, mailer: Mailer, opts: DeliverOptions) {
  const waiting = db
    .select({ id: emails.id })
    .from(emails)
    .where(
      and(
        lt(emails.attempts, MAX_ATTEMPTS),
        or(
          inArray(emails.status, ["pending", "failed"]),
          // A run that died mid-send: try again after 10 minutes
          and(eq(emails.status, "sending"), lt(emails.claimedAt, sql`now() - interval '10 minutes'`)),
        ),
      ),
    )
    .orderBy(asc(emails.createdAt))
    .limit(opts.limit ?? 25)
    .for("update", { skipLocked: true });
  const claimed = await db
    .update(emails)
    .set({
      status: "sending",
      attempts: sql`${emails.attempts} + 1`,
      claimedAt: sql`now()`,
    })
    .where(inArray(emails.id, waiting))
    .returning();

  const result = { sent: 0, failed: 0, skipped: 0 };
  for (const row of claimed) {
    const skip = async (why: string) => {
      await db.update(emails).set({ status: "skipped", lastError: why }).where(eq(emails.id, row.id));
      result.skipped++;
    };
    const to = row.audience === "staff" ? opts.shopEmail : row.toEmail;
    if (!to) {
      await skip(row.audience === "staff" ? "No SHOP_EMAIL set" : "No address");
      continue;
    }
    if (!isEmailKind(row.kind)) {
      await skip(`Unknown email kind ${row.kind}`);
      continue;
    }
    const ctx = row.orderId ? await loadContext(db, row.orderId, opts.siteUrl) : null;
    if (!ctx) {
      await skip("Order not found");
      continue;
    }
    try {
      const msg = renderEmail(row.kind, ctx);
      const { id } = await mailer.send({
        to,
        ...msg,
        replyTo: row.audience === "customer" ? (opts.shopEmail ?? undefined) : ctx.order.email,
        idempotencyKey: `email-${row.id}`,
      });
      await db
        .update(emails)
        .set({
          status: "sent",
          providerId: id,
          sentAt: new Date(),
          lastError: null,
        })
        .where(eq(emails.id, row.id));
      if (row.notificationId) await db.update(notifications).set({ emailedAt: new Date(), emailMessageId: id }).where(eq(notifications.id, row.notificationId));
      result.sent++;
    } catch (e) {
      await db
        .update(emails)
        .set({
          status: "failed",
          lastError: String(e instanceof Error ? e.message : e).slice(0, 500),
        })
        .where(eq(emails.id, row.id));
      result.failed++;
    }
  }
  return result;
}
