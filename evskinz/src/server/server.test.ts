import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { unzipSync } from "fflate";
import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";
import { addTemplateVersion, approveVersion, bulkDesigns, designProblems, publishProblems, setFitment, setRole } from "./admin";
import { generateArtwork, type AiProvider } from "./ai";
import { salesReport } from "./analytics";
import { claimGuestWork, type Actor } from "./auth/actor";
import { addToCart, cartCount, loadCart } from "./cart";
import { getVehicle, listDesigns, listProducts, resolveTemplate } from "./catalog";
import { createCheckout, fulfillCheckout, simulatedPayments, type Payments } from "./checkout";
import * as t from "./db/schema";
import type { Db } from "./db/types";
import { payMode } from "./env";
import { canOpen, finishUpload, startUpload } from "./files";
import { answerProof, orderDetail, refundOrder, sendProof, setStatus, ship } from "./orders";
import { productionPackage } from "./production";
import { diskStorage } from "./storage";
import { testDb } from "./test/db";

let db: Db, admin: t.Customer, customer: t.Customer, material: string, car: string, trim: string;
const st = diskStorage(mkdtempSync(path.join(tmpdir(), "evs-")));
const guest = (h = "g1"): Actor => ({ customer: null, guestHash: h });
const one = async <T>(p: Promise<T[]>) => (await p)[0];
const frunk = () => one(db.select().from(t.products).where(eq(t.products.slug, "tesla-model-y-frunk-skin")));
const pillar = () => one(db.select().from(t.products).where(eq(t.products.slug, "tesla-model-y-b-pillar-skin")));
const kit = (productId: string) => one(db.select().from(t.productKits).where(eq(t.productKits.productId, productId)));
const buy = { email: "Buyer@Example.com", name: "Buyer", fitmentOk: true, remindOk: false };
const premade = async (a: Actor, p: t.Product, qty = 1) => { const d = (await listDesigns(db, { slug: "contour" }))[0]; await addToCart(db, a, { kind: "premade", productId: p.id, kitId: (await kit(p.id)).id, vehicleId: car, materialId: material, qty, variantId: d.variants[0].id }); };
const order = async (a: Actor) => { const pay = simulatedPayments(db); const c = await createCheckout(db, pay, a, buy, "simulated", "http://x"); return (await fulfillCheckout(db, pay, new URL(c.url).searchParams.get("session_id")!))!; };

beforeAll(async () => {
  db = await testDb();
  [admin, , customer] = await db.select().from(t.customers);
  material = (await one(db.select().from(t.materials))).id;
  const m = await one(db.select().from(t.models).where(eq(t.models.slug, "model-y")));
  car = (await one(db.select().from(t.vehicles).where(and(eq(t.vehicles.modelId, m.id), eq(t.vehicles.year, 2023))))).id;
  trim = (await one(db.select().from(t.trims).where(eq(t.trims.modelId, m.id)))).id;
});

describe("fitment", () => {
  it("only offers products with an approved template and a verified fit for that exact year", async () => {
    const p = await frunk();
    const tpl = (await resolveTemplate(db, p.id, car, null))!;
    expect((await listProducts(db, { vehicle: { id: car, trimId: null } })).length).toBe(3);
    const fit = and(eq(t.fitments.templateVersionId, tpl.version.id), eq(t.fitments.vehicleId, car));
    await db.update(t.fitments).set({ status: "pending" }).where(fit);
    expect((await listProducts(db, { vehicle: { id: car, trimId: null } })).map((x) => x.location.slug)).not.toContain("frunk-skins");
    await expect(premade(guest("nofit"), p)).rejects.toThrow(/fits/);
    // Verified for one trim only: needs that trim
    await db.update(t.fitments).set({ status: "verified", trimId: trim }).where(fit);
    expect(await resolveTemplate(db, p.id, car, null)).toBeNull();
    expect(await resolveTemplate(db, p.id, car, trim)).not.toBeNull();
    await db.update(t.fitments).set({ trimId: null }).where(eq(t.fitments.trimId, trim));
  });
  it("locks approved template shapes", async () => {
    const v = await one(db.select().from(t.templateVersions));
    await expect(db.update(t.templateVersions).set({ geometry: null }).where(eq(t.templateVersions.id, v.id))).rejects.toThrow();
    await db.update(t.templateVersions).set({ notes: "ok" }).where(eq(t.templateVersions.id, v.id));
  });
  it("hides switched-off makes", async () => {
    await db.update(t.manufacturers).set({ active: false }).where(eq(t.manufacturers.slug, "tesla"));
    expect(await getVehicle(db, car)).toBeNull(); expect(await listProducts(db)).toEqual([]);
    await db.update(t.manufacturers).set({ active: true }).where(eq(t.manufacturers.slug, "tesla"));
  });
});

