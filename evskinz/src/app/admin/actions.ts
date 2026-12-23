"use server";
/** Admin actions. Each one checks the role itself: hiding a page is never the only protection. */
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/ui/Form";
import { isUuid } from "@/lib/art/doc";
import { EMAIL_RE, slugify } from "@/lib/format";
import { ORDER_STATUSES } from "@/lib/status";
import * as a from "@/server/admin";
import { isAdmin, isStaff } from "@/server/auth/actor";
import { getViewer } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import * as t from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import { friendly, UserError } from "@/server/errors";
import { addNote, allowRevision, refundOrder, sendProof, setStatus, ship } from "@/server/orders";
import { saveSettings, type Settings } from "@/server/settings";
import { getStorage } from "@/server/storage";
import { stripeRefund } from "@/server/stripe";

/* ---------- reading forms ---------- */
type D = FormData;
const s = (d: D, k: string, max = 300) => String(d.get(k) ?? "").replace(/\r\n/g, "\n").trim().slice(0, max);
const req = (d: D, k: string, label: string, max = 200) => { const v = s(d, k, max); if (!v) throw new UserError(`Fill in “${label}”.`); return v; };
const id = (d: D, k = "id") => { const v = s(d, k); return isUuid(v) ? v : null; };
const must = (d: D, k = "id") => { const v = id(d, k); if (!v) throw new UserError(k === "file" || k === "svg" ? "Upload the file first." : "Pick an item from the list first."); return v; };
const on = (d: D, k: string) => d.get(k) === "on";
const num = (d: D, k: string, label: string, lo: number, hi: number, dflt?: number) => {
  const raw = s(d, k).replace(/[$,\s]/g, "");
  if (!raw && dflt !== undefined) return dflt;
  const v = Number(raw);
  if (!raw || !Number.isFinite(v) || v < lo || v > hi) throw new UserError(`“${label}” has to be a number from ${lo} to ${hi}.`);
  return v;
};
const int = (...x: Parameters<typeof num>) => Math.round(num(...x));
const cents = (d: D, k: string, label: string, lo = 0, dflt?: number) => Math.round(num(d, k, label, lo, 100_000, dflt) * 100);
const lines = (d: D, k: string) => s(d, k, 8000).split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 40);
const pick = <T extends string>(d: D, k: string, all: readonly T[]) => { const v = s(d, k) as T; if (!all.includes(v)) throw new UserError("Pick an option from the list."); return v; };
const date = (d: D, k: string) => { const v = s(d, k); return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null; };
const slug = (d: D, name: string) => { const v = slugify(s(d, "slug") || name); if (!v) throw new UserError("Use letters or numbers in the web address."); return v; };

type Work = (db: Db, me: t.Customer) => Promise<string | void>;
async function run(ok: (c: t.Customer | null) => boolean, fn: Work): Promise<FormState> {
  try {
    const me = await getViewer();
    if (!me || !ok(me)) throw new UserError("You don't have access to do that. Sign in with a staff account.");
    const r = await fn(await getDb(), me);
    revalidatePath("/", "layout");
    return { ok: r || "Saved." };
  } catch (e) { return { error: friendly(a.dbMessage(e)) }; }
}
const staff = (fn: Work) => run(isStaff, fn);
const admin = (fn: Work) => run(isAdmin, fn);
const who = (c: t.Customer) => c.name || c.email;

