/**
 * Catalog reads. One rule everywhere: a product can be shown for a vehicle only when it is published, its model and
 * location are switched on, and an APPROVED template version has a VERIFIED fitment for that exact year (and trim).
 */
import { and, asc, desc, eq, inArray, isNull, or, type SQL } from "drizzle-orm";
import type { VariantArt, Placement } from "@/lib/art/doc";
import { vehicleLabel } from "@/lib/format";
import * as t from "./db/schema";
import type { Db } from "./db/types";

export interface Vehicle { id: string; year: number; generation: string; make: string; makeSlug: string; model: string; modelSlug: string; modelId: string; trimId: string | null; trim: string | null; label: string }

export interface SelectorData { makes: { id: string; slug: string; name: string; models: { id: string; slug: string; name: string; trims: { id: string; name: string }[]; vehicles: { id: string; year: number; generation: string }[] }[] }[] }
export async function selectorData(db: Db): Promise<SelectorData> {
  const [makes, models, cars, trims] = await Promise.all([
    db.select().from(t.manufacturers).where(eq(t.manufacturers.active, true)).orderBy(asc(t.manufacturers.sort)),
    db.select().from(t.models).where(eq(t.models.active, true)).orderBy(asc(t.models.sort)),
    db.select().from(t.vehicles).where(eq(t.vehicles.active, true)).orderBy(desc(t.vehicles.year)),
    db.select().from(t.trims).where(eq(t.trims.active, true)).orderBy(asc(t.trims.name)),
  ]);
  return { makes: makes.map((m) => ({ id: m.id, slug: m.slug, name: m.name, models: models.filter((x) => x.manufacturerId === m.id).map((x) => ({ id: x.id, slug: x.slug, name: x.name, trims: trims.filter((q) => q.modelId === x.id).map(({ id, name }) => ({ id, name })), vehicles: cars.filter((c) => c.modelId === x.id).map(({ id, year, generation }) => ({ id, year, generation })) })).filter((x) => x.vehicles.length) })).filter((m) => m.models.length) };
}

export async function getVehicle(db: Db, vehicleId: string, trimId?: string | null): Promise<Vehicle | null> {
  const [r] = await db.select({ v: t.vehicles, m: t.models, k: t.manufacturers }).from(t.vehicles).innerJoin(t.models, eq(t.models.id, t.vehicles.modelId)).innerJoin(t.manufacturers, eq(t.manufacturers.id, t.models.manufacturerId)).where(and(eq(t.vehicles.id, vehicleId), eq(t.vehicles.active, true), eq(t.models.active, true), eq(t.manufacturers.active, true)));
  if (!r) return null;
  const [trim] = trimId ? await db.select().from(t.trims).where(and(eq(t.trims.id, trimId), eq(t.trims.modelId, r.m.id))) : [];
  return { id: r.v.id, year: r.v.year, generation: r.v.generation, make: r.k.name, makeSlug: r.k.slug, model: r.m.name, modelSlug: r.m.slug, modelId: r.m.id, trimId: trim?.id ?? null, trim: trim?.name ?? null, label: vehicleLabel({ year: r.v.year, make: r.k.name, model: r.m.name, generation: r.v.generation }) };
}

/** The template to cut for this product on this exact vehicle, or null if we can't confirm the fit. */
export async function resolveTemplate(db: Db, productId: string, vehicleId: string, trimId: string | null) {
  const rows = await db.select({ version: t.templateVersions, template: t.templates, trimId: t.fitments.trimId }).from(t.fitments)
    .innerJoin(t.templateVersions, eq(t.templateVersions.id, t.fitments.templateVersionId))
    .innerJoin(t.templates, eq(t.templates.id, t.templateVersions.templateId))
    .where(and(eq(t.templates.productId, productId), eq(t.templateVersions.status, "approved"), eq(t.fitments.status, "verified"), eq(t.fitments.vehicleId, vehicleId), trimId ? or(isNull(t.fitments.trimId), eq(t.fitments.trimId, trimId)) : isNull(t.fitments.trimId)));
  rows.sort((a, b) => Number(!!b.trimId) - Number(!!a.trimId) || b.version.version - a.version.version);
  const r = rows[0];
  return r?.version.geometry ? { ...r, geometry: r.version.geometry } : null;
}

