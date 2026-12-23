"use server";
/** Public actions. Every one treats its input as untrusted. */
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/ui/Form";
import { isUuid, MAX_LAYERS, parseDoc } from "@/lib/art/doc";
import { EMAIL_RE } from "@/lib/format";
import { claimGuestWork, safeNext } from "@/server/auth/actor";
import { clientIp, DEV_USER, ensureActor, getActor, getViewer, origin, requireCustomer, supabaseServer } from "@/server/auth/session";
import { addToCart, findCode, loadCart, setQty, type AddInput } from "@/server/cart";
import { getVariantArt, getVehicle, listProducts, resolveTemplate } from "@/server/catalog";
import { createCheckout } from "@/server/checkout";
import { getDb } from "@/server/db/client";
import * as t from "@/server/db/schema";
import { devLoginEnabled, payMode, supabaseEnv } from "@/server/env";
import { friendly, UserError } from "@/server/errors";
import { ownFiles } from "@/server/files";
import { rateLimit } from "@/server/limits";
import { answerProof } from "@/server/orders";
import { getSettings } from "@/server/settings";
import { getPayments } from "@/server/stripe";
import { VEHICLE_COOKIE } from "@/server/vehicle";

const s = (d: FormData, k: string, max = 200) => String(d.get(k) ?? "").trim().slice(0, max);
const attempt = async (fn: () => Promise<FormState>): Promise<FormState> => { try { return await fn(); } catch (e) { return { error: friendly(e) }; } };
const email = (d: FormData) => { const e = s(d, "email").toLowerCase(); if (!EMAIL_RE.test(e)) throw new UserError("Please enter a valid email address."); return e; };

/* ---------- vehicle ---------- */
export async function setVehicle(vehicleId: string, trimId: string | null) {
  const v = isUuid(vehicleId) ? await getVehicle(await getDb(), vehicleId, isUuid(trimId) ? trimId : null) : null;
  if (!v) return { error: "Please pick your vehicle again." };
  (await cookies()).set(VEHICLE_COOKIE, v.trimId ? `${v.id}:${v.trimId}` : v.id, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 180 });
  revalidatePath("/", "layout");
  return {};
}
export async function clearVehicle() { (await cookies()).delete(VEHICLE_COOKIE); revalidatePath("/", "layout"); }
export async function saveVehicle(vehicleId: string, trimId: string | null) {
  const c = await requireCustomer("/account/garage"), db = await getDb();
  const v = isUuid(vehicleId) ? await getVehicle(db, vehicleId, isUuid(trimId) ? trimId : null) : null;
  if (v) await db.insert(t.savedVehicles).values({ customerId: c.id, vehicleId: v.id, trimId: v.trimId }).onConflictDoUpdate({ target: [t.savedVehicles.customerId, t.savedVehicles.vehicleId], set: { trimId: v.trimId } });
  revalidatePath("/account/garage");
}
export async function removeVehicle(d: FormData) {
  const c = await requireCustomer("/account/garage"), id = s(d, "id");
  if (isUuid(id)) await (await getDb()).delete(t.savedVehicles).where(and(eq(t.savedVehicles.id, id), eq(t.savedVehicles.customerId, c.id)));
  revalidatePath("/account/garage");
}

/* ---------- cart ---------- */
export async function addItem(i: AddInput): Promise<FormState> {
  return attempt(async () => {
    if (!["premade", "studio"].includes(i.kind)) throw new UserError("Please pick a design first.");
    await addToCart(await getDb(), await ensureActor(), i);
    revalidatePath("/", "layout");
    return { ok: "Added to your cart." };
  });
}
export async function changeQty(d: FormData) { await setQty(await getDb(), await getActor(), s(d, "id"), Number(d.get("qty")) || 0); revalidatePath("/", "layout"); }

