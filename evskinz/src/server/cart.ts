/** Server-side cart. The browser only ever sends ids; price, fit and availability are looked up again every time. */
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { designDoc, isUuid, type ArtDoc } from "@/lib/art/doc";
import { calculatePrice, type PriceCode, type Priced, type PriceItem } from "@/lib/pricing";
import type { Actor } from "./auth/actor";
import { getVariantArt, getVehicle, listProducts, resolveTemplate } from "./catalog";
import * as t from "./db/schema";
import type { Db } from "./db/types";
import { payMode, type PayMode } from "./env";
import { UserError } from "./errors";
import { getSettings } from "./settings";

const mine = (a: Actor) => (a.customer ? eq(t.carts.customerId, a.customer.id) : a.guestHash ? eq(t.carts.guestHash, a.guestHash) : sql`false`);
export async function findCart(db: Db, a: Actor) { return (await db.select().from(t.carts).where(and(mine(a), isNull(t.carts.convertedAt))).limit(1))[0] ?? null; }
async function ensureCart(db: Db, a: Actor) {
  const c = await findCart(db, a);
  if (c) return c;
  if (!a.customer && !a.guestHash) throw new UserError("Please allow cookies to use the cart.");
  return (await db.insert(t.carts).values(a.customer ? { customerId: a.customer.id, email: a.customer.email } : { guestHash: a.guestHash }).returning())[0];
}
export async function cartCount(db: Db, a: Actor) {
  const [r] = await db.select({ n: sql<number>`coalesce(sum(${t.cartItems.qty}), 0)::int` }).from(t.cartItems).innerJoin(t.carts, eq(t.carts.id, t.cartItems.cartId)).where(and(mine(a), isNull(t.carts.convertedAt)));
  return r.n;
}

export interface AddInput { kind: t.ItemKind; productId: string; kitId: string; vehicleId: string; trimId?: string | null; materialId: string; qty: number; variantId?: string; studioDesignId?: string; requestId?: string }

export async function addToCart(db: Db, a: Actor, i: AddInput) {
  for (const k of ["productId", "kitId", "vehicleId", "materialId"] as const) if (!isUuid(i[k])) throw new UserError("Please pick every option first.");
  const qty = Math.min(50, Math.max(1, Math.floor(Number(i.qty)) || 1));
  const vehicle = await getVehicle(db, i.vehicleId, isUuid(i.trimId) ? i.trimId : null);
  const tpl = vehicle && (await resolveTemplate(db, i.productId, vehicle.id, vehicle.trimId));
  if (!vehicle || !tpl) throw new UserError("We haven't confirmed this skin fits that vehicle yet.");
  const row: typeof t.cartItems.$inferInsert = { cartId: "", kind: i.kind, productId: i.productId, kitId: i.kitId, vehicleId: vehicle.id, trimId: vehicle.trimId, materialId: i.materialId, qty, templateVersionId: tpl.version.id };
  if (i.kind === "premade") {
    const v = isUuid(i.variantId) ? await getVariantArt(db, i.variantId, tpl.template.id) : null;
    if (!v?.allowed) throw new UserError("Please pick a design that's available for this skin.");
    row.variantId = v.variant.id;
  } else if (i.kind === "studio") {
    const [d] = isUuid(i.studioDesignId) ? await db.select().from(t.studioDesigns).where(eq(t.studioDesigns.id, i.studioDesignId)) : [];
    if (!d || !((a.customer && d.customerId === a.customer.id) || (a.guestHash && d.guestHash === a.guestHash))) throw new UserError("We couldn't find that design.");
    if (d.templateVersionId !== tpl.version.id) throw new UserError("This design was made for a different vehicle. Open it in the studio to move it over.");
    row.studioDesignId = d.id; row.doc = d.doc;
  } else {
    const [r] = isUuid(i.requestId) ? await db.select().from(t.designRequests).where(eq(t.designRequests.id, i.requestId)) : [];
    if (!r || r.status !== "unpaid" || !((a.customer && r.customerId === a.customer.id) || (a.guestHash && r.guestHash === a.guestHash))) throw new UserError("We couldn't find that design request.");
    row.requestId = r.id;
  }
  const cart = await ensureCart(db, a);
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(t.cartItems).where(eq(t.cartItems.cartId, cart.id));
  if (n >= 30) throw new UserError("Your cart is full. Check out, then start another.");
  if (i.kind === "premade") {
    const same = (await db.select().from(t.cartItems).where(and(eq(t.cartItems.cartId, cart.id), eq(t.cartItems.kind, "premade"), eq(t.cartItems.variantId, row.variantId!), eq(t.cartItems.kitId, i.kitId), eq(t.cartItems.vehicleId, vehicle.id), eq(t.cartItems.materialId, i.materialId)))).find((x) => x.trimId === vehicle.trimId);
    if (same) { await db.update(t.cartItems).set({ qty: Math.min(50, same.qty + qty) }).where(eq(t.cartItems.id, same.id)); return touch(db, cart.id); }
  }
  // Validate product, kit and material by loading the line exactly as checkout will
  const line = await loadLine(db, { ...row, id: "new", cartId: cart.id, trimId: row.trimId ?? null, variantId: row.variantId ?? null, studioDesignId: row.studioDesignId ?? null, requestId: row.requestId ?? null, doc: row.doc ?? null, templateVersionId: tpl.version.id, qty, createdAt: new Date() }, "test", await getSettings(db));
  if (!line || line.problems.length) throw new UserError(line?.problems[0] ?? "That skin isn't available any more.");
  await db.insert(t.cartItems).values({ ...row, cartId: cart.id });
  await touch(db, cart.id);
}
const touch = async (db: Db, id: string) => { await db.update(t.carts).set({ updatedAt: new Date(), remindedAt: null }).where(eq(t.carts.id, id)); };