describe("designs", () => {
  it("searches, and hides out-of-season collections", async () => {
    expect((await listDesigns(db, { q: "camo pixel" })).map((d) => d.slug)).toEqual(["bitmap"]);
    expect((await listDesigns(db, { collection: "seasonal" })).length).toBe(2);
    await db.update(t.collections).set({ endsOn: "2020-01-01" }).where(eq(t.collections.slug, "seasonal"));
    expect(await listDesigns(db, { q: "sweater" })).toEqual([]);
  });
});

describe("cart and checkout", () => {
  it("prices from the database and applies the matching-set discount", async () => {
    const a = guest("bundle");
    await premade(a, await frunk()); await premade(a, await frunk()); await premade(a, await pillar());
    const c = await loadCart(db, a, { mode: "test" });
    expect(c.lines.map((l) => l.qty)).toEqual([2, 1]);
    expect(c.priced).toMatchObject({ subtotalCents: 34700, bundleDiscountCents: 1980, shippingCents: 0 });
  });
  it("never sells demo products through a live checkout", async () => {
    const a = guest("live"); await premade(a, await frunk());
    await expect(createCheckout(db, simulatedPayments(db), a, buy, "live", "http://x")).rejects.toThrow(/can't be ordered/);
    await expect(createCheckout(db, simulatedPayments(db), a, buy, "off", "http://x")).rejects.toThrow(/isn't open/);
    expect(payMode({ NODE_ENV: "production" })).toBe("off");
    expect(payMode({ STRIPE_SECRET_KEY: "sk_live_1" })).toBe("live");
    expect(payMode({ STRIPE_SECRET_KEY: "sk_test_1" })).toBe("test");
  });
  it("needs the fit confirmed", async () => {
    const a = guest("fit"); await premade(a, await frunk());
    await expect(createCheckout(db, simulatedPayments(db), a, { ...buy, fitmentOk: false }, "simulated", "http://x")).rejects.toThrow(/confirm/);
  });
  it("creates the order once and freezes what was bought", async () => {
    const a = guest("once"); await premade(a, await frunk());
    const pay = simulatedPayments(db), c = await createCheckout(db, pay, a, buy, "simulated", "http://x");
    const id = `sim_${c.checkoutId}`;
    const [x, y] = await Promise.all([fulfillCheckout(db, pay, id), fulfillCheckout(db, pay, id)]);
    expect(x!.id).toBe(y!.id); expect(x!.email).toBe("buyer@example.com"); expect(x!.number).toMatch(/^EVS-1\d{4}$/);
    expect(await cartCount(db, a)).toBe(0);
    const p = await frunk();
    await db.update(t.products).set({ name: "Renamed", basePriceCents: 1 }).where(eq(t.products.id, p.id));
    const d = (await orderDetail(db, { id: x!.id }))!;
    expect(d.items[0].snapshot).toMatchObject({ productName: "Tesla Model Y frunk skin", templateVersion: 1, vehicle: "2023 Tesla Model Y (Original)" });
    expect(d.items[0].unitCents).toBe(14900); expect(d.items[0].doc?.layers).toHaveLength(1);
    await db.update(t.products).set({ name: p.name, basePriceCents: p.basePriceCents }).where(eq(t.products.id, p.id));
  });
  it("refuses a payment whose amount doesn't match", async () => {
    const a = guest("amt"); await premade(a, await frunk());
    const sim = simulatedPayments(db), c = await createCheckout(db, sim, a, buy, "simulated", "http://x");
    const cheat: Payments = { ...sim, get: async (id) => ({ ...(await sim.get(id))!, total: 100 }) };
    await expect(fulfillCheckout(db, cheat, `sim_${c.checkoutId}`)).rejects.toThrow(/expected/);
    expect((await one(db.select().from(t.checkouts).where(eq(t.checkouts.id, c.checkoutId)))).status).toBe("mismatch");
  });
  it("moves a guest cart into the account on sign-in", async () => {
    await premade(guest("claim"), await frunk());
    await claimGuestWork(db, customer.id, "claim");
    expect(await cartCount(db, { customer, guestHash: null })).toBe(1);
    expect(await cartCount(db, guest("claim"))).toBe(0);
  });
});

const png = (w = 300, h = 200) => sharp({ create: { width: w, height: h, channels: 3, background: "#ff0000" } }).png().toBuffer();
async function upload(a: Actor, purpose: t.FilePurpose, name: string, bytes: Uint8Array) {
  const { id } = await startUpload(db, st, a, { purpose, name, size: bytes.length });
  await st.write((await one(db.select().from(t.files).where(eq(t.files.id, id)))).path, bytes, "");
  return finishUpload(db, st, a, id);
}
describe("uploads", () => {
  it("checks type, content, owner and permission", async () => {
    await expect(startUpload(db, st, guest(), { purpose: "customer_art", name: "x.exe", size: 5 })).rejects.toThrow(/type/);
    await expect(startUpload(db, st, guest(), { purpose: "design_art", name: "x.png", size: 5 })).rejects.toThrow(/can't upload/);
    await expect(upload(guest(), "customer_art", "fake.png", Buffer.from("<script>"))).rejects.toThrow(/isn't really/);
    const f = await upload(guest(), "customer_art", "me.png", await png());
    expect(f).toMatchObject({ widthPx: 300, heightPx: 200, status: "ready" });
    expect(await canOpen(db, f, guest(), true)).toBe(true);
    expect(await canOpen(db, f, guest("other"), false)).toBe(false);
    expect(await canOpen(db, f, { customer: admin, guestHash: null }, true)).toBe(true);
    const pub = await upload({ customer: admin, guestHash: null }, "design_art", "d.png", await png());
    expect(await canOpen(db, pub, guest("other"), false)).toBe(true);
    expect(await canOpen(db, pub, guest("other"), true)).toBe(false);
  });
});

describe("custom design, proofs and production", () => {
  it("can't be produced until the customer approves, and respects the revision limit", async () => {
    const a: Actor = { customer, guestHash: null }, p = await frunk();
    await db.delete(t.cartItems);
    const [r] = await db.insert(t.designRequests).values({ customerId: customer.id, name: "C", email: customer.email, vehicleId: car, productId: p.id, brief: { description: "Wolves", colors: "", text: "", styles: [], instructions: "" }, feeCents: 7500, revisionLimit: 1 }).returning();
    await addToCart(db, a, { kind: "custom", productId: p.id, kitId: (await kit(p.id)).id, vehicleId: car, materialId: material, qty: 1, requestId: r.id });
    const o = await order(a);
    const item = (await orderDetail(db, { id: o.id }))!.items[0];
    expect(o.totalCents).toBe(14900 + 7500);
    await expect(setStatus(db, o.id, "printing", "Admin")).rejects.toThrow(/approve/);
    await expect(ship(db, o.id, "UPS", "1Z", "Admin")).rejects.toThrow(/approve/);
    const proof = async () => sendProof(db, item.id, (await upload({ customer: admin, guestHash: null }, "proof", "p.png", await png())).id, "", "Admin");
    const latest = async () => (await orderDetail(db, { id: o.id }))!.items[0].proofs[0];
    await proof();
    await expect(answerProof(db, admin.id, (await latest()).id, true, "")).rejects.toThrow(/not found/);
    await expect(answerProof(db, customer.id, (await latest()).id, false, " ")).rejects.toThrow(/what to change/);
    await answerProof(db, customer.id, (await latest()).id, false, "More wolves");
    await proof();
    await expect(answerProof(db, customer.id, (await latest()).id, false, "Again")).rejects.toThrow(/revisions/);
    await answerProof(db, customer.id, (await latest()).id, true, "");
    const d = (await orderDetail(db, { id: o.id }))!;
    expect(d.order.status).toBe("preparing"); expect(d.block).toBeNull();
    await expect(db.update(t.proofs).set({ staffNote: "x" }).where(eq(t.proofs.id, d.items[0].proofs[0].id))).rejects.toThrow();
  });

  it("exports true-size print and cut files with the right pieces", async () => {
    const a = guest("prod"), p = await pillar();
    const f = await upload(a, "customer_art", "photo.png", await png(1200, 1200));
    const tpl = (await resolveTemplate(db, p.id, car, null))!;
    const doc = { v: 1 as const, background: "#112233", layers: [
      { id: "l0", type: "image" as const, x: 80, y: 80, w: 60, h: 60, rotation: 10, opacity: 1, fileId: f.id, pxW: 1200, pxH: 1200, name: "photo" },
      { id: "l1", type: "text" as const, text: "VOLT", font: "saira" as const, size: 30, color: "#FFE500", x: 80, y: 250, rotation: 0, opacity: 0.9 }] };
    const [s] = await db.insert(t.studioDesigns).values({ guestHash: "prod", productId: p.id, templateVersionId: tpl.version.id, doc }).returning();
    const k = await one(db.select().from(t.productKits).where(and(eq(t.productKits.productId, p.id), eq(t.productKits.name, "Driver side only"))));
    const add = (who: Actor) => addToCart(db, who, { kind: "studio", productId: p.id, kitId: k.id, vehicleId: car, materialId: material, qty: 2, studioDesignId: s.id });
    await expect(add(guest("thief"))).rejects.toThrow(/couldn't find/);
    await add(a);
    const o = await order(a);
    const z = unzipSync((await productionPackage(db, st, (await orderDetail(db, { id: o.id }))!)).data);
    const names = Object.keys(z), read = (re: RegExp) => Buffer.from(z[names.find((n) => re.test(n))!]).toString("latin1");
    const cut = read(/-CUT\.svg$/), print = read(/-PRINT\.svg$/), pdf = read(/PRINT\+CUT\.pdf$/), ticket = read(/TICKET/);
    expect(cut).toContain('id="cut-driver"'); expect(cut).toContain("opening-driver-camera"); expect(cut).not.toContain("cut-passenger");
    expect(cut).toContain(`width="${tpl.geometry.widthMm + 20}mm"`);
    expect(print).not.toContain("cut-driver"); expect(print).not.toContain("<text"); expect(print).toContain("data:image/png;base64");
    expect(Buffer.from(z[names.find((n) => n.includes("originals/"))!]).equals(Buffer.from((await st.read(f.path))!))).toBe(true);
    expect(pdf).toContain("CutContour");
    const box = /MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(pdf)!;
    expect(Number(box[1])).toBeCloseTo(((tpl.geometry.widthMm + 20) * 72) / 25.4, 1);
    expect(ticket).toContain(o.number); expect(ticket).toContain("DO NOT PRODUCE"); expect(ticket).toContain("Quantity:  2");
  });
});

describe("refunds and reports", () => {
  it("never refunds more than was paid, and undoes a failed refund", async () => {
    const a = guest("ref"); await premade(a, await frunk());
    const o = await order(a), calls: number[] = [], send = async (_p: string, c: number) => { calls.push(c); return "re_1"; };
    await expect(refundOrder(db, o.id, 100, "", "Admin", send)).rejects.toThrow(/wasn't paid/);
    await db.update(t.orders).set({ mode: "live", stripePaymentIntentId: "pi_1" }).where(eq(t.orders.id, o.id));
    await refundOrder(db, o.id, 5000, "", "Admin", send);
    await expect(refundOrder(db, o.id, o.totalCents, "", "Admin", send)).rejects.toThrow(/left to refund/);
    await expect(refundOrder(db, o.id, 100, "", "Admin", async () => { throw new Error("no"); })).rejects.toThrow(/nothing was sent/);
    expect(calls).toEqual([5000]);
    const r = await salesReport(db, 30);
    expect(r).toMatchObject({ orders: 1, revenue: o.totalCents - 5000 });
    expect(r.daily.reduce((s, x) => s + x.cents, 0)).toBe(r.revenue);
  });
});

describe("AI generator (not connected)", () => {
  it("enforces moderation, limits and credits", async () => {
    let fail = false;
    const p: AiProvider = { moderate: async (q) => ({ ok: !q.includes("bad") }), generate: async () => { if (fail) throw new Error("x"); return { fileIds: [], costCents: 4 }; } };
    const go = (q: string) => generateArtwork(db, p, customer, q, { aiDailyLimit: 4, aiFreeGenerations: 1 });
    await go("mountains");
    await expect(go("mountains")).rejects.toThrow(/credits/);
    await db.insert(t.aiCredits).values({ customerId: customer.id, balance: 1 });
    fail = true; await expect(go("mountains")).rejects.toThrow(/weren't charged/); fail = false;
    expect((await go("mountains")).usedCredit).toBe(true);
    await expect(go("bad idea")).rejects.toThrow(/can't create/);
    await go("mountains").catch(() => {});
    expect((await one(db.select().from(t.aiCredits))).balance).toBe(0);
  });
});

describe("admin catalog rules", () => {
  const put = async (purpose: t.FilePurpose, name: string, body: string) => { const id = crypto.randomUUID(); await st.write(`x/${id}`, new TextEncoder().encode(body), ""); await db.insert(t.files).values({ id, purpose, path: `x/${id}`, name, mime: "", sizeBytes: body.length, status: "ready", widthPx: 1000, heightPx: 1000 }); return id; };
  const SVG = '<svg viewBox="0 0 100 200"><rect id="cut-driver" x="5" y="5" width="40" height="190"/></svg>';
  const spec = { cutFileId: null, widthMm: 300, bleedMm: 3, safeMm: 6, notes: "" };

  it("keeps selling the old template until the new version is approved and test-fitted", async () => {
    const p = await pillar(), before = (await resolveTemplate(db, p.id, car, null))!;
    const v = await addTemplateVersion(db, st, before.template.id, { ...spec, fileId: await put("template_svg", "a.svg", SVG) });
    expect(v.version).toBe(before.version.version + 1);
    const mine = () => db.select().from(t.fitments).where(eq(t.fitments.templateVersionId, v.id));
    expect((await mine()).length).toBeGreaterThan(1);
    expect((await mine()).every((f) => f.status === "pending")).toBe(true);
    await approveVersion(db, v.id, "me");
    expect((await resolveTemplate(db, p.id, car, null))!.version.id).toBe(before.version.id);
    const f = (await mine()).find((x) => x.vehicleId === car)!;
    await setFitment(db, f.id, "verified", "", "me");
    expect((await resolveTemplate(db, p.id, car, null))!.version.id).toBe(v.id);
    // The old confirmation steps back, for this year only
    const old = await db.select().from(t.fitments).where(eq(t.fitments.templateVersionId, before.version.id));
    expect(old.find((x) => x.vehicleId === car)!.status).toBe("pending");
    expect(old.filter((x) => x.vehicleId !== car).every((x) => x.status === "verified")).toBe(true);
    await expect(approveVersion(db, v.id, "me")).rejects.toThrow(/draft/);
  });
  it("explains unusable template files", async () => {
    const tpl = await one(db.select().from(t.templates));
    await expect(addTemplateVersion(db, st, tpl.id, { ...spec, fileId: await put("template_svg", "b.svg", "<svg viewBox='0 0 1 1'/>") })).rejects.toThrow(/cut-/);
    await expect(addTemplateVersion(db, st, tpl.id, { ...spec, fileId: await put("photo", "b.svg", SVG) })).rejects.toThrow(/Upload/);
  });
  it("won't publish a product without a confirmed fit, or a design without rights", async () => {
    const m = await one(db.select().from(t.models)), l = await one(db.select().from(t.locations));
    const [p] = await db.insert(t.products).values({ slug: "new", name: "New", modelId: m.id, locationId: l.id, basePriceCents: 0 }).returning();
    expect((await publishProblems(db, p.id)).length).toBe(3);
    expect(await publishProblems(db, (await frunk()).id)).toEqual([]);
    const art = await put("design_art", "neon_grid.png", "x");
    await expect(bulkDesigns(db, [art], { collectionId: null, rights: "", publish: true })).rejects.toThrow(/license/);
    await bulkDesigns(db, [art], { collectionId: null, rights: "Ours", publish: true });
    await bulkDesigns(db, [art], { collectionId: null, rights: "Ours", publish: false });
    const ds = (await db.select().from(t.designs)).filter((d) => d.name === "Neon grid");
    expect(ds.map((d) => d.slug).sort()).toEqual(["neon-grid", "neon-grid-2"]);
    expect(await designProblems(db, ds[0].id)).toEqual([]);
  });
  it("lets admins manage staff but not lock themselves out", async () => {
    await expect(setRole(db, admin, admin.email, "customer")).rejects.toThrow(/your own/);
    await setRole(db, admin, "new@shop.test", "production");
    expect((await one(db.select().from(t.customers).where(eq(t.customers.email, "new@shop.test")))).role).toBe("production");
  });
});