export async function quote(rateId: string, code: string) {
  try {
    const db = await getDb(), a = await getActor();
    if (code.trim()) await rateLimit(db, `code:${await clientIp()}`, 30, 15);
    const c = code.trim() ? await findCode(db, code) : null, v = await loadCart(db, a, { rateId, code: c });
    if (c && !v.priced.codeDiscountCents && c.kind !== "free_shipping") return { error: "Your order doesn't meet the minimum for that code." };
    return { priced: v.priced };
  } catch (e) { return { error: friendly(e) }; }
}
export async function startCheckout(_p: FormState, d: FormData): Promise<FormState> {
  let url = "";
  const r = await attempt(async () => {
    const db = await getDb();
    await rateLimit(db, `checkout:${await clientIp()}`, 30, 30);
    url = (await createCheckout(db, getPayments(db), await getActor(), { email: s(d, "email"), name: s(d, "name"), rateId: s(d, "rate"), code: s(d, "code"), fitmentOk: d.get("fitment") === "on", remindOk: d.get("remind") === "on" }, payMode(), await origin())).url;
    return {};
  });
  if (r.error) return r;
  redirect(url);
}

/* ---------- studio ---------- */
export async function saveStudio(i: { id: string | null; productId: string; vehicleId: string; trimId: string | null; name: string; doc: unknown }): Promise<{ id?: string; error?: string }> {
  try {
    const db = await getDb(), a = await ensureActor();
    if (JSON.stringify(i.doc ?? null).length > 200_000) throw new UserError("That design is too large to save.");
    const doc = parseDoc(i.doc);
    if ((i.doc as { layers?: unknown[] })?.layers && (i.doc as { layers: unknown[] }).layers.length > MAX_LAYERS) throw new UserError(`Designs can have up to ${MAX_LAYERS} layers.`);
    const v = isUuid(i.vehicleId) ? await getVehicle(db, i.vehicleId, isUuid(i.trimId) ? i.trimId : null) : null;
    const [p] = isUuid(i.productId) ? await listProducts(db, { ids: [i.productId] }) : [];
    const tpl = v && p?.allowStudio ? await resolveTemplate(db, p.id, v.id, v.trimId) : null;
    if (!tpl) throw new UserError("We can't confirm this template for your vehicle.");
    // Pictures must be this person's own uploads, or artwork from the public library. Sizes come from our records.
    const mine = doc.layers.flatMap((l) => (l.type === "image" && !l.variantId ? [l.fileId] : []));
    const rows = await ownFiles(db, a, [...new Set(mine)], ["customer_art"]);
    for (const l of doc.layers) if (l.type === "image") {
      if (l.variantId) { const art = await getVariantArt(db, l.variantId, tpl.template.id); if (!art?.allowed || art.art.file?.id !== l.fileId) throw new UserError("One of the library designs isn't available any more."); l.pxW = art.art.file.w; l.pxH = art.art.file.h; }
      else { const f = rows.find((r) => r.id === l.fileId)!; l.pxW = f.widthPx ?? 1; l.pxH = f.heightPx ?? 1; }
    }
    const name = String(i.name ?? "").trim().slice(0, 80) || "Untitled design";
    const own = a.customer ? eq(t.studioDesigns.customerId, a.customer.id) : eq(t.studioDesigns.guestHash, a.guestHash!);
    if (isUuid(i.id)) {
      const [u] = await db.update(t.studioDesigns).set({ doc, name, productId: p.id, templateVersionId: tpl.version.id }).where(and(eq(t.studioDesigns.id, i.id), own)).returning({ id: t.studioDesigns.id });
      if (u) return { id: u.id };
    }
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(t.studioDesigns).where(own);
    if (n >= 200) throw new UserError("You've reached 200 saved designs. Delete some to save more.");
    return { id: (await db.insert(t.studioDesigns).values({ customerId: a.customer?.id, guestHash: a.customer ? null : a.guestHash, name, productId: p.id, templateVersionId: tpl.version.id, doc }).returning())[0].id };
  } catch (e) { return { error: friendly(e) }; }
}
export async function deleteStudio(d: FormData) {
  const a = await getActor(), id = s(d, "id"), db = await getDb();
  if (!isUuid(id) || !a.customer) return;
  // Items in a cart keep their own copy of the artwork
  await db.update(t.cartItems).set({ studioDesignId: null }).where(sql`${t.cartItems.studioDesignId} = ${id} and exists (select 1 from ${t.studioDesigns} where ${t.studioDesigns.id} = ${id} and ${t.studioDesigns.customerId} = ${a.customer.id})`);
  await db.delete(t.studioDesigns).where(and(eq(t.studioDesigns.id, id), eq(t.studioDesigns.customerId, a.customer.id)));
  revalidatePath("/account/designs");
}