export async function setQty(db: Db, a: Actor, itemId: string, qty: number) {
  const cart = await findCart(db, a);
  if (!cart || !isUuid(itemId)) return;
  const w = and(eq(t.cartItems.id, itemId), eq(t.cartItems.cartId, cart.id));
  if (qty > 0) await db.update(t.cartItems).set({ qty: Math.min(50, Math.floor(qty)) }).where(w); else await db.delete(t.cartItems).where(w);
  await touch(db, cart.id);
}

export interface CartLine {
  id: string; kind: t.ItemKind; qty: number; problems: string[]; isDemo: boolean;
  snapshot: t.ItemSnapshot; doc: ArtDoc | null; price: PriceItem; revisionLimit: number;
  ids: { productId: string; kitId: string; vehicleId: string; trimId: string | null; materialId: string; templateVersionId: string; designId: string | null; variantId: string | null; requestId: string | null };
}

async function loadLine(db: Db, i: typeof t.cartItems.$inferSelect, mode: PayMode, s: Awaited<ReturnType<typeof getSettings>>): Promise<CartLine | null> {
  const [[card], [product], [kit], [material], vehicle] = await Promise.all([
    listProducts(db, { ids: [i.productId] }),
    db.select().from(t.products).where(eq(t.products.id, i.productId)),
    db.select().from(t.productKits).where(and(eq(t.productKits.id, i.kitId), eq(t.productKits.productId, i.productId), eq(t.productKits.active, true))),
    db.select().from(t.materials).where(and(eq(t.materials.id, i.materialId), eq(t.materials.active, true))),
    getVehicle(db, i.vehicleId, i.trimId),
  ]);
  if (!product) return null;
  const tpl = vehicle && (await resolveTemplate(db, i.productId, vehicle.id, vehicle.trimId));
  const problems: string[] = [];
  if (!card || !kit || !material) problems.push("This option isn't available any more. Please remove it.");
  if (!vehicle || !tpl) problems.push("We can't confirm the fit for this vehicle any more. Please remove it.");
  let doc: ArtDoc | null = null, designId: string | null = null, matchKey: string | null = null, designDeltaCents = 0, designFeeCents = 0, revisionLimit = 0, designName: string | null = null, variantName: string | null = null, designDemo = false;
  if (i.kind === "premade") {
    const v = i.variantId ? await getVariantArt(db, i.variantId, tpl?.template.id) : null;
    if (!v?.allowed) problems.push("This design isn't available any more. Please pick another.");
    if (v) { designId = v.design.id; matchKey = v.variant.id; designDeltaCents = v.design.priceDeltaCents; designName = v.design.name; variantName = v.variant.name; designDemo = v.design.isDemo; if (tpl) doc = designDoc(v.art, tpl.geometry, v.placement); }
    if (!product.allowPremade) problems.push("This skin doesn't offer library designs any more.");
  } else if (i.kind === "studio") {
    doc = i.doc; designDeltaCents = s.studioFeeCents; designName = "Your studio design";
    if (tpl && i.templateVersionId !== tpl.version.id) problems.push("The template for this skin was updated after you designed it. Open your design in the studio and confirm it again.");
    if (!doc || !product.allowStudio) problems.push("This design can't be ordered. Please remove it.");
  } else {
    const [r] = i.requestId ? await db.select().from(t.designRequests).where(eq(t.designRequests.id, i.requestId)) : [];
    if (!r || r.status !== "unpaid" || !product.allowCustom) problems.push("This design request can't be ordered any more. Please remove it.");
    if (r) { designFeeCents = r.feeCents; revisionLimit = r.revisionLimit; designName = "Custom design by our team"; }
  }
  const isDemo = product.isDemo || !!tpl?.version.isDemo || designDemo;
  if (isDemo && mode === "live") problems.push("This is a demonstration product and can't be bought yet.");
  return {
    id: i.id, kind: i.kind, qty: i.qty, problems, isDemo, doc, revisionLimit,
    snapshot: { productName: product.name, productSlug: product.slug, locationId: product.locationId, locationName: card?.location.name ?? "", vehicle: vehicle?.label ?? "Unknown vehicle", modelName: vehicle ? `${vehicle.make} ${vehicle.model}` : "", trim: vehicle?.trim ?? null, templateCode: tpl?.template.code ?? "", templateVersion: tpl?.version.version ?? 0, kitName: kit?.name ?? "", pieces: kit?.pieces ?? [], materialName: material?.name ?? "", materialFinish: material?.finish ?? "", designName, variantName, isDemo },
    price: { id: i.id, basePriceCents: product.basePriceCents, kitDeltaCents: kit?.priceDeltaCents ?? 0, materialDeltaCents: material?.priceDeltaCents ?? 0, designDeltaCents, designFeeCents, qty: i.qty, vehicleId: i.vehicleId, locationId: product.locationId, matchKey },
    ids: { productId: i.productId, kitId: i.kitId, vehicleId: i.vehicleId, trimId: vehicle?.trimId ?? null, materialId: i.materialId, templateVersionId: tpl?.version.id ?? "", designId, variantId: i.variantId, requestId: i.requestId },
  };
}