/** A trim-specific fitment exists, so we need to know the trim before we can confirm */
export async function needsTrim(db: Db, productId: string, vehicleId: string) {
  const rows = await db.select({ id: t.fitments.id }).from(t.fitments).innerJoin(t.templateVersions, eq(t.templateVersions.id, t.fitments.templateVersionId)).innerJoin(t.templates, eq(t.templates.id, t.templateVersions.templateId))
    .where(and(eq(t.templates.productId, productId), eq(t.fitments.vehicleId, vehicleId), eq(t.fitments.status, "verified"), eq(t.templateVersions.status, "approved")));
  return rows.length > 0;
}

export interface ProductCard { id: string; slug: string; name: string; fromCents: number; isDemo: boolean; difficulty: number; description: string; photoId: string | null; allowPremade: boolean; allowCustom: boolean; allowStudio: boolean; location: { id: string; slug: string; name: string; singular: string; scene: t.Location["scene"] }; model: { id: string; slug: string; name: string; make: string; makeSlug: string }; years: string }

export function yearRange(years: number[]) {
  const y = [...new Set(years)].sort((a, b) => a - b), out: string[] = [];
  for (let i = 0; i < y.length; i++) { const s = y[i]; while (y[i + 1] === y[i] + 1) i++; out.push(s === y[i] ? `${s}` : `${s}–${y[i]}`); }
  return out.join(", ");
}

export async function listProducts(db: Db, f: { vehicle?: { id: string; trimId: string | null } | null; locationId?: string; modelId?: string; slug?: string; ids?: string[] } = {}): Promise<ProductCard[]> {
  const where: (SQL | undefined)[] = [eq(t.products.published, true), eq(t.locations.status, "active"), eq(t.models.active, true), eq(t.manufacturers.active, true), eq(t.templateVersions.status, "approved"), eq(t.fitments.status, "verified"), eq(t.vehicles.active, true)];
  if (f.vehicle) where.push(eq(t.fitments.vehicleId, f.vehicle.id), f.vehicle.trimId ? or(isNull(t.fitments.trimId), eq(t.fitments.trimId, f.vehicle.trimId)) : undefined);
  if (f.locationId) where.push(eq(t.products.locationId, f.locationId));
  if (f.modelId) where.push(eq(t.products.modelId, f.modelId));
  if (f.slug) where.push(eq(t.products.slug, f.slug));
  if (f.ids) { if (!f.ids.length) return []; where.push(inArray(t.products.id, f.ids)); }
  const rows = await db.select({ p: t.products, l: t.locations, m: t.models, k: t.manufacturers, year: t.vehicles.year }).from(t.products)
    .innerJoin(t.locations, eq(t.locations.id, t.products.locationId)).innerJoin(t.models, eq(t.models.id, t.products.modelId)).innerJoin(t.manufacturers, eq(t.manufacturers.id, t.models.manufacturerId))
    .innerJoin(t.templates, eq(t.templates.productId, t.products.id)).innerJoin(t.templateVersions, eq(t.templateVersions.templateId, t.templates.id)).innerJoin(t.fitments, eq(t.fitments.templateVersionId, t.templateVersions.id)).innerJoin(t.vehicles, eq(t.vehicles.id, t.fitments.vehicleId))
    .where(and(...where)).orderBy(asc(t.manufacturers.sort), asc(t.models.sort), asc(t.locations.sort));
  const by = new Map<string, { r: (typeof rows)[number]; years: number[] }>();
  for (const r of rows) { const e = by.get(r.p.id); if (e) e.years.push(r.year); else by.set(r.p.id, { r, years: [r.year] }); }
  if (!by.size) return [];
  const ids = [...by.keys()];
  const [kits, photos] = await Promise.all([
    db.select().from(t.productKits).where(and(inArray(t.productKits.productId, ids), eq(t.productKits.active, true))),
    db.select().from(t.productPhotos).where(inArray(t.productPhotos.productId, ids)).orderBy(asc(t.productPhotos.sort)),
  ]);
  return [...by.values()].filter(({ r }) => kits.some((k) => k.productId === r.p.id)).map(({ r, years }) => ({
    id: r.p.id, slug: r.p.slug, name: r.p.name, isDemo: r.p.isDemo, difficulty: r.p.difficulty, description: r.p.description, allowPremade: r.p.allowPremade, allowCustom: r.p.allowCustom, allowStudio: r.p.allowStudio,
    fromCents: r.p.basePriceCents + Math.min(...kits.filter((k) => k.productId === r.p.id).map((k) => k.priceDeltaCents)),
    photoId: photos.find((q) => q.productId === r.p.id && q.kind !== "before")?.fileId ?? null,
    location: { id: r.l.id, slug: r.l.slug, name: r.l.name, singular: r.l.singular, scene: r.l.scene }, model: { id: r.m.id, slug: r.m.slug, name: r.m.name, make: r.k.name, makeSlug: r.k.slug }, years: yearRange(years),
  }));
}

