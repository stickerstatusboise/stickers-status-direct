import { and, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { OPEN_STATUSES } from "@/lib/status";
import * as t from "./db/schema";
import type { Db } from "./db/types";

/** Sales numbers for the dashboard. Counts real orders only, unless `test` is on. Net of refunds; tax excluded. */
export async function salesReport(db: Db, days: number, test = false) {
  const since = new Date(Date.now() - days * 86400_000), modes = test ? (["test", "simulated"] as const) : (["live"] as const);
  const os = (await db.select().from(t.orders).where(and(gte(t.orders.createdAt, since), inArray(t.orders.mode, [...modes])))).filter((o) => o.status !== "cancelled" || o.refundedCents < o.totalCents);
  const items = os.length ? await db.select().from(t.orderItems).where(inArray(t.orderItems.orderId, os.map((o) => o.id))) : [];
  const net = (o: t.Order) => Math.max(0, o.totalCents - o.taxCents - o.refundedCents);
  const revenue = os.reduce((s, o) => s + net(o), 0);
  const top = (key: (i: t.OrderItem) => string | null) => {
    const m = new Map<string, { units: number; cents: number }>();
    for (const i of items) { const k = key(i); if (k) { const e = m.get(k) ?? { units: 0, cents: 0 }; m.set(k, { units: e.units + i.qty, cents: e.cents + i.lineCents }); } }
    return [...m].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.cents - a.cents).slice(0, 5);
  };
  // Buckets are Boise calendar days, so "today" means today in the shop
  const key = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/Boise" });
  const buckets = new Map<string, number>();
  for (let i = days - 1; i >= 0; i--) buckets.set(key(new Date(Date.now() - i * 86400_000)), 0);
  for (const o of os) { const k = key(o.createdAt); if (buckets.has(k)) buckets.set(k, buckets.get(k)! + net(o)); }
  const [[carts], [open]] = await Promise.all([
    db.select({ all: sql<number>`count(*)::int`, bought: sql<number>`count(${t.carts.convertedAt})::int` }).from(t.carts).where(and(gte(t.carts.createdAt, since), sql`(${isNotNull(t.carts.convertedAt)} or exists (select 1 from ${t.cartItems} where ${t.cartItems.cartId} = ${t.carts.id}))`)),
    db.select({ n: sql<number>`count(*)::int` }).from(t.orders).where(and(inArray(t.orders.status, OPEN_STATUSES), inArray(t.orders.mode, [...modes]))),
  ]);
  return {
    revenue, orders: os.length, average: os.length ? Math.round(revenue / os.length) : 0, open: open.n, carts,
    customCents: items.filter((i) => i.kind === "custom").reduce((s, i) => s + i.lineCents, 0), designFeeCents: items.reduce((s, i) => s + i.designFeeCents, 0),
    models: top((i) => i.snapshot.modelName), locations: top((i) => i.snapshot.locationName), designs: top((i) => (i.kind === "premade" ? i.snapshot.designName : null)),
    daily: [...buckets].map(([date, cents]) => ({ date, cents })),
  };
}
export const openByStatus = (db: Db) => db.select({ status: t.orders.status, n: sql<number>`count(*)::int` }).from(t.orders).groupBy(t.orders.status);
