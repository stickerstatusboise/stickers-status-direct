import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { deleteStudio } from "@/app/actions";
import { DesignCard } from "@/components/shop/cards";
import { Submit } from "@/components/ui/Form";
import { day, money } from "@/lib/format";
import { requireCustomer } from "@/server/auth/session";
import { listDesigns } from "@/server/catalog";
import { favoriteIds } from "@/server/content";
import { getDb } from "@/server/db/client";
import { designRequests, orders, products, studioDesigns } from "@/server/db/schema";

export default async function MyDesigns() {
  const c = await requireCustomer("/account/designs"), db = await getDb(), favs = await favoriteIds();
  const [mine, reqs, liked] = await Promise.all([db.select({ d: studioDesigns, p: products }).from(studioDesigns).innerJoin(products, eq(products.id, studioDesigns.productId)).where(eq(studioDesigns.customerId, c.id)).orderBy(desc(studioDesigns.updatedAt)), db.select({ r: designRequests, p: products, number: orders.number }).from(designRequests).innerJoin(products, eq(products.id, designRequests.productId)).leftJoin(orders, eq(orders.id, designRequests.orderId)).where(eq(designRequests.customerId, c.id)).orderBy(desc(designRequests.createdAt)), listDesigns(db, { ids: [...favs] })]);
  return <div className="grid gap-14"><section><h1 className="!text-5xl">Your studio designs</h1>{mine.length ? <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{mine.map(({ d, p }) => <li key={d.id} className="bg-coal p-4">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={`/api/preview/studio/${d.id}?u=${+d.updatedAt}`} alt="" className="aspect-[4/3] w-full object-contain" /><h2 className="mt-3 !text-xl">{d.name}</h2><p className="hint">{p.name}, saved {day(d.updatedAt)}</p><div className="mt-3 flex gap-4"><Link className="btn btn-volt btn-sm" href={`/studio/${p.slug}?saved=${d.id}`}>Open</Link><form action={deleteStudio}><input type="hidden" name="id" value={d.id} /><Submit className="link min-h-10" confirm="Delete this design?">Delete</Submit></form></div></li>)}</ul> : <p className="mt-4">Nothing saved yet. <Link href="/create" className="link">Start one in the studio</Link>.</p>}</section>
    <section><h2>Design requests</h2>{reqs.length ? <ul className="mt-4">{reqs.map(({ r, p, number }) => <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-edge py-4"><span className="max-w-xl"><strong>{p.name}</strong><span className="hint line-clamp-2">{r.brief.description}</span></span>{number ? <Link className="link" href={`/account/orders/${number}`}>Order {number}</Link> : <span>{r.status === "closed" ? "Closed" : `Waiting for checkout, ${money(r.feeCents)} design fee`}</span>}</li>)}</ul> : <p className="mt-4">No requests yet. <Link href="/custom" className="link">Request a custom design</Link>.</p>}</section>
    <section><h2>Favorites</h2>{liked.length ? <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">{liked.map((d) => <DesignCard key={d.id} d={d} fav />)}</div> : <p className="mt-4">Tap the heart on any design to keep it here.</p>}</section></div>;
}
