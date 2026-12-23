import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BeforeAfter } from "@/components/shop/BeforeAfter";
import { NoFit, PickVehicle, ShopGrid } from "@/components/shop/ShopView";
import { listDesigns, listProducts, selectorData } from "@/server/catalog";
import { getDb } from "@/server/db/client";
import { findLocation } from "@/server/landing";
import { myVehicle } from "@/server/vehicle";

type P = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { const { slug } = await params, l = await findLocation(slug); return l ? { title: `${l.name} for electric vehicles`, description: l.description.slice(0, 155), alternates: { canonical: `/locations/${slug}` } } : {}; }
export default async function LocationPage({ params }: P) {
  const l = await findLocation((await params).slug);
  if (l?.status !== "active") notFound();
  const db = await getDb(), v = await myVehicle(), [data, products, ds] = await Promise.all([selectorData(db), listProducts(db, { vehicle: v, locationId: l.id }), listDesigns(db, { featured: true })]);
  return <div className="wrap py-12">
    <div className="grid items-center gap-10 lg:grid-cols-2"><div><h1>{l.name}</h1><p className="mt-4 text-lg text-[#d6d6d6]">{l.description}</p></div>{ds[0] && <BeforeAfter kind={l.scene} art={`/api/art/${ds[0].variants[0].id}`} />}</div>
    <div className="mt-10"><PickVehicle data={data} vehicle={v} /></div>
    <h2 className="mt-12 !text-3xl">{v ? `For your ${v.year} ${v.model}` : "Every model"}</h2><div className="mt-5">{products.length ? <ShopGrid products={products} /> : <NoFit vehicle={v} />}</div>
  </div>;
}