/* ---------- custom design requests ---------- */
export async function requestDesign(_p: FormState, d: FormData): Promise<FormState> {
  let to = "";
  const r = await attempt(async () => {
    const db = await getDb(), a = await ensureActor(), mail = email(d), name = s(d, "name", 100);
    await rateLimit(db, `request:${await clientIp()}`, 10, 60);
    if (!name) throw new UserError("Please enter your name.");
    const v = isUuid(s(d, "vehicleId")) ? await getVehicle(db, s(d, "vehicleId"), isUuid(s(d, "trimId")) ? s(d, "trimId") : null) : null;
    const [p] = isUuid(s(d, "productId")) && v ? await listProducts(db, { vehicle: v, ids: [s(d, "productId")] }) : [];
    if (!v || !p?.allowCustom) throw new UserError("Please pick your vehicle and where the skin goes.");
    const description = s(d, "description", 4000);
    if (description.length < 10) throw new UserError("Tell us a little more about the design you want.");
    const ids = [...new Set(d.getAll("files").map(String).filter(isUuid))].slice(0, 8);
    await ownFiles(db, a, ids, ["reference"]);
    const cfg = await getSettings(db);
    const [row] = await db.insert(t.designRequests).values({ customerId: a.customer?.id, guestHash: a.customer ? null : a.guestHash, name, email: mail, vehicleId: v.id, trimId: v.trimId, productId: p.id, fileIds: ids, feeCents: cfg.customDesignFeeCents, revisionLimit: cfg.customRevisionLimit,
      brief: { description, colors: s(d, "colors", 300), text: s(d, "text", 300), styles: d.getAll("styles").map((x) => String(x).slice(0, 40)).slice(0, 12), instructions: s(d, "instructions", 2000) } }).returning();
    const [kits, mats] = await Promise.all([db.select().from(t.productKits).where(and(eq(t.productKits.productId, p.id), eq(t.productKits.active, true))).orderBy(t.productKits.sort), db.select().from(t.materials).where(eq(t.materials.active, true)).orderBy(t.materials.sort)]);
    const kit = kits.find((k) => k.id === s(d, "kitId")) ?? kits[0], mat = mats.find((m) => m.id === s(d, "materialId")) ?? mats[0];
    await addToCart(db, a, { kind: "custom", productId: p.id, kitId: kit?.id ?? "", vehicleId: v.id, trimId: v.trimId, materialId: mat?.id ?? "", qty: 1, requestId: row.id });
    revalidatePath("/", "layout");
    to = "/cart?added=request";
    return {};
  });
  if (r.error) return r;
  redirect(to);
}

