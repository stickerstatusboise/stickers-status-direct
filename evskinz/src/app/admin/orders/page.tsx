import { and, count, desc, eq, ilike, inArray, or, type SQL } from "drizzle-orm";
import Link from "next/link";
import { Empty, Head } from "@/components/admin/ui";
import { dayTime, money } from "@/lib/format";
import { OPEN_STATUSES, ORDER_STATUSES, staffLabel, type OrderStatus } from "@/lib/status";
import { requireStaff } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import * as t from "@/server/db/schema";

const SIZE = 50;
export default async function Orders({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; kind?: string; page?: string }> }) {
  await requireStaff("/admin/orders");
  const f = await searchParams, q = (f.q ?? "").trim().slice(0, 100), page = Math.max(1, Math.min(9999, Math.floor(Number(f.page)) || 1)), db = await getDb(), w: (SQL | undefined)[] = [];
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  if (q) w.push(or(ilike(t.orders.number, like), ilike(t.orders.name, like), ilike(t.orders.email, like), ilike(t.orders.trackingNumber, like)));
  if (ORDER_STATUSES.includes(f.status as OrderStatus)) w.push(eq(t.orders.status, f.status as OrderStatus));
  else if (f.status !== "all" && !q) w.push(inArray(t.orders.status, OPEN_STATUSES));
  if (f.kind === "custom") w.push(inArray(t.orders.id, db.select({ id: t.orderItems.orderId }).from(t.orderItems).where(eq(t.orderItems.kind, "custom"))));
  const [rows, [{ n }]] = await Promise.all([db.select().from(t.orders).where(and(...w)).orderBy(desc(t.orders.createdAt)).limit(SIZE).offset((page - 1) * SIZE), db.select({ n: count() }).from(t.orders).where(and(...w))]);
  const items = rows.length ? await db.select().from(t.orderItems).where(inArray(t.orderItems.orderId, rows.map((r) => r.id))) : [];
  const link = (p: number) => `/admin/orders?${new URLSearchParams({ ...(q && { q }), ...(f.status && { status: f.status }), ...(f.kind && { kind: f.kind }), page: String(p) })}`;
  return <><Head title="Orders" />
    <form className="mb-6 grid gap-3 sm:grid-cols-[1fr_14rem_12rem_auto]"><div><label className="label" htmlFor="q">Search</label><input id="q" name="q" type="search" defaultValue={q} placeholder="Order number, name, email or tracking" className="field" /></div><div><label className="label" htmlFor="status">Status</label><select id="status" name="status" defaultValue={f.status ?? ""} className="field"><option value="">Open orders</option><option value="all">All orders</option>{ORDER_STATUSES.map((s) => <option key={s} value={s}>{staffLabel(s)}</option>)}</select></div><div><label className="label" htmlFor="kind">Type</label><select id="kind" name="kind" defaultValue={f.kind ?? ""} className="field"><option value="">Any type</option><option value="custom">Custom designs</option></select></div><button className="btn btn-volt self-end">Filter</button></form>
    {rows.length ? <div className="overflow-x-auto"><table className="tbl"><thead><tr>{["Order", "Customer", "Items", "Status", "Total", "Placed"].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{rows.map((o) => <tr key={o.id}><td className="whitespace-nowrap"><Link href={`/admin/orders/${o.number}`} className="link font-semibold">{o.number}</Link>{o.mode !== "live" && <span className="tag ml-2">Test</span>}</td><td>{o.name}<span className="hint block">{o.email}</span></td><td>{items.filter((i) => i.orderId === o.id).map((i) => <span key={i.id} className="block">{i.qty > 1 && `${i.qty} × `}{i.snapshot.productName}{i.kind === "custom" && <span className="tag tag-volt ml-2">Custom</span>}</span>)}</td><td className="whitespace-nowrap">{staffLabel(o.status)}</td><td className="tabular-nums">{money(o.totalCents)}{o.refundedCents > 0 && <span className="hint block">{money(o.refundedCents)} refunded</span>}</td><td className="whitespace-nowrap">{dayTime(o.createdAt)}</td></tr>)}</tbody></table></div> : <Empty>No orders match. {!q && !f.status && "New orders show up here as soon as they're paid."}</Empty>}
    {n > SIZE && <nav aria-label="Pages" className="mt-6 flex items-center gap-5">{page > 1 && <Link className="link" href={link(page - 1)}>Newer</Link>}<span className="hint">Page {page} of {Math.ceil(n / SIZE)}</span>{page * SIZE < n && <Link className="link" href={link(page + 1)}>Older</Link>}</nav>}</>;
}
