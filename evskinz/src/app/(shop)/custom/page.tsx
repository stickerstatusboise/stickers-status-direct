import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { requestDesign } from "@/app/actions";
import { NoFit, PickVehicle } from "@/components/shop/ShopView";
import { ActionForm, Check, Field, Submit } from "@/components/ui/Form";
import { FilePicker } from "@/components/ui/FilePicker";
import { priceTag } from "@/lib/format";
import { getViewer } from "@/server/auth/session";
import { listProducts, selectorData } from "@/server/catalog";
import { getDb } from "@/server/db/client";
import { materials } from "@/server/db/schema";
import { getSettings } from "@/server/settings";
import { storageReady } from "@/server/storage";
import { myVehicle } from "@/server/vehicle";
export const metadata: Metadata = { title: "Request a custom design", description: "Tell our designers your idea and approve a digital proof before we print. Custom graphics for EV frunks, B-pillars and door jambs.", alternates: { canonical: "/custom" } };
const STYLES = ["Bold", "Minimal", "Realistic", "Illustrated", "Vintage", "Racing", "Nature", "Dark", "Funny"];
export default async function Custom({ searchParams }: { searchParams: Promise<{ product?: string; kit?: string; material?: string }> }) {
  const q = await searchParams, db = await getDb(), v = await myVehicle(), me = await getViewer();
  const [data, s, products, mats] = await Promise.all([selectorData(db), getSettings(db), v ? listProducts(db, { vehicle: v }) : [], db.select().from(materials).where(eq(materials.active, true)).orderBy(materials.sort)]), list = products.filter((p) => p.allowCustom);
  return <div className="wrap py-12"><h1>Request a custom design</h1><p className="mt-3 max-w-2xl text-lg text-[#d6d6d6]">Describe it. We&apos;ll draw it. The design fee is {priceTag(s.customDesignFeeCents)} on top of the skin and includes {s.customRevisionLimit} rounds of changes. Nothing prints until you approve the proof.</p>
    <div className="mt-8"><PickVehicle data={data} vehicle={v} then="/custom" /></div>
    {v && (list.length ? <ActionForm action={requestDesign} className="mt-10 grid max-w-3xl gap-6">
      <input type="hidden" name="vehicleId" value={v.id} /><input type="hidden" name="trimId" value={v.trimId ?? ""} /><input type="hidden" name="kitId" value={String(q.kit ?? "")} />
      <div className="grid gap-5 sm:grid-cols-2"><Field as="select" label="Where does it go?" name="productId" defaultValue={list.find((p) => p.slug === q.product)?.id}>{list.map((p) => <option key={p.id} value={p.id}>{p.name}, from {priceTag(p.fromCents)}</option>)}</Field><Field as="select" label="Finish" name="materialId" defaultValue={q.material}>{mats.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Field></div>
      <Field as="textarea" label="Describe your design" name="description" required minLength={10} maxLength={4000} hint="What's in it, what's the mood, what should people notice first?" />
      <div className="grid gap-5 sm:grid-cols-2"><Field label="Colors" name="colors" placeholder="Black, electric yellow, no red" /><Field label="Text or names" name="text" hint="Exactly as it should be spelled." /></div>
      <fieldset><legend className="label">Style</legend><div className="grid grid-cols-2 gap-x-4 sm:grid-cols-3">{STYLES.map((x) => <Check key={x} name="styles" value={x} label={x} />)}</div></fieldset>
      {storageReady() ? <FilePicker name="files" purpose="reference" label="Reference images and logos" accept=".png,.jpg,.jpeg,.webp,.svg,.pdf,.ai,.eps,.psd" multiple max={8} hint="Up to 8 files, 40 MB each. Vector logos (AI, EPS, SVG, PDF) print best. Only send artwork you have the right to use." /> : <p className="hint">File uploads aren&apos;t switched on yet. Describe your references, and we&apos;ll ask for files by email.</p>}
      <Field as="textarea" label="Anything else?" name="instructions" />
      <div className="grid gap-5 sm:grid-cols-2"><Field label="Your name" name="name" defaultValue={me?.name} required autoComplete="name" /><Field label="Email" name="email" type="email" defaultValue={me?.email} required autoComplete="email" /></div>
      <Submit>Save request and go to cart</Submit></ActionForm> : <div className="mt-10"><NoFit vehicle={v} /></div>)}
  </div>;
}
