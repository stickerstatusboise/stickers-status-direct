import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DesignCard, Shot } from "@/components/shop/cards";
import { NoFit, ShopGrid } from "@/components/shop/ShopView";
import { listDesigns, listProducts } from "@/server/catalog";
import { favoriteIds } from "@/server/content";
import { getDb } from "@/server/db/client";
import { findModel } from "@/server/landing";

type P = { params: Promise<{ make: string; model: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { make, model } = await params, r = await findModel(make, model);
  if (!r) return {};
  const n = `${r.make.name} ${r.model.name}`;
  return { title: `Custom ${n} skins: frunk, B-pillar and door jamb`, description: `Precision-cut vinyl skins for the ${n}. Choose a frunk wrap, B-pillar skin or door jamb graphic, pick a design or make your own, and install it at home.`, alternates: { canonical: `/shop/${make}/${model}` } };
}
export default async function ModelPage({ params }: P) {
  const { make, model } = await params, r = await findModel(make, model);
  if (!r) notFound();
  const db = await getDb(), n = `${r.make.name} ${r.model.name}`;
  const [products, designs, favs] = await Promise.all([listProducts(db, { modelId: r.model.id }), listDesigns(db, { featured: true }), favoriteIds()]);
  return <div className="wrap py-12">
    <div className="grid items-center gap-8 lg:grid-cols-2"><div><h1>{n} skins</h1><p className="mt-4 text-lg text-[#d6d6d6]">{r.model.intro}</p></div><Shot photo={r.model.photoFileId} scene="frunk" art={designs[0] ? `/api/art/${designs[0].variants[0].id}` : undefined} alt={n} className="aspect-[8/5] w-full bg-coal" /></div>
    <section className="mt-12">{products.length ? <ShopGrid products={products} /> : <NoFit vehicle={null} />}</section>
    {products.length > 1 && <p className="mt-6">Same design in more than one place? <Link className="link" href="/faq#bundles">Matching sets are discounted</Link> automatically in the cart.</p>}
    <section className="mt-16"><h2>Designs for your {r.model.name}</h2><div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">{designs.slice(0, 8).map((d) => <DesignCard key={d.id} d={d} fav={favs.has(d.id)} products={products} />)}</div></section>
  </div>;
}
