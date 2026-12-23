import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { createProduct } from "@/app/admin/actions";
import { Empty, grid, Head, New } from "@/components/admin/ui";
import { ActionForm, Field, Submit } from "@/components/ui/Form";
import { money } from "@/lib/format";
import { requireAdmin } from "@/server/auth/session";
import { listProducts } from "@/server/catalog";
import { getDb } from "@/server/db/client";
import * as t from "@/server/db/schema";

export default async function Products() {
  await requireAdmin("/admin/products");
  const db = await getDb();
  const [rows, live, models, locs] = await Promise.all([db.select({ p: t.products, l: t.locations.name, m: t.models.name, k: t.manufacturers.name }).from(t.products).innerJoin(t.locations, eq(t.locations.id, t.products.locationId)).innerJoin(t.models, eq(t.models.id, t.products.modelId)).innerJoin(t.manufacturers, eq(t.manufacturers.id, t.models.manufacturerId)).orderBy(asc(t.manufacturers.sort), asc(t.models.sort), asc(t.locations.sort)), listProducts(db), db.select({ id: t.models.id, name: t.models.name, make: t.manufacturers.name }).from(t.models).innerJoin(t.manufacturers, eq(t.manufacturers.id, t.models.manufacturerId)).orderBy(asc(t.manufacturers.sort), asc(t.models.sort)), db.select().from(t.locations).orderBy(asc(t.locations.sort))]);
  return <><Head title="Products">One product is one location on one model, such as a Model Y frunk skin.</Head>
    <New label="Add product"><ActionForm action={createProduct} className="grid gap-4"><div className={grid}><Field label="Name" name="name" placeholder="Rivian R1T frunk skin" required /><Field as="select" label="Model" name="modelId" required>{models.map((m) => <option key={m.id} value={m.id}>{m.make} {m.name}</option>)}</Field><Field as="select" label="Location" name="locationId" required>{locs.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Field><Field label="Price ($)" name="price" inputMode="decimal" required /></div><Submit className="btn btn-volt btn-sm justify-self-start">Create product</Submit></ActionForm></New>
    {rows.length ? <div className="overflow-x-auto"><table className="tbl"><thead><tr>{["Product", "Model", "Location", "Price", "Fits", "Shop"].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{rows.map(({ p, l, m, k }) => { const s = live.find((x) => x.id === p.id); return <tr key={p.id}><td><Link className="link font-semibold" href={`/admin/products/${p.id}`}>{p.name}</Link>{p.isDemo && <span className="tag ml-2">Demo</span>}</td><td>{k} {m}</td><td>{l}</td><td className="tabular-nums">{money(p.basePriceCents)}</td><td>{s?.years ?? "Nothing confirmed"}</td><td>{s ? <span className="tag tag-volt">Live</span> : <span className="tag">{p.published ? "Hidden" : "Draft"}</span>}</td></tr>; })}</tbody></table></div> : <Empty>No products yet. Add the first one above.</Empty>}</>;
}