/* ---------- orders (production staff and admins) ---------- */
export const changeStatus = async (_p: FormState, d: D) => staff(async (db, me) => { await setStatus(db, must(d), pick(d, "status", ORDER_STATUSES), who(me)); return "Status updated."; });
export const shipOrder = async (_p: FormState, d: D) => staff(async (db, me) => { await ship(db, must(d), s(d, "carrier"), s(d, "tracking"), who(me)); return "Marked as shipped."; });
export const uploadProof = async (_p: FormState, d: D) => staff(async (db, me) => { await sendProof(db, must(d), must(d, "file"), s(d, "note", 2000), who(me)); return "Proof sent to the customer."; });
export const writeNote = async (_p: FormState, d: D) => staff(async (db, me) => { await addNote(db, must(d), s(d, "text", 4000), who(me)); return "Note added."; });
export const giveRevision = async (_p: FormState, d: D) => staff(async (db, me) => { await allowRevision(db, must(d), who(me)); return "One more revision allowed."; });
export const setFinalArt = async (_p: FormState, d: D) => staff(async (db, me) => {
  const file = must(d, "file");
  const [f] = await db.select().from(t.files).where(and(eq(t.files.id, file), eq(t.files.purpose, "cut_file"), eq(t.files.status, "ready")));
  if (!f) throw new UserError("Upload the file first.");
  const [i] = await db.update(t.orderItems).set({ finalArtFileId: file }).where(eq(t.orderItems.id, must(d))).returning();
  if (i) await db.insert(t.orderEvents).values({ orderId: i.orderId, text: `Print-ready file added: ${f.name}`, actor: who(me), customerVisible: false });
  return "Print-ready file saved. It's now in the production download.";
});
export const refund = async (_p: FormState, d: D) => admin(async (db, me) => { await refundOrder(db, must(d), cents(d, "amount", "Amount", 0.01), s(d, "reason", 500), who(me), stripeRefund); return "Refund sent."; });

/* ---------- vehicles ---------- */
export const saveMake = async (_p: FormState, d: D) => admin(async (db) => {
  const name = req(d, "name", "Name"), v = { name, slug: slug(d, name), active: on(d, "active"), sort: int(d, "sort", "Order", 0, 999, 0) }, i = id(d);
  if (i) await db.update(t.manufacturers).set(v).where(eq(t.manufacturers.id, i)); else await db.insert(t.manufacturers).values(v);
});
export const saveModel = async (_p: FormState, d: D) => admin(async (db) => {
  const name = req(d, "name", "Name"), i = id(d), v = { name, slug: slug(d, name), intro: s(d, "intro", 1000), active: on(d, "active"), sort: int(d, "sort", "Order", 0, 999, 0), ...(id(d, "photo") ? { photoFileId: id(d, "photo") } : {}) };
  if (i) await db.update(t.models).set(v).where(eq(t.models.id, i)); else await db.insert(t.models).values({ ...v, manufacturerId: must(d, "makeId") });
});
export const addYears = async (_p: FormState, d: D) => admin(async (db) => {
  const modelId = must(d, "modelId"), from = int(d, "from", "From year", 1990, 2100), to = int(d, "to", "To year", 1990, 2100, from);
  if (to < from || to - from > 30) throw new UserError("Check the years: “to” has to come after “from”.");
  const rows = Array.from({ length: to - from + 1 }, (_, k) => ({ modelId, year: from + k, generation: s(d, "generation", 60) }));
  const added = await db.insert(t.vehicles).values(rows).onConflictDoNothing().returning();
  return `${added.length} added. They stay unavailable for each product until you confirm the fit on a template.`;
});
export const saveYear = async (_p: FormState, d: D) => admin(async (db) => {
  const i = must(d);
  if (on(d, "remove")) { await db.delete(t.vehicles).where(eq(t.vehicles.id, i)); return "Removed."; }
  await db.update(t.vehicles).set({ generation: s(d, "generation", 60), active: on(d, "active") }).where(eq(t.vehicles.id, i));
});
export const saveTrim = async (_p: FormState, d: D) => admin(async (db) => {
  const i = id(d), v = { name: req(d, "name", "Trim"), active: on(d, "active") };
  if (i) await db.update(t.trims).set(v).where(eq(t.trims.id, i)); else await db.insert(t.trims).values({ name: v.name, modelId: must(d, "modelId") });
});
export const saveLocation = async (_p: FormState, d: D) => admin(async (db) => {
  const name = req(d, "name", "Name"), i = id(d);
  const v = { name, slug: slug(d, name), singular: req(d, "singular", "Product name"), tagline: s(d, "tagline"), description: s(d, "description", 2000), status: pick(d, "status", ["active", "coming_soon", "hidden"] as const), scene: pick(d, "scene", ["frunk", "b-pillar", "door-jamb", "interior", "exterior"] as const), sort: int(d, "sort", "Order", 0, 999, 0), ...(id(d, "photo") ? { photoFileId: id(d, "photo") } : {}) };
  if (i) await db.update(t.locations).set(v).where(eq(t.locations.id, i)); else await db.insert(t.locations).values(v);
});

