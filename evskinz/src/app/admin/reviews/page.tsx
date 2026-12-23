import { asc, desc, eq } from "drizzle-orm";
import { addGallery, moderateReview, saveGallery } from "@/app/admin/actions";
import { Empty, Head, Row, Section } from "@/components/admin/ui";
import { ActionForm, Check, Field, Submit } from "@/components/ui/Form";
import { FilePicker } from "@/components/ui/FilePicker";
import { day } from "@/lib/format";
import { requireAdmin } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import * as t from "@/server/db/schema";

const S = { pending: "To check", published: "Published", rejected: "Not shown" };
export default async function Reviews() {
  await requireAdmin("/admin/reviews");
  const db = await getDb(), [rs, gs] = await Promise.all([db.select({ r: t.reviews, p: t.products.name }).from(t.reviews).innerJoin(t.products, eq(t.products.id, t.reviews.productId)).orderBy(desc(t.reviews.createdAt)).limit(200), db.select().from(t.galleryItems).orderBy(asc(t.galleryItems.sort), desc(t.galleryItems.createdAt))]);
  return <><Head title="Reviews and gallery" /><Section title="Reviews"><p className="hint mb-4 max-w-3xl">Only people with a delivered order can write a review. Publish critical ones too: hiding honest reviews because they&apos;re negative is against US consumer rules.</p>{rs.length ? rs.map(({ r, p }) => <Row key={r.id} title={`${r.rating} out of 5, ${r.displayName}`} meta={`${p}, ${day(r.createdAt)}`} open={r.status === "pending"} tags={<span className={`tag ${r.status === "pending" ? "tag-volt" : ""}`}>{S[r.status]}</span>}><p className="whitespace-pre-line">{r.body}</p><ActionForm action={moderateReview} className="mt-4 flex flex-wrap items-center gap-3"><input type="hidden" name="id" value={r.id} /><select name="status" aria-label="Review status" defaultValue={r.status} className="field !w-44">{Object.entries(S).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><Submit className="btn btn-line">Save</Submit></ActionForm></Row>) : <Empty>No reviews yet. The shop shows a placeholder until the first one is published.</Empty>}</Section>
    <Section title="Gallery"><ActionForm key={gs.length} action={addGallery} className="panel mb-6 grid gap-4"><FilePicker name="photos" purpose="photo" label="Add photos of finished cars" accept=".png,.jpg,.jpeg,.webp" multiple max={20} /><div className="grid gap-4 sm:grid-cols-2"><Field label="Vehicle" name="vehicle" placeholder="2023 Tesla Model Y" /><Field label="Caption" name="caption" /></div><Check name="permission" label="These are our photos, or the owner gave us permission to use them." /><Submit className="btn btn-volt btn-sm justify-self-start">Add to gallery</Submit></ActionForm>
      <ul className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">{gs.map((g) => <li key={g.id} className="bg-coal">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/api/files/${g.fileId}`} alt={g.caption || g.vehicle} className="aspect-[4/3] w-full object-cover" /><ActionForm action={saveGallery} className="grid gap-3 p-4"><input type="hidden" name="id" value={g.id} /><Field id={`v${g.id}`} label="Vehicle" name="vehicle" defaultValue={g.vehicle} /><Field id={`c${g.id}`} label="Caption" name="caption" defaultValue={g.caption} /><Field id={`s${g.id}`} label="Order" name="sort" type="number" defaultValue={g.sort} /><Check name="published" label="Show in the shop" defaultChecked={g.published} /><Check name="remove" label="Delete" /><Submit className="btn btn-line btn-sm justify-self-start">Save</Submit></ActionForm></li>)}</ul></Section></>;
}
