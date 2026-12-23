import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { Studio } from "@/components/studio/Studio";
import { designDoc, isUuid, type ArtDoc } from "@/lib/art/doc";
import { getActor } from "@/server/auth/session";
import { getProduct, getVariantArt, listDesigns, resolveTemplate } from "@/server/catalog";
import { getDb } from "@/server/db/client";
import { designVariants, studioDesigns } from "@/server/db/schema";
import { getSettings } from "@/server/settings";
import { storageReady } from "@/server/storage";
import { myVehicle } from "@/server/vehicle";

export const metadata: Metadata = { title: "Design studio", robots: { index: false } };
export default async function StudioPage({ params, searchParams }: { params: Promise<{ product: string }>; searchParams: Promise<{ saved?: string; variant?: string }> }) {
  const db = await getDb(), p = await getProduct(db, (await params).product), q = await searchParams, v = await myVehicle();
  if (!p?.allowStudio) notFound();
  const tpl = v && (await resolveTemplate(db, p.id, v.id, v.trimId));
  if (!v || !tpl) redirect(`/products/${p.slug}`);
  const a = await getActor(), [s, designs] = await Promise.all([getSettings(db), listDesigns(db, { templateId: tpl.template.id })]);
  let doc: ArtDoc = { v: 1, background: "#181818", layers: [] }, saved: { id: string; name: string } | null = null, moved = false;
  if (isUuid(q.saved)) {
    const [d] = await db.select().from(studioDesigns).where(and(eq(studioDesigns.id, q.saved), a.customer ? eq(studioDesigns.customerId, a.customer.id) : eq(studioDesigns.guestHash, a.guestHash ?? "none")));
    if (d) { doc = d.doc; moved = d.templateVersionId !== tpl.version.id; saved = moved ? null : { id: d.id, name: d.name }; }
  } else if (isUuid(q.variant)) { const x = await getVariantArt(db, q.variant, tpl.template.id); if (x?.allowed) doc = designDoc(x.art, tpl.geometry, x.placement); }
  const vars = await db.select({ id: designVariants.id, colors: designVariants.colors, file: designVariants.artFileId, designId: designVariants.designId }).from(designVariants);
  const library = await Promise.all(designs.flatMap((d) => d.variants.map(async (x) => { const r = vars.find((y) => y.id === x.id)!, art = r.file ? await getVariantArt(db, x.id) : null; return { id: x.id, name: `${d.name}, ${x.name}`, key: d.id, colors: x.colors, file: art?.art.file ?? null }; })));
  const patterns = new Map(await Promise.all(designs.map(async (d) => [d.id, (await getVariantArt(db, d.variants[0].id))?.art.pattern ?? null] as const)));
  return <Studio product={{ id: p.id, slug: p.slug, name: p.name, scene: p.card.location.scene, base: p.basePriceCents }} vehicle={{ id: v.id, trimId: v.trimId, label: v.label }} geometry={tpl.geometry} isDemo={tpl.version.isDemo} initial={doc} saved={saved} moved={moved} uploads={storageReady()} fee={s.studioFeeCents}
    library={library.map((l) => ({ ...l, pattern: patterns.get(l.key) ?? null }))} kits={p.kits.map((k) => ({ id: k.id, name: k.name, delta: k.priceDeltaCents }))} materials={p.materials.map((m) => ({ id: m.id, name: m.name, delta: m.priceDeltaCents }))} />;
}