/* ---------- account ---------- */
export async function toggleFavorite(designId: string): Promise<{ on?: boolean; signIn?: boolean }> {
  const c = await getViewer(), db = await getDb();
  if (!c) return { signIn: true };
  if (!isUuid(designId)) return {};
  const gone = await db.delete(t.favorites).where(and(eq(t.favorites.customerId, c.id), eq(t.favorites.designId, designId))).returning();
  if (!gone.length) await db.insert(t.favorites).values({ customerId: c.id, designId }).onConflictDoNothing();
  revalidatePath("/account/designs");
  return { on: !gone.length };
}
export async function respondToProof(_p: FormState, d: FormData): Promise<FormState> {
  return attempt(async () => {
    const c = await requireCustomer("/account"), approve = d.get("answer") === "approve";
    if (approve && d.get("sure") !== "on") throw new UserError("Tick the box to confirm you've checked the proof.");
    await answerProof(await getDb(), c.id, s(d, "proofId"), approve, s(d, "note", 2000));
    revalidatePath("/account", "layout");
    return { ok: approve ? "Approved. We'll take it from here." : "Sent. We'll update the design and send a new proof." };
  });
}
export async function saveProfile(_p: FormState, d: FormData): Promise<FormState> {
  return attempt(async () => { const c = await requireCustomer("/account"); await (await getDb()).update(t.customers).set({ name: s(d, "name", 100), phone: s(d, "phone", 40) || null }).where(eq(t.customers.id, c.id)); revalidatePath("/account"); return { ok: "Saved." }; });
}
export async function addAddress(_p: FormState, d: FormData): Promise<FormState> {
  return attempt(async () => {
    const c = await requireCustomer("/account/addresses");
    const address = { name: s(d, "name", 100), line1: s(d, "line1"), line2: s(d, "line2"), city: s(d, "city", 100), state: s(d, "state", 2).toUpperCase(), zip: s(d, "zip", 10) };
    if (!address.name || !address.line1 || !address.city || !/^[A-Z]{2}$/.test(address.state) || !/^\d{5}(-\d{4})?$/.test(address.zip)) throw new UserError("Please fill in the full address, with a two-letter state and a ZIP code.");
    await (await getDb()).insert(t.addresses).values({ customerId: c.id, label: s(d, "label", 40) || "Home", address });
    revalidatePath("/account/addresses");
    return { ok: "Address saved." };
  });
}
export async function removeAddress(d: FormData) {
  const c = await requireCustomer("/account/addresses"), id = s(d, "id");
  if (isUuid(id)) await (await getDb()).delete(t.addresses).where(and(eq(t.addresses.id, id), eq(t.addresses.customerId, c.id)));
  revalidatePath("/account/addresses");
}
/** Puts the same thing back in the cart at today's price. Custom work is reordered from its approved artwork by staff. */
export async function reorder(_p: FormState, d: FormData): Promise<FormState> {
  const r = await attempt(async () => {
    const c = await requireCustomer("/account"), db = await getDb(), id = s(d, "itemId");
    const [x] = isUuid(id) ? await db.select({ i: t.orderItems }).from(t.orderItems).innerJoin(t.orders, eq(t.orders.id, t.orderItems.orderId)).where(and(eq(t.orderItems.id, id), eq(t.orders.customerId, c.id))) : [];
    if (!x || x.i.kind === "custom") throw new UserError("Please contact us to reorder this one.");
    const i = x.i, base = { productId: i.productId, kitId: i.kitId, vehicleId: i.vehicleId, trimId: i.trimId, materialId: i.materialId, qty: 1 }, a = { customer: c, guestHash: null };
    if (i.kind === "premade") await addToCart(db, a, { ...base, kind: "premade", variantId: i.variantId! });
    else {
      const [copy] = await db.insert(t.studioDesigns).values({ customerId: c.id, name: "Reordered design", productId: i.productId, templateVersionId: i.templateVersionId, doc: i.doc! }).returning();
      await addToCart(db, a, { ...base, kind: "studio", studioDesignId: copy.id });
    }
    revalidatePath("/", "layout");
    return { ok: "1" };
  });
  if (r.error) return r;
  redirect("/cart");
}
export async function submitReview(_p: FormState, d: FormData): Promise<FormState> {
  return attempt(async () => {
    const c = await requireCustomer("/account"), db = await getDb(), id = s(d, "itemId"), rating = Number(d.get("rating")), body = s(d, "body", 2000);
    const [x] = isUuid(id) ? await db.select({ i: t.orderItems, o: t.orders }).from(t.orderItems).innerJoin(t.orders, eq(t.orders.id, t.orderItems.orderId)).where(and(eq(t.orderItems.id, id), eq(t.orders.customerId, c.id), eq(t.orders.status, "delivered"))) : [];
    if (!x) throw new UserError("You can review an item once it's been delivered.");
    if (!(rating >= 1 && rating <= 5) || body.length < 5) throw new UserError("Pick a rating and write a few words.");
    await db.insert(t.reviews).values({ orderItemId: id, productId: x.i.productId, customerId: c.id, displayName: s(d, "displayName", 40) || "EVSkinz customer", rating: Math.round(rating), body }).onConflictDoNothing();
    revalidatePath("/account", "layout");
    return { ok: "Thanks. We'll publish it after a quick check." };
  });
}

