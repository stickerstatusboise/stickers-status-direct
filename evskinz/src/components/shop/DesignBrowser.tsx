import Form from "next/form";
import Link from "next/link";
import { DesignCard } from "./cards";
import { favoriteIds } from "@/server/content";
import { listCollections, listDesigns, listProducts } from "@/server/catalog";
import { getDb } from "@/server/db/client";
import { myVehicle } from "@/server/vehicle";

export async function DesignBrowser({ collection, q = "", sort = "" }: { collection?: string; q?: string; sort?: string }) {
  const db = await getDb(), v = await myVehicle();
  const [cols, designs, favs, products] = await Promise.all([listCollections(db), listDesigns(db, { collection, q, sort }), favoriteIds(), listProducts(db, { vehicle: v })]);
  const chip = "whitespace-nowrap border border-edge px-3 py-2 text-[0.95rem] hover:border-volt aria-[current]:border-volt aria-[current]:bg-volt aria-[current]:text-jet";
  return <>
    <Form action={collection ? `/collections/${collection}` : "/designs"} className="mt-8 flex flex-wrap items-end gap-3">
      <div className="min-w-56 flex-1"><label className="label" htmlFor="q">Search designs</label><input id="q" name="q" type="search" defaultValue={q} placeholder="camo, mountains, stripes…" className="field" /></div>
      <div><label className="label" htmlFor="sort">Sort by</label><select id="sort" name="sort" defaultValue={sort} className="field"><option value="">Popular</option><option value="new">Newest</option><option value="name">Name</option><option value="price">Price</option></select></div>
      <button className="btn btn-line">Apply</button>
    </Form>
    <nav aria-label="Collections" className="mt-5 flex gap-2 overflow-x-auto pb-2 lg:flex-wrap"><Link href="/designs" aria-current={collection ? undefined : "page"} className={chip}>All</Link>{cols.map((c) => <Link key={c.id} href={`/collections/${c.slug}`} aria-current={collection === c.slug ? "page" : undefined} className={chip}>{c.name}</Link>)}</nav>
    <p className="hint mt-6" role="status">{designs.length} {designs.length === 1 ? "design" : "designs"}{q ? ` for “${q}”` : ""}</p>
    {designs.length ? <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 lg:grid-cols-4">{designs.map((d) => <DesignCard key={d.id} d={d} fav={favs.has(d.id)} products={(v ? products : products.slice(0, 3)).slice(0, 12)} />)}</div>
      : <div className="mt-4 border border-dashed border-[#555] p-8"><h3>No matches</h3><p className="mt-2">Try a broader word, or <Link href="/custom" className="link">ask our designers to make it</Link>.</p></div>}
  </>;
}
