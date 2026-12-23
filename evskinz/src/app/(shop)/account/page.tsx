import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { day, money } from "@/lib/format";
import { STATUS } from "@/lib/status";
import { requireCustomer } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import { orderItems, orders } from "@/server/db/schema";

export default async function Orders() {
  const c = await requireCustomer("/account"), db = await getDb();
  const os = await db.select().from(orders).where(eq(orders.customerId, c.id)).orderBy(desc(orders.createdAt)), items = await db.select({ i: orderItems }).from(orderItems).innerJoin(orders, eq(orders.id, orderItems.orderId)).where(eq(orders.customerId, c.id));
  const waiting = os.filter((o) => o.status === "awaiting_approval");
  return <><h1 className="!text-5xl">Orders</h1>
    {waiting.map((o) => <Link key={o.id} href={`/account/orders/${o.number}`} className="mt-5 block bg-volt p-4 font-semibold text-jet">Your proof for {o.number} is ready. Review it so we can start printing.</Link>)}
    {os.length ? <ul className="mt-6">{os.map((o) => { const mine = items.filter((x) => x.i.orderId === o.id); return <li key={o.id} className="border-b border-edge"><Link href={`/account/orders/${o.number}`} className="flex flex-wrap items-center gap-5 py-5 hover:bg-coal">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {mine[0] && <img src={`/api/preview/order/${mine[0].i.id}`} alt="" className="h-16 w-24 bg-coal object-contain p-1" />}<span className="min-w-52 flex-1"><strong className="text-lg">{o.number}</strong><span className="hint block">{day(o.createdAt)}, {mine.map((x) => x.i.snapshot.productName).join(", ")}</span></span><span className="tag">{STATUS[o.status].label}</span><span className="font-semibold">{money(o.totalCents)}</span></Link></li>; })}</ul>
      : <div className="mt-6 border border-dashed border-[#555] p-8"><p>No orders yet.</p><Link href="/shop" className="btn btn-volt mt-4">Shop your vehicle</Link></div>}</>;
}
