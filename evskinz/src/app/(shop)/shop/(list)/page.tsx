import type { Metadata } from "next";
import Link from "next/link";
import { NoFit, PickVehicle, ShopGrid } from "@/components/shop/ShopView";
import { listProducts, selectorData } from "@/server/catalog";
import { getDb } from "@/server/db/client";
import { myVehicle } from "@/server/vehicle";

export const metadata: Metadata = { title: "Shop skins by vehicle", description: "Find frunk, B-pillar and door jamb skins with a confirmed fit for your EV's make, model and year.", alternates: { canonical: "/shop" } };

export default async function Shop() {
  const db = await getDb(), v = await myVehicle();
  const [data, products] = await Promise.all([selectorData(db), listProducts(db, { vehicle: v })]);
  const models = [...new Map(products.map((p) => [p.model.id, p.model])).values()];
  return (
    <div className="wrap py-12">
      <h1>{v ? `${v.year} ${v.model} skins` : "Shop your vehicle"}</h1>
      <p className="mt-3 max-w-2xl text-lg text-[#d6d6d6]">{v ? `Confirmed fit for the ${v.label}${v.trim ? `, ${v.trim}` : ""}.` : "Pick your car to see what fits, or browse by model."}</p>
      <div className="mt-8"><PickVehicle data={data} vehicle={v} /></div>
      {v ? <div className="mt-10">{products.length ? <ShopGrid products={products} /> : <NoFit vehicle={v} />}</div>
        : models.map((m) => <section key={m.id} className="mt-14"><div className="mb-5 flex items-end justify-between"><h2>{m.make} {m.name}</h2><Link className="link" href={`/shop/${m.makeSlug}/${m.slug}`}>All {m.name} skins</Link></div><ShopGrid products={products.filter((p) => p.model.id === m.id)} /></section>)}
    </div>
  );
}
