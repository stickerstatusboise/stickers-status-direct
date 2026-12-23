import type { Metadata } from "next";
import Link from "next/link";
import { Shot } from "@/components/shop/cards";
import { activeLocations, listDesigns } from "@/server/catalog";
import { getDb } from "@/server/db/client";

export const metadata: Metadata = { title: "Shop by location", description: "See exactly where each EVSkinz skin goes: front trunk trim, B-pillars and door jambs.", alternates: { canonical: "/locations" } };
export default async function Locations() {
  const db = await getDb(), [ls, ds] = await Promise.all([activeLocations(db), listDesigns(db, { featured: true })]);
  return <div className="wrap py-12"><h1>Shop by location</h1><div className="mt-10 grid gap-16">{ls.map((l, i) => { const on = l.status === "active", v = ds[(i * 3 + 1) % ds.length]?.variants[0]; return (
    <section key={l.id} className="grid items-center gap-8 lg:grid-cols-2"><Shot photo={l.photoFileId} scene={l.scene} art={on && v ? `/api/art/${v.id}` : undefined} alt={l.name} className={`aspect-[8/5] w-full bg-coal ${i % 2 ? "lg:order-2" : ""} ${on ? "" : "opacity-60"}`} />
      <div><h2>{l.name}</h2><p className="mt-3 text-lg text-[#d6d6d6]">{l.description}</p>{on ? <Link href={`/locations/${l.slug}`} className="btn btn-volt mt-6">Shop {l.name.toLowerCase().replace("b-p", "B-p")}</Link> : <p className="tag mt-6">Coming soon</p>}</div></section>); })}</div></div>;
}
