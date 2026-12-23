import type { Metadata } from "next";
import Link from "next/link";
import { Shot } from "@/components/shop/cards";
import { NoFit, PickVehicle } from "@/components/shop/ShopView";
import { priceTag } from "@/lib/format";
import { listDesigns, listProducts, selectorData } from "@/server/catalog";
import { getDb } from "@/server/db/client";
import { getSettings } from "@/server/settings";
import { myVehicle } from "@/server/vehicle";
export const metadata: Metadata = { title: "Create your own skin", description: "Design your own EV skin in the browser. Add photos, logos, text and patterns to your vehicle's template and see the finished piece before you order.", alternates: { canonical: "/create" } };
export default async function Create() {
  const db = await getDb(), v = await myVehicle(), [data, s, ds, products] = await Promise.all([selectorData(db), getSettings(db), listDesigns(db, { featured: true }), v ? listProducts(db, { vehicle: v }) : []]), list = products.filter((p) => p.allowStudio);
  return <div className="wrap py-12"><h1>Create your own</h1><p className="mt-3 max-w-2xl text-lg text-[#d6d6d6]">Design on the real cut template for your vehicle. Add photos, logos, text and patterns, and we&apos;ll warn you about blurry images or anything that crosses a cut line.</p>
    <div className="mt-8"><PickVehicle data={data} vehicle={v} then="/create" /></div>
    {v && <section className="mt-12"><h2>What are you designing?</h2><div className="mt-6">{list.length ? <div className="grid gap-4 md:grid-cols-3">{list.map((p, i) => <Link key={p.id} href={`/studio/${p.slug}`} className="cutline group bg-coal"><Shot photo={p.photoId} scene={p.location.scene} art={ds[i] && `/api/art/${ds[i].variants[0].id}`} alt={p.location.name} className="aspect-[8/5] w-full" /><div className="p-5"><h3 className="group-hover:text-volt">{p.location.singular}</h3><p className="mt-2">From {priceTag(p.fromCents + s.studioFeeCents)}</p></div></Link>)}</div> : <NoFit vehicle={v} />}</div></section>}
    <p className="mt-10">Rather hand it to a pro? <Link className="link" href="/custom">Request a custom design</Link>.</p></div>;
}