/* ---------- products ---------- */
export async function createProduct(_p: FormState, d: D): Promise<FormState> {
  let to = "";
  const r = await admin(async (db) => {
    const name = req(d, "name", "Name");
    const [p] = await db.insert(t.products).values({ name, slug: await a.freeSlug(db, t.products, name), modelId: must(d, "modelId"), locationId: must(d, "locationId"), basePriceCents: cents(d, "price", "Price") }).returning();
    await db.insert(t.productKits).values({ productId: p.id, name: "Complete kit" });
    to = `/admin/products/${p.id}`;
  });
  if (to) redirect(to);
  return r;
}
export const saveProduct = async (_p: FormState, d: D) => admin(async (db) => {
  const i = must(d), name = req(d, "name", "Name"), publish = on(d, "published");
  await db.update(t.products).set({
    name, slug: slug(d, name), description: s(d, "description", 4000), basePriceCents: cents(d, "price", "Price"), includes: lines(d, "includes"), installSteps: lines(d, "steps"), installMinutes: s(d, "minutes", 60), difficulty: int(d, "difficulty", "Difficulty", 1, 4),
    allowPremade: on(d, "allowPremade"), allowCustom: on(d, "allowCustom"), allowStudio: on(d, "allowStudio"), isDemo: on(d, "isDemo"), seoTitle: s(d, "seoTitle", 120) || null, seoDescription: s(d, "seoDescription", 300) || null, ...(publish ? {} : { published: false }),
  }).where(eq(t.products.id, i));
  if (!publish) return "Saved. This product isn't in the shop.";
  const bad = await a.publishProblems(db, i);
  if (bad.length) { await db.update(t.products).set({ published: false }).where(eq(t.products.id, i)); throw new UserError(`Your changes are saved, but the product isn't published yet. ${bad.join(" ")}`); }
  await db.update(t.products).set({ published: true }).where(eq(t.products.id, i));
  return "Saved and published.";
});
export const saveKit = async (_p: FormState, d: D) => admin(async (db) => {
  const i = id(d);
  if (i && on(d, "remove")) { await db.delete(t.productKits).where(eq(t.productKits.id, i)); return "Removed."; }
  const v = { name: req(d, "name", "Name"), pieces: d.getAll("pieces").map(String).slice(0, 40), priceDeltaCents: cents(d, "delta", "Price change", -100_000, 0), active: on(d, "active"), sort: int(d, "sort", "Order", 0, 999, 0) };
  if (i) await db.update(t.productKits).set(v).where(eq(t.productKits.id, i)); else await db.insert(t.productKits).values({ ...v, productId: must(d, "productId") });
});
export const addPhotos = async (_p: FormState, d: D) => admin(async (db) => {
  const files = d.getAll("photos").map(String).filter(isUuid);
  if (!files.length) throw new UserError("Upload a photo first.");
  const v = { productId: must(d, "productId"), kind: pick(d, "kind", ["installed", "before", "after", "detail"] as const), alt: req(d, "alt", "What the photo shows") };
  await db.insert(t.productPhotos).values(files.map((fileId, sort) => ({ ...v, fileId, sort })));
  return "Photos added.";
});
export const removePhoto = async (_p: FormState, d: D) => admin(async (db) => { await db.delete(t.productPhotos).where(eq(t.productPhotos.id, must(d))); return "Removed."; });

