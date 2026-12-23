import { asc, eq, inArray } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { addPhotos, createTemplate, removePhoto, saveKit, saveProduct } from "@/app/admin/actions";
import { dollars, grid, Head, New, Off, Row, Section } from "@/components/admin/ui";
import { ActionForm, Check, Field, Submit } from "@/components/ui/Form";
import { FilePicker } from "@/components/ui/FilePicker";
import { isUuid } from "@/lib/art/doc";
import { DIFFICULTY } from "@/lib/content";
import { money } from "@/lib/format";
import { publishProblems } from "@/server/admin";
import { requireAdmin } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import * as t from "@/server/db/schema";

const KINDS = { installed: "Installed", before: "Before", after: "After", detail: "Close-up" };
export default async function ProductAdmin({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireAdmin(`/admin/products/${id}`);
  const db = await getDb(), [p] = isUuid(id) ? await db.select().from(t.products).where(eq(t.products.id, id)) : [];
  if (!p) notFound();
  const [kits, photos, tpls, problems] = await Promise.all([db.select().from(t.productKits).where(eq(t.productKits.productId, id)).orderBy(asc(t.productKits.sort)), db.select().from(t.productPhotos).where(eq(t.productPhotos.productId, id)).orderBy(asc(t.productPhotos.sort)), db.select().from(t.templates).where(eq(t.templates.productId, id)).orderBy(asc(t.templates.code)), publishProblems(db, id)]);
  const versions = tpls.length ? await db.select().from(t.templateVersions).where(inArray(t.templateVersions.templateId, tpls.map((x) => x.id))) : [];
  const pieces = [...new Map([...versions.flatMap((v) => v.geometry?.pieces ?? []).map((x) => [x.key, x.label] as const), ...kits.flatMap((k) => k.pieces.map((x) => [x, x] as const))].reverse()).entries()].reverse();
  const kitForm = (k?: (typeof kits)[number]) => <ActionForm action={saveKit} clear={!k} className="grid gap-4"><input type="hidden" name="id" value={k?.id ?? ""} /><input type="hidden" name="productId" value={id} /><div className={grid}><Field id={`kn${k?.id}`} label="Name" name="name" defaultValue={k?.name} placeholder="Driver side only" required /><Field id={`kd${k?.id}`} label="Price change ($)" name="delta" defaultValue={dollars(k?.priceDeltaCents ?? 0)} hint={`Added to ${money(p.basePriceCents)}. Use a minus for less.`} /><Field id={`ks${k?.id}`} label="Order" name="sort" type="number" defaultValue={k?.sort ?? 0} /></div><fieldset><legend className="label">Pieces included</legend>{pieces.length ? <><div className="flex flex-wrap gap-x-6">{pieces.map(([key, label]) => <Check key={key} name="pieces" value={key} label={label} defaultChecked={k?.pieces.includes(key)} />)}</div><p className="hint">Tick none to include every piece.</p></> : <p className="hint">Every piece. Upload a template to choose single pieces.</p>}</fieldset><Check name="active" label="Customers can pick this" defaultChecked={k?.active ?? true} />{k && <Check name="remove" label="Delete this option" />}<Submit className="btn btn-volt btn-sm justify-self-start">Save option</Submit></ActionForm>;
  return <><Head title={p.name} back={["/admin/products", "All products"]}>{p.published ? <Link className="link" href={`/products/${p.slug}`}>View in the shop</Link> : "This product is a draft."}</Head>
    {problems.length > 0 && <div className="mb-6 border-l-4 border-volt bg-coal px-5 py-4"><strong>Before customers can buy it</strong><ul className="list-disc pl-5">{problems.map((x) => <li key={x}>{x}</li>)}</ul></div>}
    <ActionForm action={saveProduct} className="grid max-w-4xl gap-5"><input type="hidden" name="id" value={id} />
      <div className={grid}><Field label="Name" name="name" defaultValue={p.name} required /><Field label="Web address" name="slug" defaultValue={p.slug} hint="Changing it breaks old links" /><Field label="Base price ($)" name="price" defaultValue={dollars(p.basePriceCents)} inputMode="decimal" required /></div>
      <Field as="textarea" label="Description" name="description" defaultValue={p.description} />
      <div className="grid gap-4 sm:grid-cols-2"><Field as="select" label="Installation difficulty" name="difficulty" defaultValue={String(p.difficulty)}>{DIFFICULTY.map((x, n) => n > 0 && <option key={x} value={n}>{x}</option>)}</Field><Field label="Installation time" name="minutes" defaultValue={p.installMinutes} placeholder="30 to 45 minutes" /></div>
      <Field as="textarea" label="What's in the box" name="includes" defaultValue={p.includes.join("\n")} hint="One item per line" /><Field as="textarea" label="Installation steps" name="steps" defaultValue={p.installSteps.join("\n")} hint="One step per line" />
      <fieldset><legend className="label">Ways to order</legend><Check name="allowPremade" label="Pick from the design library" defaultChecked={p.allowPremade} /><Check name="allowCustom" label="Have us design it" defaultChecked={p.allowCustom} /><Check name="allowStudio" label="Build it in the design studio" defaultChecked={p.allowStudio} /></fieldset>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Search title (optional)" name="seoTitle" defaultValue={p.seoTitle ?? ""} /><Field label="Search description (optional)" name="seoDescription" defaultValue={p.seoDescription ?? ""} /></div>
      <div><Check name="isDemo" label="Demonstration product. It can't be bought with a real card." defaultChecked={p.isDemo} /><Check name="published" label="Show in the shop" defaultChecked={p.published} /></div>
      <Submit className="btn btn-volt justify-self-start">Save product</Submit></ActionForm>
    <Section title="Options">{kits.map((k) => <Row key={k.id} title={k.name} meta={money(p.basePriceCents + k.priceDeltaCents)} tags={<Off show={!k.active} />}>{kitForm(k)}</Row>)}<div className="mt-5"><New label="Add option">{kitForm()}</New></div></Section>
    <Section title="Templates">{tpls.map((x) => { const vs = versions.filter((v) => v.templateId === x.id); return <p key={x.id} className="flex flex-wrap items-center gap-4 border-b border-edge py-3"><Link className="link font-semibold" href={`/admin/templates/${x.id}`}>{x.code}</Link><span>{x.name}</span><span className="hint">{vs.length ? `Version ${Math.max(...vs.map((v) => v.version))}` : "Nothing uploaded"}</span></p>; })}<div className="mt-5"><New label="Add template"><ActionForm action={createTemplate} className="grid gap-4"><input type="hidden" name="productId" value={id} /><div className="grid gap-4 sm:grid-cols-2"><Field id="tc" label="Code" name="code" placeholder="TMY-FRUNK-2020" required hint="Printed on job tickets" /><Field id="tn" label="Name" name="name" placeholder="Model Y 2020 to 2024 frunk" required /></div><Submit className="btn btn-volt btn-sm justify-self-start">Create template</Submit></ActionForm></New></div></Section>
    <Section title="Photos">{photos.length > 0 && <ul className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">{photos.map((x) => <li key={x.id}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/api/files/${x.fileId}`} alt={x.alt} className="aspect-[4/3] w-full object-cover" /><p className="hint mt-1">{KINDS[x.kind]}: {x.alt}</p><ActionForm action={removePhoto}><input type="hidden" name="id" value={x.id} /><Submit className="link text-sm">Remove</Submit></ActionForm></li>)}</ul>}
      <ActionForm key={photos.length} action={addPhotos} className="panel grid gap-4"><input type="hidden" name="productId" value={id} /><FilePicker name="photos" purpose="photo" label="Add photos" accept=".png,.jpg,.jpeg,.webp" multiple max={12} hint="Add one before and one after photo to show the slider on the product page." /><div className="grid gap-4 sm:grid-cols-2"><Field as="select" label="Type" name="kind">{Object.entries(KINDS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Field><Field label="What the photo shows" name="alt" hint="Read aloud to people who can't see it" required /></div><Submit className="btn btn-volt btn-sm justify-self-start">Add photos</Submit></ActionForm></Section></>;
}
