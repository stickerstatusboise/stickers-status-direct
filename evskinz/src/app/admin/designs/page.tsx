import { asc, desc } from "drizzle-orm";
import Link from "next/link";
import { bulkUpload, createDesign } from "@/app/admin/actions";
import { Empty, Head, New } from "@/components/admin/ui";
import { ActionForm, Check, Field, Submit } from "@/components/ui/Form";
import { FilePicker } from "@/components/ui/FilePicker";
import { PATTERN_KEYS } from "@/lib/art/patterns";
import { requireAdmin } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import * as t from "@/server/db/schema";

export default async function Designs({ searchParams }: { searchParams: Promise<{ q?: string; collection?: string; show?: string }> }) {
  await requireAdmin("/admin/designs");
  const f = await searchParams, db = await getDb(), q = (f.q ?? "").toLowerCase().trim();
  const [ds, vs, cols, links] = await Promise.all([db.select().from(t.designs).orderBy(desc(t.designs.createdAt)), db.select().from(t.designVariants).orderBy(asc(t.designVariants.sort)), db.select().from(t.collections).orderBy(asc(t.collections.sort)), db.select().from(t.designCollections)]);
  const rows = ds.filter((d) => (!q || `${d.name} ${d.tags.join(" ")}`.toLowerCase().includes(q)) && (!f.collection || links.some((l) => l.designId === d.id && l.collectionId === f.collection)) && (!f.show || (f.show === "draft" ? !d.published : f.show === "featured" ? d.featured : d.published)));
  return <><Head title="Designs">{ds.filter((d) => d.published).length} in the shop, {ds.filter((d) => !d.published).length} drafts.</Head>
    <div className="flex flex-wrap items-start gap-x-3"><New label="Add design"><ActionForm action={createDesign} className="grid gap-4 sm:grid-cols-2"><Field label="Name" name="name" required /><Field as="select" label="Artwork" name="patternKey"><option value="">I&apos;ll upload artwork</option>{PATTERN_KEYS.map((k) => <option key={k} value={k}>Built-in pattern: {k}</option>)}</Field><Submit className="btn btn-volt btn-sm justify-self-start">Create design</Submit></ActionForm></New>
      <New label="Upload many"><ActionForm key={ds.length} action={bulkUpload} className="grid gap-4"><FilePicker name="art" purpose="design_art" label="Artwork files" accept=".png,.jpg,.jpeg,.webp,.tif,.tiff,.svg" multiple max={50} hint="Each file becomes one design, named after the file. Use at least 150 pixels per inch at print size." /><Field id="bc" as="select" label="Collection" name="collectionId"><option value="">None</option>{cols.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Field><Field id="br" label="Who made it, or which license covers it" name="rights" required /><Check name="publish" label="Show in the shop right away" /><Submit className="btn btn-volt btn-sm justify-self-start">Add designs</Submit></ActionForm></New></div>
    <form className="mb-8 grid gap-3 sm:grid-cols-[1fr_12rem_10rem_auto]"><input name="q" type="search" aria-label="Search designs" placeholder="Search designs" defaultValue={f.q} className="field" /><select name="collection" aria-label="Collection" defaultValue={f.collection ?? ""} className="field"><option value="">All collections</option>{cols.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select><select name="show" aria-label="Show" defaultValue={f.show ?? ""} className="field"><option value="">Everything</option><option value="live">In the shop</option><option value="draft">Drafts</option><option value="featured">Featured</option></select><button className="btn btn-volt">Filter</button></form>
    {rows.length ? <ul className="grid grid-cols-2 gap-5 md:grid-cols-3 xl:grid-cols-5">{rows.map((d) => { const v = vs.find((x) => x.designId === d.id && (d.patternKey || x.artFileId)); return <li key={d.id}><Link href={`/admin/designs/${d.id}`} className="block hover:text-volt">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {v ? <img src={`/api/art/${v.id}`} alt="" loading="lazy" className="aspect-square w-full object-cover" /> : <span className="grid aspect-square place-items-center bg-coal text-steel">No artwork</span>}<span className="mt-2 block font-semibold">{d.name}</span></Link><span className="flex gap-2">{!d.published && <span className="tag">Draft</span>}{d.featured && <span className="tag tag-volt">Featured</span>}</span></li>; })}</ul> : <Empty>No designs match.</Empty>}</>;
}
