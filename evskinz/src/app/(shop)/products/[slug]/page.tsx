import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { ProductCard } from "@/components/shop/cards";
import { ProductBuyer } from "@/components/shop/ProductBuyer";
import { DIFFICULTY } from "@/lib/content";
import { priceTag } from "@/lib/format";
import { getProduct, listDesigns, listProducts, resolveTemplate, selectorData } from "@/server/catalog";
import { getDb } from "@/server/db/client";
import { bundles, shippingRates } from "@/server/db/schema";
import { siteUrl } from "@/server/env";
import { getSettings } from "@/server/settings";
import { myVehicle } from "@/server/vehicle";

type P = { params: Promise<{ slug: string }>; searchParams: Promise<{ design?: string | string[] }> };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const p = await getProduct(await getDb(), (await params).slug);
  if (!p) return {};
  return { title: p.seoTitle || `${p.name}: custom vinyl graphics`, description: p.seoDescription || p.description.slice(0, 155), alternates: { canonical: `/products/${p.slug}` }, robots: p.isDemo ? { index: false } : undefined };
}
export default async function ProductPage({ params, searchParams }: P) {
  const db = await getDb(), p = await getProduct(db, (await params).slug);
  if (!p) notFound();
  const v = await myVehicle(), tpl = v ? await resolveTemplate(db, p.id, v.id, v.trimId) : null;
  const [designs, selector, s, related, rates, sets] = await Promise.all([listDesigns(db, { templateId: tpl?.template.id }), selectorData(db), getSettings(db), listProducts(db, { modelId: p.modelId }), db.select().from(shippingRates).where(eq(shippingRates.active, true)).orderBy(shippingRates.sort), db.select().from(bundles).where(and(eq(bundles.active, true)))]);
  const design = (await searchParams).design, deals = sets.filter((b) => b.locationIds.includes(p.locationId));
  const avg = p.reviews.length ? p.reviews.reduce((a, r) => a + r.rating, 0) / p.reviews.length : 0;
  // Search engines only get product data for things people can really buy
  const ld = p.isDemo ? null : { "@context": "https://schema.org", "@type": "Product", name: p.name, description: p.description, sku: p.slug, brand: { "@type": "Brand", name: "EVSkinz" }, ...(p.photos[0] ? { image: p.photos.map((x) => `${siteUrl()}/api/files/${x.fileId}`) } : {}), offers: { "@type": "Offer", priceCurrency: "USD", price: (p.card.fromCents / 100).toFixed(2), availability: "https://schema.org/InStock", url: `${siteUrl()}/products/${p.slug}` }, ...(avg ? { aggregateRating: { "@type": "AggregateRating", ratingValue: avg.toFixed(1), reviewCount: p.reviews.length } } : {}) };
  return <div className="wrap py-10">
    {ld && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />}
    <nav aria-label="Breadcrumb" className="hint mb-4"><Link href="/shop" className="link">Shop</Link> / <Link href={`/shop/${p.card.model.makeSlug}/${p.card.model.slug}`} className="link">{p.card.model.make} {p.card.model.name}</Link></nav>
    <div className="mb-8"><h1 className="!text-[clamp(2.5rem,5.5vw,4rem)]">{p.name}</h1><p className="mt-2 text-lg text-[#d6d6d6]">Fits {p.card.years}{avg ? ` · ${avg.toFixed(1)} out of 5 from ${p.reviews.length} verified ${p.reviews.length === 1 ? "review" : "reviews"}` : ""}</p>
      {p.isDemo && <p className="mt-4 border border-dashed border-volt p-3"><strong>Demonstration product.</strong> The shape, sizes, specs and price are placeholders, and it can&apos;t be bought through a live checkout.</p>}</div>
    <ProductBuyer key={`${v?.id}${v?.trimId}`} product={{ id: p.id, slug: p.slug, name: p.name, base: p.basePriceCents, scene: p.card.location.scene, allowPremade: p.allowPremade, allowCustom: p.allowCustom, allowStudio: p.allowStudio }}
      kits={p.kits.map((k) => ({ id: k.id, name: k.name, delta: k.priceDeltaCents }))} materials={p.materials.map((m) => ({ id: m.id, name: m.name, finish: m.finish, description: m.description, delta: m.priceDeltaCents }))}
      designs={designs.map((d) => ({ id: d.id, name: d.name, collection: d.collections[0]?.name ?? "", text: `${d.name} ${d.tags.join(" ")} ${d.collections.map((c) => c.name).join(" ")}`.toLowerCase(), delta: d.priceDeltaCents, variants: d.variants.map((x) => ({ id: x.id, name: x.name })) }))}
      vehicle={v} fit={tpl && { templateVersionId: tpl.version.id }} selector={selector} photos={p.photos.map((x) => ({ id: x.fileId, kind: x.kind, alt: x.alt || p.name }))} startVariant={typeof design === "string" ? design : undefined} fees={{ custom: s.customDesignFeeCents, studio: s.studioFeeCents, revisions: s.customRevisionLimit }} />
    <div className="mt-20 grid gap-x-16 gap-y-12 lg:grid-cols-2">
      <section><h2 className="!text-3xl">About this skin</h2><p className="mt-4 text-[#d6d6d6]">{p.description}</p><h3 className="mt-8 !text-xl">In the box</h3><ul className="mt-2 list-disc pl-5 text-[#d6d6d6]">{p.includes.map((x) => <li key={x}>{x}</li>)}</ul>
        <h3 className="mt-8 !text-xl">Materials</h3><dl className="mt-2">{p.materials.map((m) => <div key={m.id} className="flex justify-between gap-6 border-b border-edge py-2"><dt className="font-semibold">{m.name}</dt><dd className="text-right text-[#d6d6d6]">{m.finish}</dd></div>)}</dl></section>
      <section id="fits" className="scroll-mt-24"><h2 className="!text-3xl">Fit</h2><p className="mt-4 text-[#d6d6d6]">Checked for the {p.card.model.make} {p.card.model.name}, {p.card.years}. Model years aren&apos;t interchangeable, so please choose yours exactly.</p>
        <details className="mt-4 bg-coal p-4"><summary className="font-semibold">Choose a different vehicle</summary><div className="mt-4"><ProductVehicle selector={selector} v={v} /></div></details>
        {!!deals.length && <><h3 className="mt-8 !text-xl">Matching sets cost less</h3><ul className="mt-2">{deals.map((b) => <li key={b.id} className="border-b border-edge py-2"><strong>{b.percentOff}% off</strong> {b.description || b.name}</li>)}</ul><p className="hint mt-2">Use the same design and color for the same vehicle. The discount shows in your cart.</p></>}
        <h3 className="mt-8 !text-xl">Shipping</h3><ul className="mt-2">{rates.map((r) => <li key={r.id} className="flex justify-between gap-6 border-b border-edge py-2"><span>{r.name}{r.detail ? `, ${r.detail}` : ""}</span><span>{priceTag(r.priceCents)}{r.freeOverCents ? `, free over ${priceTag(r.freeOverCents)}` : ""}</span></li>)}</ul></section>
      <section className="lg:col-span-2"><h2 className="!text-3xl">Installation</h2><p className="mt-3 text-[#d6d6d6]">{DIFFICULTY[p.difficulty]}{p.installMinutes ? `. Plan on ${p.installMinutes}.` : "."}</p><ol className="mt-5 grid gap-x-10 gap-y-4 md:grid-cols-2">{p.installSteps.map((x, i) => <li key={i} className="flex gap-4"><span className="font-display text-3xl font-extrabold leading-none text-volt">{i + 1}</span><span>{x}</span></li>)}</ol></section>
      <section className="lg:col-span-2"><h2 className="!text-3xl">Reviews</h2>{p.reviews.length ? <ul className="mt-5 grid gap-5 md:grid-cols-2">{p.reviews.map((r) => <li key={r.id} className="panel"><p aria-label={`${r.rating} out of 5`}>{"★".repeat(r.rating)}</p><p className="mt-1">{r.body}</p><p className="hint mt-2">{r.displayName}, verified purchase</p></li>)}</ul> : <p className="mt-3 text-[#d6d6d6]">No reviews yet. Only people who&apos;ve received this skin can leave one.</p>}</section>
    </div>
    {related.length > 1 && <section className="mt-20"><h2 className="!text-3xl">Match it on your {p.card.model.name}</h2><div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{related.filter((x) => x.id !== p.id).map((x) => <ProductCard key={x.id} p={x} />)}</div></section>}
  </div>;
}
import { VehicleSelector } from "@/components/site/VehicleSelector";
import type { SelectorData, Vehicle } from "@/server/catalog";
const ProductVehicle = ({ selector, v }: { selector: SelectorData; v: Vehicle | null }) => <VehicleSelector key={v?.id} data={selector} current={v} stacked button="Check fit" />;
