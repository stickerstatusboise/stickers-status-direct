import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BeforeAfter } from "@/components/shop/BeforeAfter";
import { DesignCard } from "@/components/shop/cards";
import { NoFit, ShopGrid } from "@/components/shop/ShopView";
import { listDesigns, listProducts } from "@/server/catalog";
import { favoriteIds } from "@/server/content";
import { getDb } from "@/server/db/client";
import { findLocation, findModel, SEARCH_NAME } from "@/server/landing";

type P = { params: Promise<{ make: string; model: string; location: string }> };
const load = async (p: P["params"]) => { const q = await p, [m, l] = await Promise.all([findModel(q.make, q.model), findLocation(q.location)]); return m && l?.status === "active" ? { ...q, m, l, n: `${m.make.name} ${m.model.name}` } : null; };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const r = await load(params);
  return r ? { title: `${r.n} ${SEARCH_NAME[r.l.slug] ?? r.l.name}`, description: `Custom ${r.n} ${SEARCH_NAME[r.l.slug] ?? r.l.name.toLowerCase()}, pre-cut for your model year. ${r.l.description.split(". ")[0]}.`, alternates: { canonical: `/shop/${r.make}/${r.model}/${r.location}` } } : {};
}
export default async function ModelLocation({ params }: P) {
  const r = await load(params);
  if (!r) notFound();
  const db = await getDb(), [products, designs, favs] = await Promise.all([listProducts(db, { modelId: r.m.model.id, locationId: r.l.id }), listDesigns(db), favoriteIds()]);
  return <div className="wrap py-12">
    <nav aria-label="Breadcrumb" className="hint mb-5"><Link href="/shop" className="link">Shop</Link> / <Link href={`/shop/${r.make}/${r.model}`} className="link">{r.n}</Link> / {r.l.name}</nav>
    <div className="grid items-center gap-10 lg:grid-cols-2"><div><h1>{r.n} {SEARCH_NAME[r.l.slug] ?? r.l.name}</h1><p className="mt-4 text-lg text-[#d6d6d6]">{r.l.description}</p></div>{designs[0] && <BeforeAfter kind={r.l.scene} art={`/api/art/${designs[0].variants[0].id}`} />}</div>
    <section className="mt-12">{products.length ? <ShopGrid products={products} /> : <NoFit vehicle={null} />}</section>
    <section className="mt-16"><h2>Pick a design</h2><div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">{designs.slice(0, 12).map((d) => <DesignCard key={d.id} d={d} fav={favs.has(d.id)} products={products} />)}</div><Link href="/designs" className="btn btn-line mt-8">See every design</Link></section>
  </div>;
}