export async function getProduct(db: Db, slug: string) {
  const [card] = await listProducts(db, { slug });
  if (!card) return null;
  const [[p], kits, photos, mats, revs] = await Promise.all([
    db.select().from(t.products).where(eq(t.products.id, card.id)),
    db.select().from(t.productKits).where(and(eq(t.productKits.productId, card.id), eq(t.productKits.active, true))).orderBy(asc(t.productKits.sort)),
    db.select().from(t.productPhotos).where(eq(t.productPhotos.productId, card.id)).orderBy(asc(t.productPhotos.sort)),
    db.select().from(t.materials).where(eq(t.materials.active, true)).orderBy(asc(t.materials.sort)),
    db.select().from(t.reviews).where(and(eq(t.reviews.productId, card.id), eq(t.reviews.status, "published"))).orderBy(desc(t.reviews.createdAt)),
  ]);
  return { ...p, card, kits, photos, materials: mats, reviews: revs };
}

export const activeLocations = (db: Db) => db.select().from(t.locations).where(inArray(t.locations.status, ["active", "coming_soon"])).orderBy(asc(t.locations.sort));

/* ---------- designs ---------- */

export const inSeason = (c: { active: boolean; startsOn: string | null; endsOn: string | null }, today = new Date().toISOString().slice(0, 10)) => c.active && (!c.startsOn || c.startsOn <= today) && (!c.endsOn || c.endsOn >= today);
export async function listCollections(db: Db) { return (await db.select().from(t.collections).orderBy(asc(t.collections.sort))).filter((c) => inSeason(c)); }

export interface DesignCard { id: string; slug: string; name: string; description: string; tags: string[]; featured: boolean; isDemo: boolean; priceDeltaCents: number; createdAt: Date; collections: { slug: string; name: string }[]; variants: { id: string; name: string; colors: string[] }[]; allTemplates: boolean; templateIds: string[]; sold: number }