export async function findCode(db: Db, raw: string): Promise<PriceCode> {
  const code = raw.trim().toUpperCase().slice(0, 40), now = new Date();
  const [c] = await db.select().from(t.discountCodes).where(eq(t.discountCodes.code, code));
  if (!c || !c.active || (c.startsAt && c.startsAt > now) || (c.endsAt && c.endsAt < now) || (c.maxUses != null && c.uses >= c.maxUses)) throw new UserError("That code isn't valid.");
  return { code: c.code, kind: c.kind, value: c.value, minSubtotalCents: c.minSubtotalCents };
}

export interface CartView { cart: typeof t.carts.$inferSelect | null; lines: CartLine[]; priced: Priced; rates: (typeof t.shippingRates.$inferSelect)[]; rate: typeof t.shippingRates.$inferSelect | null; blocked: boolean }

export async function loadCart(db: Db, a: Actor, o: { rateId?: string; code?: PriceCode | null; mode?: PayMode } = {}): Promise<CartView> {
  const cart = await findCart(db, a);
  const [items, s, bundles, rates] = await Promise.all([
    cart ? db.select().from(t.cartItems).where(eq(t.cartItems.cartId, cart.id)).orderBy(asc(t.cartItems.createdAt)) : [],
    getSettings(db),
    db.select().from(t.bundles).where(eq(t.bundles.active, true)),
    db.select().from(t.shippingRates).where(eq(t.shippingRates.active, true)).orderBy(asc(t.shippingRates.sort)),
  ]);
  const lines = (await Promise.all(items.map((i) => loadLine(db, i, o.mode ?? payMode(), s)))).filter((l): l is CartLine => !!l);
  const rate = rates.find((r) => r.id === o.rateId) ?? rates[0] ?? null;
  return { cart, lines, rates, rate, blocked: lines.some((l) => l.problems.length > 0), priced: calculatePrice(lines.map((l) => l.price), { bundles, code: o.code ?? null, shipping: rate }) };
}
