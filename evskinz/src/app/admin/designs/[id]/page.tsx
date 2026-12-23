import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { saveDesign, savePlacement, saveVariant } from "@/app/admin/actions";
import { dollars, grid, Head, New, Off, Row, Section } from "@/components/admin/ui";
import { ActionForm, Check, Field, Submit } from "@/components/ui/Form";
import { FilePicker } from "@/components/ui/FilePicker";
import { isUuid } from "@/lib/art/doc";
import { PATTERN_KEYS } from "@/lib/art/patterns";
import { designProblems } from "@/server/admin";
import { requireAdmin } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import * as t from "@/server/db/schema";

export default async function DesignAdmin({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireAdmin(`/admin/designs/${id}`);
  const db = await getDb(), [d] = isUuid(id) ? await db.select().from(t.designs).where(eq(t.designs.id, id)) : [];
  if (!d) notFound();
  const [vs, cols, links, places, versions, problems] = await Promise.all([db.select().from(t.designVariants).where(eq(t.designVariants.designId, id)).orderBy(asc(t.designVariants.sort)), db.select().from(t.collections).orderBy(asc(t.collections.sort)), db.select().from(t.designCollections).where(eq(t.designCollections.designId, id)), db.select().from(t.designTemplates).where(eq(t.designTemplates.designId, id)), db.select({ tv: t.templateVersions.id, version: t.templateVersions.version, x: t.templates }).from(t.templateVersions).innerJoin(t.templates, eq(t.templates.id, t.templateVersions.templateId)).where(eq(t.templateVersions.status, "approved")).orderBy(asc(t.templates.code), asc(t.templateVersions.version)), designProblems(db, id)]);
  const tpls = [...new Map(versions.map((v) => [v.x.id, v])).values()], show = vs.find((v) => d.patternKey || v.artFileId);
  const variantForm = (v?: (typeof vs)[number]) => <ActionForm key={v?.artFileId ?? vs.length} action={saveVariant} clear={!v} className="grid gap-4"><input type="hidden" name="id" value={v?.id ?? ""} /><input type="hidden" name="designId" value={id} /><div className={grid}><Field id={`vn${v?.id}`} label="Color name" name="name" defaultValue={v?.name} placeholder="Electric" required /><Field id={`vc${v?.id}`} label="Colors" name="colors" defaultValue={v?.colors.join(", ")} placeholder="#080808, #FFE500, #FFFFFF" hint={d.patternKey ? "Background first, then two to four more" : "Used for the swatch and the edge behind the art"} /><Field id={`vs${v?.id}`} label="Order" name="sort" type="number" defaultValue={v?.sort ?? 0} /></div>{!d.patternKey && <FilePicker name="art" purpose="design_art" label={v?.artFileId ? "Replace artwork" : "Artwork"} accept=".png,.jpg,.jpeg,.webp,.tif,.tiff,.svg" hint="The original file goes to print. The shop shows a smaller copy." />}{v && <Check name="active" label="Customers can pick this" defaultChecked={v.active} />}<Submit className="btn btn-volt btn-sm justify-self-start">Save color</Submit></ActionForm>;
  return <><Head title={d.name} back={["/admin/designs", "All designs"]}>{d.published ? <Link className="link" href={`/designs/${d.slug}`}>View in the shop</Link> : "This design is a draft."}</Head>
    {problems.length > 0 && <div className="mb-6 border-l-4 border-volt bg-coal px-5 py-4"><strong>Before you can publish it</strong><ul className="list-disc pl-5">{problems.map((x) => <li key={x}>{x}</li>)}</ul></div>}
    <ActionForm action={saveDesign} className="grid max-w-4xl gap-5"><input type="hidden" name="id" value={id} />
      <div className={grid}><Field label="Name" name="name" defaultValue={d.name} required /><Field label="Web address" name="slug" defaultValue={d.slug} /><Field label="Extra price ($)" name="delta" defaultValue={dollars(d.priceDeltaCents)} hint="Added on top of the product price" /></div>
      <Field as="textarea" label="Description" name="description" defaultValue={d.description} /><div className="grid gap-4 sm:grid-cols-2"><Field label="Search words" name="tags" defaultValue={d.tags.join(", ")} hint="Separate with commas" /><Field as="select" label="Artwork" name="patternKey" defaultValue={d.patternKey ?? ""}><option value="">Uploaded artwork</option>{PATTERN_KEYS.map((k) => <option key={k} value={k}>Built-in pattern: {k}</option>)}</Field></div>
      <Field label="Who made it, or which license covers it" name="rights" defaultValue={d.rights} hint="Required before publishing. Customers don't see it." />
      <fieldset><legend className="label">Collections</legend><div className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-4">{cols.map((c) => <Check key={c.id} name="collections" value={c.id} label={c.name} defaultChecked={links.some((l) => l.collectionId === c.id)} />)}</div></fieldset>
      <div><Check name="allTemplates" label="Works on every template. Untick to only offer it on templates with their own placement below." defaultChecked={d.allTemplates} /><Check name="featured" label="Feature on the homepage" defaultChecked={d.featured} /><Check name="isDemo" label="Demonstration design. It can't be bought with a real card." defaultChecked={d.isDemo} /><Check name="published" label="Show in the shop" defaultChecked={d.published} /></div>
      <Submit className="btn btn-volt justify-self-start">Save design</Submit></ActionForm>
    <Section title="Colors">{vs.map((v) => <Row key={v.id} title={v.name} meta={<span className="flex items-center gap-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {(d.patternKey || v.artFileId) && <img src={`/api/art/${v.id}`} alt="" className="h-8 w-14 object-cover" />}{v.colors.map((c, i) => <span key={i} className="h-4 w-4 border border-edge" style={{ background: c }} />)}</span>} tags={<Off show={!v.active} />}>{variantForm(v)}</Row>)}<div className="mt-5"><New label="Add color">{variantForm()}</New></div></Section>
    <Section title="Placement on templates"><p className="hint mb-4 max-w-3xl">Designs fill the whole template by default. Save a placement to change the size, position or angle on one template.</p>{tpls.map(({ x, tv }) => { const p = places.find((q) => q.templateId === x.id), k = JSON.stringify(p ?? 0); return <Row key={x.id} title={x.code} meta={x.name} tags={p && <span className="tag tag-volt">Adjusted</span>}><div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {show ? <img src={`/api/preview/variant/${show.id}?t=${tv}&p=${encodeURIComponent(k)}`} alt={`${d.name} on ${x.name}`} loading="lazy" className="max-h-80 w-full bg-jet object-contain p-3" /> : <p className="hint">Add a color with artwork to see it here.</p>}
      <ActionForm key={k} action={savePlacement} className="grid content-start gap-4"><input type="hidden" name="designId" value={id} /><input type="hidden" name="templateId" value={x.id} /><div className="grid grid-cols-2 gap-4"><Field id={`a${x.id}`} label="Size (%)" name="scale" defaultValue={Math.round((p?.scale ?? 1) * 100)} /><Field id={`b${x.id}`} label="Rotate (degrees)" name="rotation" defaultValue={p?.rotation ?? 0} /><Field id={`c${x.id}`} label="Move right (mm)" name="offsetX" defaultValue={p?.offsetX ?? 0} /><Field id={`d${x.id}`} label="Move down (mm)" name="offsetY" defaultValue={p?.offsetY ?? 0} /></div>{p && <Check name="remove" label="Remove this placement" />}<Submit className="btn btn-volt btn-sm justify-self-start">Save placement</Submit></ActionForm></div></Row>; })}</Section></>;
}
