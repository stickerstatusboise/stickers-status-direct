import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DesignCard } from "@/components/shop/cards";
import { DesignViewer } from "@/components/shop/DesignViewer";
import { activeLocations, listDesigns, listProducts } from "@/server/catalog";
import { favoriteIds } from "@/server/content";
import { getDb } from "@/server/db/client";
import { myVehicle } from "@/server/vehicle";

type P = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { const { slug } = await params, [d] = await listDesigns(await getDb(), { slug }); return d ? { title: `${d.name} skin design`, description: `${d.description} Available in ${d.variants.map((v) => v.name).join(", ")}.`, alternates: { canonical: `/designs/${slug}` } } : {}; }
export default async function DesignPage({ params }: P) {
  const { slug } = await params, db = await getDb(), [d] = await listDesigns(db, { slug });
  if (!d) notFound();
  const v = await myVehicle(), [products, locs, more, favs] = await Promise.all([listProducts(db, { vehicle: v }), activeLocations(db), listDesigns(db, { collection: d.collections[0]?.slug }), favoriteIds()]);
  return <div className="wrap py-12">
    <nav aria-label="Breadcrumb" className="hint mb-4"><Link href="/designs" className="link">Designs</Link>{d.collections[0] && <> / <Link href={`/collections/${d.collections[0].slug}`} className="link">{d.collections[0].name}</Link></>}</nav>
    <h1>{d.name}</h1><p className="mb-8 mt-3 max-w-2xl text-lg text-[#d6d6d6]">{d.description}</p>
    <DesignViewer variants={d.variants} scenes={locs.filter((l) => l.status === "active").map((l) => ({ kind: l.scene, name: l.name }))} products={products.filter((p) => p.allowPremade).map((p) => ({ slug: p.slug, name: p.name, cents: p.fromCents + d.priceDeltaCents, years: p.years }))} />
    {more.length > 1 && <section className="mt-16"><h2>More like this</h2><div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">{more.filter((x) => x.id !== d.id).slice(0, 4).map((x) => <DesignCard key={x.id} d={x} fav={favs.has(x.id)} products={v ? products : products.slice(0, 3)} />)}</div></section>}
  </div>;
}