export async function listDesigns(db: Db, f: { q?: string; collection?: string; sort?: string; featured?: boolean; templateId?: string; ids?: string[]; slug?: string } = {}): Promise<DesignCard[]> {
  const where: SQL[] = [eq(t.designs.published, true)];
  if (f.featured) where.push(eq(t.designs.featured, true));
  if (f.slug) where.push(eq(t.designs.slug, f.slug));
  if (f.ids) { if (!f.ids.length) return []; where.push(inArray(t.designs.id, f.ids)); }
  const [ds, links, variants, places, sales] = await Promise.all([
    db.select().from(t.designs).where(and(...where)),
    db.select({ designId: t.designCollections.designId, c: t.collections }).from(t.designCollections).innerJoin(t.collections, eq(t.collections.id, t.designCollections.collectionId)),
    db.select().from(t.designVariants).where(eq(t.designVariants.active, true)).orderBy(asc(t.designVariants.sort)),
    db.select().from(t.designTemplates),
    db.select({ designId: t.orderItems.designId, qty: t.orderItems.qty }).from(t.orderItems).innerJoin(t.orders, eq(t.orders.id, t.orderItems.orderId)).where(eq(t.orders.mode, "live")),
  ]);
  const words = (f.q ?? "").toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
  const out = ds.map((d): DesignCard & { shown: boolean } => {
    const all = links.filter((l) => l.designId === d.id), live = all.filter((l) => inSeason(l.c));
    return { id: d.id, slug: d.slug, name: d.name, description: d.description, tags: d.tags, featured: d.featured, isDemo: d.isDemo, priceDeltaCents: d.priceDeltaCents, createdAt: d.createdAt, allTemplates: d.allTemplates,
      collections: live.map((l) => ({ slug: l.c.slug, name: l.c.name })), variants: variants.filter((v) => v.designId === d.id && (d.patternKey || v.artFileId)).map((v) => ({ id: v.id, name: v.name, colors: v.colors })), templateIds: places.filter((p) => p.designId === d.id).map((p) => p.templateId),
      sold: sales.filter((s) => s.designId === d.id).reduce((s, x) => s + x.qty, 0),
      // A design that only lives in out-of-season collections is hidden with them
      shown: !all.length || live.length > 0 };
  }).filter((d) => d.shown && d.variants.length && (!f.collection || d.collections.some((c) => c.slug === f.collection)) && (!f.templateId || d.allTemplates || d.templateIds.includes(f.templateId))
    && words.every((w) => `${d.name} ${d.description} ${d.tags.join(" ")} ${d.collections.map((c) => c.name).join(" ")} ${d.variants.map((v) => v.name).join(" ")}`.toLowerCase().includes(w)));
  const newest = (a: DesignCard, b: DesignCard) => +b.createdAt - +a.createdAt;
  out.sort(f.sort === "name" ? (a, b) => a.name.localeCompare(b.name) : f.sort === "price" ? (a, b) => a.priceDeltaCents - b.priceDeltaCents || newest(a, b) : f.sort === "new" ? newest : (a, b) => b.sold - a.sold || Number(b.featured) - Number(a.featured) || newest(a, b));
  return out.map(({ shown: _s, ...d }) => { void _s; return d; });
}

/** Everything needed to draw one color version of a design, plus its placement on a template. */
export async function getVariantArt(db: Db, variantId: string, templateId?: string): Promise<{ art: VariantArt; design: typeof t.designs.$inferSelect; variant: typeof t.designVariants.$inferSelect; placement?: Placement; allowed: boolean } | null> {
  const [r] = await db.select({ v: t.designVariants, d: t.designs, f: t.files }).from(t.designVariants).innerJoin(t.designs, eq(t.designs.id, t.designVariants.designId)).leftJoin(t.files, eq(t.files.id, t.designVariants.artFileId)).where(eq(t.designVariants.id, variantId));
  if (!r || (!r.d.patternKey && !r.f?.widthPx)) return null;
  const [p] = templateId ? await db.select().from(t.designTemplates).where(and(eq(t.designTemplates.designId, r.d.id), eq(t.designTemplates.templateId, templateId))) : [];
  return { design: r.d, variant: r.v, placement: p, allowed: r.d.published && r.v.active && (r.d.allTemplates || !!p),
    art: { variantId, name: `${r.d.name} · ${r.v.name}`, pattern: r.d.patternKey, colors: r.v.colors, file: r.f?.widthPx ? { id: r.f.id, w: r.f.widthPx, h: r.f.heightPx! } : null } };
}