/* ---------- forms ---------- */
export async function subscribe(_p: FormState, d: FormData): Promise<FormState> {
  return attempt(async () => {
    const db = await getDb(), e = email(d);
    await rateLimit(db, `subscribe:${await clientIp()}`, 10, 60);
    await db.insert(t.subscribers).values({ email: e, source: s(d, "source", 40) || "site" }).onConflictDoUpdate({ target: t.subscribers.email, set: { unsubscribedAt: null } });
    return { ok: "You're on the list." };
  });
}
export async function sendMessage(_p: FormState, d: FormData): Promise<FormState> {
  return attempt(async () => {
    const db = await getDb(), e = email(d), name = s(d, "name", 100), message = s(d, "message", 4000);
    if (s(d, "website")) return { ok: "Thanks. We'll get back to you by email." }; // hidden field only bots fill in
    if (!name || message.length < 5) throw new UserError("Please add your name and a message.");
    await rateLimit(db, `contact:${await clientIp()}`, 5, 60);
    await db.insert(t.contactMessages).values({ name, email: e, topic: s(d, "topic", 60) || "General", message });
    return { ok: "Thanks. We'll get back to you by email." };
  });
}
/** Guests look an order up with its number plus the email used to buy it */
export async function findOrder(_p: FormState & { number?: string }, d: FormData): Promise<FormState & { view?: { number: string; status: t.Order["status"]; hasCustom: boolean; hasProof: boolean; carrier: string | null; tracking: string | null; items: string[] } }> {
  try {
    const db = await getDb(), e = email(d);
    await rateLimit(db, `track:${await clientIp()}`, 20, 15);
    const { orderDetail } = await import("@/server/orders");
    const o = await orderDetail(db, { number: s(d, "number", 20) });
    if (!o || o.order.email !== e) throw new UserError("We couldn't find an order with that number and email.");
    return { view: { number: o.order.number, status: o.order.status, hasCustom: o.hasCustom, hasProof: o.hasProof, carrier: o.order.carrier, tracking: o.order.trackingNumber, items: o.items.map((i) => `${i.snapshot.productName}, ${i.snapshot.designName ?? "custom design"} × ${i.qty}`) } };
  } catch (e) { return { error: friendly(e) }; }
}

/* ---------- sign-in ---------- */
export async function sendLogin(_p: FormState, d: FormData): Promise<FormState> {
  return attempt(async () => {
    if (!supabaseEnv()) throw new UserError("Sign-in isn't switched on yet.");
    const e = email(d);
    await rateLimit(await getDb(), `login:${await clientIp()}`, 8, 15);
    const { error } = await (await supabaseServer()).auth.signInWithOtp({ email: e, options: { shouldCreateUser: true, emailRedirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(safeNext(d.get("next")))}` } });
    if (error) { console.error("[login]", error.message); throw new UserError("We couldn't send the email. Wait a minute and try again."); }
    return { ok: `Check your inbox. We sent a sign-in link to ${e}. Open it in this browser.` };
  });
}
export async function devLogin(d: FormData) {
  if (!devLoginEnabled()) throw new Error("Not available");
  const db = await getDb(), { guestHash } = await getActor();
  const [c] = await db.select().from(t.customers).where(eq(t.customers.email, s(d, "email")));
  if (!c) return;
  (await cookies()).set(DEV_USER, c.id, { httpOnly: true, sameSite: "lax", path: "/" });
  await claimGuestWork(db, c.id, guestHash);
  redirect(safeNext(d.get("next")));
}