/* ---------- templates ---------- */
export async function createTemplate(_p: FormState, d: D): Promise<FormState> {
  let to = "";
  const r = await admin(async (db) => {
    const [x] = await db.insert(t.templates).values({ productId: must(d, "productId"), code: req(d, "code", "Code", 40).toUpperCase(), name: req(d, "name", "Name") }).returning();
    to = `/admin/templates/${x.id}`;
  });
  if (to) redirect(to);
  return r;
}
export const uploadVersion = async (_p: FormState, d: D) => admin(async (db) => {
  const inch = s(d, "unit") === "in" ? 25.4 : 1;
  const v = await a.addTemplateVersion(db, getStorage(), must(d, "templateId"), { fileId: must(d, "svg"), cutFileId: id(d, "cut"), widthMm: num(d, "width", "Artboard width", 0.1, 10_000) * inch, bleedMm: num(d, "bleed", "Bleed", 0, 25), safeMm: num(d, "safe", "Safe zone", 0, 50), notes: s(d, "notes", 2000) });
  return `Version ${v.version} is ready to check: ${v.geometry!.pieces.length} piece${v.geometry!.pieces.length === 1 ? "" : "s"} found.`;
});
export const approveTemplate = async (_p: FormState, d: D) => admin(async (db, me) => { if (!on(d, "sure")) throw new UserError("Tick the box to confirm you checked it."); await a.approveVersion(db, must(d), who(me)); return "Approved and locked."; });
export const retireTemplate = async (_p: FormState, d: D) => admin(async (db) => { await db.update(t.templateVersions).set({ status: "retired" }).where(and(eq(t.templateVersions.id, must(d)), eq(t.templateVersions.status, "approved"))); return "Retired. New orders can't use it."; });
export const deleteDraft = async (_p: FormState, d: D) => admin(async (db) => { await db.delete(t.templateVersions).where(and(eq(t.templateVersions.id, must(d)), eq(t.templateVersions.status, "draft"))); return "Draft deleted."; });
export const addFitments = async (_p: FormState, d: D) => admin(async (db) => {
  const cars = d.getAll("vehicles").map(String).filter(isUuid), templateVersionId = must(d, "versionId"), trimId = id(d, "trimId");
  if (!cars.length) throw new UserError("Pick at least one model year.");
  await db.insert(t.fitments).values(cars.map((vehicleId) => ({ templateVersionId, vehicleId, trimId }))).onConflictDoNothing();
  return "Added. Confirm each one after you've test-fitted it.";
});
export const updateFitment = async (_p: FormState, d: D) => admin(async (db, me) => {
  if (s(d, "status") === "remove") { await db.delete(t.fitments).where(eq(t.fitments.id, must(d))); return "Removed."; }
  await a.setFitment(db, must(d), pick(d, "status", ["pending", "verified", "rejected"] as const), s(d, "note", 500), who(me));
});

