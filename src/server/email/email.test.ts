import { asc, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as s from "../db/schema";
import { resetDatabase, seedDatabase } from "../db/seed";
import type { Db } from "../db/types";
import { approveProof, OrderRuleError, requestChanges, sendProof, transitionOrder, type Actor } from "../orders";
import { createTestDb } from "../test/db";
import { canDownload } from "../uploads";
import type { Mailer, OutgoingEmail } from "./mailer";
import { deliverEmails, MAX_ATTEMPTS } from "./outbox";
import { CUSTOMER_EMAILS, renderEmail, STAFF_EMAILS, type EmailContext } from "./templates";

const customer: Actor = { type: "customer", name: "Customer" };
const staff: Actor = { type: "staff", name: "Staff" };
const OPTS = { siteUrl: "https://shop.test", shopEmail: "shop@example.com" };
let db: Db;

/** Records what would have been sent; can be told to fail. */
function fakeMailer() {
  const sent: OutgoingEmail[] = [];
  let failing = false;
  const mailer: Mailer = {
    async send(m) {
      if (failing) throw new Error("Email service is down");
      sent.push(m);
      return { id: `msg_${sent.length}` };
    },
  };
  return { mailer, sent, fail: (on: boolean) => (failing = on) };
}

const order = async (number: string) => (await db.select().from(s.orders).where(eq(s.orders.number, number)))[0];
const emailsOf = (orderId: string) => db.select().from(s.emails).where(eq(s.emails.orderId, orderId)).orderBy(asc(s.emails.createdAt));

/** A ready proof file uploaded by staff for the order. */
async function proofFile(orderId: string, name = "proof.pdf") {
  const [f] = await db
    .insert(s.files)
    .values({ kind: "proof", bucket: "proofs", path: `orders/x/${crypto.randomUUID()}/${name}`, originalName: name, ext: "pdf", sizeBytes: 1000, status: "ready", orderId })
    .returning();
  return f;
}

beforeAll(async () => {
  ({ db } = await createTestDb());
}, 60_000);

beforeEach(async () => {
  await resetDatabase(db);
  await seedDatabase(db);
});

describe("email templates", () => {
  const ctx: EmailContext = {
    siteUrl: "https://shop.test",
    order: {
      number: "SSD-1061",
      name: "Riley <b>Park</b>",
      email: "riley@example.com",
      phone: "208-555-0100",
      company: null,
      shipAddress: { line1: "1 Main St", city: "Boise", state: "ID", zip: "83702" },
      shipMethod: "standard",
      subtotalCents: 10000,
      shippingCents: 0,
      taxCents: 600,
      totalCents: 10600,
      isRush: false,
      dueAt: new Date("2026-12-22T00:00:00Z"),
    },
    items: [
      { productId: "die-cut", shape: "diecut", material: "gloss", widthIn: 3, heightIn: 3, qty: 250, priceCents: 10000, designHelp: false, enhance: true, rush: false },
    ],
    proof: { version: 2, staffMessage: "Bigger text <now>", customerNote: "Make the text bigger" },
    shipment: { carrier: "USPS", trackingNumber: "9400 1000", eta: null },
  };

  it("renders every email with a subject, HTML and plain text", () => {
    for (const kind of [...CUSTOMER_EMAILS, ...STAFF_EMAILS]) {
      const m = renderEmail(kind, ctx);
      expect(m.subject, kind).toContain("SSD-1061");
      expect(m.html, kind).toContain("<!doctype html>");
      expect(m.text.length, kind).toBeGreaterThan(30);
    }
  });

  it("escapes names and messages so they can't inject HTML", () => {
    const m = renderEmail("proof_ready", ctx);
    expect(m.html).not.toContain("<b>Park</b>");
    expect(m.html).toContain("Bigger text &lt;now&gt;");
    expect(renderEmail("staff_new_order", ctx).html).toContain("Riley &lt;b&gt;Park&lt;/b&gt;");
  });

  it("links customers to their proof and staff to the admin order page", () => {
    expect(renderEmail("proof_ready", ctx).html).toContain("https://shop.test/account/orders/SSD-1061#proof");
    expect(renderEmail("proof_ready", ctx).subject).toBe("Your revised proof for SSD-1061 is ready");
    expect(renderEmail("staff_changes_requested", ctx).text).toContain("https://shop.test/admin/orders/SSD-1061");
    expect(renderEmail("shipped", ctx).html).toContain("9400 1000");
  });

  it("never names Topaz to customers, but tells staff about paid enhancement", () => {
    for (const kind of CUSTOMER_EMAILS) expect(JSON.stringify(renderEmail(kind, ctx))).not.toMatch(/topaz/i);
    expect(renderEmail("staff_new_order", ctx).subject).toMatch(/IMAGE ENHANCEMENT \(Topaz\)/);
  });
});

describe("email outbox", () => {
  it("queues nothing for the sample data", async () => {
    expect(await db.select().from(s.emails)).toHaveLength(0);
  });

  it("sends the proof email once, with the staff message, and marks the notification emailed", async () => {
    const o = await order("SSD-1059");
    await sendProof(db, o.id, { fileId: (await proofFile(o.id)).id, staffMessage: "Here you go!" }, staff);
    const m = fakeMailer();
    expect(await deliverEmails(db, m.mailer, OPTS)).toEqual({ sent: 1, failed: 0, skipped: 0 });
    expect(m.sent[0].to).toBe(o.email);
    expect(m.sent[0].subject).toBe(`Your proof for ${o.number} is ready`);
    expect(m.sent[0].html).toContain("Here you go!");
    expect(m.sent[0].replyTo).toBe("shop@example.com");
    expect(m.sent[0].idempotencyKey).toMatch(/^email-/);
    const [n] = await db.select().from(s.notifications).where(eq(s.notifications.orderId, o.id));
    expect(n.emailMessageId).toBe("msg_1");
    // Nothing left to send
    expect(await deliverEmails(db, m.mailer, OPTS)).toEqual({ sent: 0, failed: 0, skipped: 0 });
  });

  it("retries after the email service fails, then gives up after 5 tries", async () => {
    const o = await order("SSD-1059");
    await sendProof(db, o.id, {}, staff);
    const m = fakeMailer();
    m.fail(true);
    expect((await deliverEmails(db, m.mailer, OPTS)).failed).toBe(1);
    expect((await emailsOf(o.id))[0]).toMatchObject({ status: "failed", attempts: 1, lastError: "Email service is down" });
    m.fail(false);
    expect((await deliverEmails(db, m.mailer, OPTS)).sent).toBe(1);
    expect((await emailsOf(o.id))[0]).toMatchObject({ status: "sent", attempts: 2 });

    await sendProof(db, (await order("SSD-1053")).id, {}, staff);
    m.fail(true);
    for (let i = 0; i < MAX_ATTEMPTS + 2; i++) await deliverEmails(db, m.mailer, OPTS);
    const [e] = await emailsOf((await order("SSD-1053")).id);
    expect([e.status, e.attempts]).toEqual(["failed", MAX_ATTEMPTS]);
  });

  it("tells the shop about change requests and approvals, and the customer about approval once", async () => {
    const o57 = await order("SSD-1057");
    await requestChanges(db, o57.id, "Darker red please", customer);
    const o56 = await order("SSD-1056");
    await approveProof(db, o56.id, customer);
    const m = fakeMailer();
    await deliverEmails(db, m.mailer, OPTS);
    const bySubject = m.sent.map((e) => [e.to, e.subject]);
    expect(bySubject).toContainEqual(["shop@example.com", "Changes requested on SSD-1057 (proof v2)"]);
    expect(bySubject).toContainEqual([o56.email, "Proof approved: SSD-1056 is being made"]);
    expect(bySubject.find(([, sub]) => sub.startsWith("SSD-1056 approved"))?.[0]).toBe("shop@example.com");
    expect(m.sent.find((e) => e.subject.startsWith("Changes requested"))!.html).toContain("Darker red please");
    // Staff alerts reply to the customer
    expect(m.sent.find((e) => e.subject.startsWith("Changes requested"))!.replyTo).toBe(o57.email);
    expect(m.sent).toHaveLength(3);
  });

  it("skips staff alerts when no shop email is set, without blocking customer emails", async () => {
    const o = await order("SSD-1057");
    await requestChanges(db, o.id, "Bigger", customer);
    await sendProof(db, o.id, {}, staff);
    const m = fakeMailer();
    expect(await deliverEmails(db, m.mailer, { ...OPTS, shopEmail: null })).toEqual({ sent: 1, failed: 0, skipped: 1 });
    expect((await emailsOf(o.id)).map((e) => e.status)).toEqual(["skipped", "sent"]);
  });

  it("doesn't email behind-the-scenes steps or a move back into production", async () => {
    const o = await order("SSD-1056");
    await approveProof(db, o.id, customer);
    await transitionOrder(db, o.id, "qc", staff);
    await transitionOrder(db, o.id, "production", staff, "Back to the press: re-cut");
    expect((await emailsOf(o.id)).map((e) => e.kind)).toEqual(["production", "staff_approved"]);
  });
});

describe("proof files", () => {
  it("only accepts this order's ready, unsent proof file", async () => {
    const o = await order("SSD-1059");
    const other = await order("SSD-1053");
    await expect(sendProof(db, o.id, { fileId: (await proofFile(other.id)).id }, staff)).rejects.toThrow(OrderRuleError);
    const [art] = await db.select().from(s.files).where(eq(s.files.orderId, o.id));
    await expect(sendProof(db, o.id, { fileId: art.id }, staff)).rejects.toThrow(/isn't ready/);
    const f = await proofFile(o.id);
    await sendProof(db, o.id, { fileId: f.id }, staff);
    await requestChanges(db, o.id, "Change it", customer);
    await expect(sendProof(db, o.id, { fileId: f.id }, staff)).rejects.toThrow(/already sent/);
  });

  it("lets the customer download a proof only after it's sent", async () => {
    const o = await order("SSD-1059");
    const [owner] = await db.select().from(s.customers).where(eq(s.customers.id, o.customerId));
    const f = await proofFile(o.id);
    expect(await canDownload(db, owner, f)).toBe(false);
    await sendProof(db, o.id, { fileId: f.id }, staff);
    expect(await canDownload(db, owner, f)).toBe(true);
  });
});