/* ---------- designs ---------- */
export async function createDesign(_p: FormState, d: D): Promise<FormState> {
  let to = "";
  const r = await admin(async (db) => {
    const name = req(d, "name", "Name", 80);
    const [x] = await db.insert(t.designs).values({ name, slug: await a.freeSlug(db, t.designs, name), patternKey: a.checkPattern(s(d, "patternKey")) }).returning();
    to = `/admin/designs/${x.id}`;
  });
  if (to) redirect(to);
  return r;
}
export const saveDesign = async (_p: FormState, d: D) => admin(async (db) => {
  const i = must(d), name = req(d, "name", "Name", 80), publish = on(d, "published"), cols = d.getAll("collections").map(String).filter(isUuid);
  await db.transaction(async (tx) => {
    await tx.update(t.designs).set({ name, slug: slug(d, name), description: s(d, "description", 1000), tags: s(d, "tags", 400).toLowerCase().split(",").map((x) => x.trim()).filter(Boolean), patternKey: a.checkPattern(s(d, "patternKey")), priceDeltaCents: cents(d, "delta", "Extra price", 0, 0), featured: on(d, "featured"), rights: s(d, "rights", 500), isDemo: on(d, "isDemo"), allTemplates: on(d, "allTemplates"), ...(publish ? {} : { published: false }) }).where(eq(t.designs.id, i));
    await tx.delete(t.designCollections).where(eq(t.designCollections.designId, i));
    if (cols.length) await tx.insert(t.designCollections).values(cols.map((collectionId) => ({ designId: i, collectionId })));
  });
  if (!publish) return "Saved. This design isn't in the shop.";
  const bad = await a.designProblems(db, i);
  if (bad.length) { await db.update(t.designs).set({ published: false }).where(eq(t.designs.id, i)); throw new UserError(`Your changes are saved, but the design isn't published yet. ${bad.join(" ")}`); }
  await db.update(t.designs).set({ published: true }).where(eq(t.designs.id, i));
  return "Saved and published.";
});
export const saveVariant = async (_p: FormState, d: D) => admin(async (db) => {
  const i = id(d), v = { name: req(d, "name", "Color name", 60), colors: a.parseColors(s(d, "colors")), active: on(d, "active"), sort: int(d, "sort", "Order", 0, 999, 0), ...(id(d, "art") ? { artFileId: id(d, "art") } : {}) };
  if (i) await db.update(t.designVariants).set(v).where(eq(t.designVariants.id, i)); else await db.insert(t.designVariants).values({ ...v, active: true, designId: must(d, "designId") });
});
export const savePlacement = async (_p: FormState, d: D) => admin(async (db) => {
  const key = { designId: must(d, "designId"), templateId: must(d, "templateId") };
  if (on(d, "remove")) { await db.delete(t.designTemplates).where(and(eq(t.designTemplates.designId, key.designId), eq(t.designTemplates.templateId, key.templateId))); return "Back to standard placement."; }
  const v = { scale: num(d, "scale", "Size", 10, 1000, 100) / 100, offsetX: num(d, "offsetX", "Move right", -2000, 2000, 0), offsetY: num(d, "offsetY", "Move down", -2000, 2000, 0), rotation: num(d, "rotation", "Rotate", -360, 360, 0) };
  await db.insert(t.designTemplates).values({ ...key, ...v }).onConflictDoUpdate({ target: [t.designTemplates.designId, t.designTemplates.templateId], set: v });
});
export const bulkUpload = async (_p: FormState, d: D) => admin(async (db) => { const n = await a.bulkDesigns(db, d.getAll("art").map(String).filter(isUuid), { collectionId: id(d, "collectionId"), rights: s(d, "rights", 500), publish: on(d, "publish") }); return `${n} design${n === 1 ? "" : "s"} added.`; });
export const saveCollection = async (_p: FormState, d: D) => admin(async (db) => {
  const name = req(d, "name", "Name"), i = id(d), v = { name, slug: slug(d, name), description: s(d, "description", 1000), startsOn: date(d, "startsOn"), endsOn: date(d, "endsOn"), active: on(d, "active"), sort: int(d, "sort", "Order", 0, 999, 0) };
  if (v.startsOn && v.endsOn && v.endsOn < v.startsOn) throw new UserError("The end date is before the start date.");
  if (i) await db.update(t.collections).set(v).where(eq(t.collections.id, i)); else await db.insert(t.collections).values(v);
});

/* ---------- pricing ---------- */
export const saveCode = async (_p: FormState, d: D) => admin(async (db) => {
  const i = id(d), kind = pick(d, "kind", ["percent", "fixed", "free_shipping"] as const), code = req(d, "code", "Code", 30).toUpperCase().replace(/\s+/g, "");
  const value = kind === "percent" ? int(d, "value", "Percent off", 1, 100) : kind === "fixed" ? cents(d, "value", "Amount off", 0.01) : 0, ends = date(d, "endsOn"), starts = date(d, "startsOn");
  const v = { code, kind, value, minSubtotalCents: cents(d, "min", "Minimum order", 0, 0), startsAt: starts ? new Date(`${starts}T07:00:00Z`) : null, endsAt: ends ? new Date(+new Date(`${ends}T06:59:59Z`) + 86400_000) : null, maxUses: s(d, "maxUses") ? int(d, "maxUses", "Total uses", 1, 1_000_000) : null, active: on(d, "active") };
  if (i) await db.update(t.discountCodes).set(v).where(eq(t.discountCodes.id, i)); else await db.insert(t.discountCodes).values(v);
});
export const saveBundle = async (_p: FormState, d: D) => admin(async (db) => {
  const i = id(d), locationIds = d.getAll("locations").map(String).filter(isUuid), v = { name: req(d, "name", "Name"), description: s(d, "description"), locationIds, percentOff: int(d, "percent", "Percent off", 1, 90), active: on(d, "active") };
  if (locationIds.length < 2) throw new UserError("A set needs at least two locations.");
  if (i) await db.update(t.bundles).set(v).where(eq(t.bundles.id, i)); else await db.insert(t.bundles).values(v);
});
export const saveMaterial = async (_p: FormState, d: D) => admin(async (db) => {
  const i = id(d), v = { name: req(d, "name", "Name"), finish: s(d, "finish", 60), description: s(d, "description", 1000), priceDeltaCents: cents(d, "delta", "Price change", -1000, 0), active: on(d, "active"), sort: int(d, "sort", "Order", 0, 999, 0) };
  if (i) await db.update(t.materials).set(v).where(eq(t.materials.id, i)); else await db.insert(t.materials).values(v);
});
export const saveRate = async (_p: FormState, d: D) => admin(async (db) => {
  const i = id(d), v = { name: req(d, "name", "Name"), detail: s(d, "detail"), priceCents: cents(d, "price", "Price"), freeOverCents: s(d, "freeOver") ? cents(d, "freeOver", "Free over") : null, active: on(d, "active"), sort: int(d, "sort", "Order", 0, 999, 0) };
  if (i) await db.update(t.shippingRates).set(v).where(eq(t.shippingRates.id, i)); else await db.insert(t.shippingRates).values(v);
});

/* ---------- content, people, settings ---------- */
export const moderateReview = async (_p: FormState, d: D) => admin(async (db) => { await db.update(t.reviews).set({ status: pick(d, "status", ["pending", "published", "rejected"] as const) }).where(eq(t.reviews.id, must(d))); });
export const addGallery = async (_p: FormState, d: D) => admin(async (db) => {
  if (!on(d, "permission")) throw new UserError("Confirm that you're allowed to use these photos.");
  const files = d.getAll("photos").map(String).filter(isUuid);
  if (!files.length) throw new UserError("Upload a photo first.");
  await db.insert(t.galleryItems).values(files.map((fileId) => ({ fileId, caption: s(d, "caption"), vehicle: s(d, "vehicle") })));
  return "Added to the gallery.";
});
export const saveGallery = async (_p: FormState, d: D) => admin(async (db) => {
  const i = must(d);
  if (on(d, "remove")) { await db.delete(t.galleryItems).where(eq(t.galleryItems.id, i)); return "Removed."; }
  await db.update(t.galleryItems).set({ caption: s(d, "caption"), vehicle: s(d, "vehicle"), published: on(d, "published"), sort: int(d, "sort", "Order", 0, 999, 0) }).where(eq(t.galleryItems.id, i));
});
export const handleMessage = async (_p: FormState, d: D) => admin(async (db) => { await db.update(t.contactMessages).set({ handled: s(d, "handled") === "1" }).where(eq(t.contactMessages.id, must(d))); });
export const changeRole = async (_p: FormState, d: D) => admin(async (db, me) => {
  const email = s(d, "email").toLowerCase();
  if (!EMAIL_RE.test(email)) throw new UserError("Enter a valid email address.");
  await a.setRole(db, me, email, pick(d, "role", ["customer", "production", "admin"] as const));
});
export const updateSettings = async (_p: FormState, d: D) => admin(async (db) => {
  const v: Partial<Settings> = { customDesignFeeCents: cents(d, "customDesignFeeCents", "Custom design fee"), studioFeeCents: cents(d, "studioFeeCents", "Design studio fee"), customRevisionLimit: int(d, "customRevisionLimit", "Revisions included", 0, 20) };
  for (const k of ["contactEmail", "contactPhone", "shopLocation", "instagram", "facebook", "tiktok", "youtube"] as const) {
    v[k] = s(d, k);
    if (["instagram", "facebook", "tiktok", "youtube"].includes(k) && v[k] && !/^https:\/\//.test(v[k]!)) throw new UserError(`The ${k} link has to start with https://`);
  }
  if (v.contactEmail && !EMAIL_RE.test(v.contactEmail)) throw new UserError("Enter a valid contact email.");
  await saveSettings(db, v);
});
