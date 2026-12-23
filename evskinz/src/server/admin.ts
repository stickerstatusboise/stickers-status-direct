/** Catalog rules behind the admin screens: templates and fitment, publishing, bulk uploads. */
import { and, desc, eq, inArray, isNull, ne } from "drizzle-orm";
import { isHex, isPattern } from "@/lib/art/patterns";
import { buildGeometry, type TemplateGeometry } from "@/lib/art/geometry";
import { parseTemplateSvg, TemplateError } from "@/lib/art/template-svg";
import { slugify } from "@/lib/format";
import * as t from "./db/schema";
import type { Db } from "./db/types";
import { UserError } from "./errors";
import type { Storage } from "./storage";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Turns database refusals into something a person can act on */
export function dbMessage(e: unknown): unknown {
  const code = (e as { code?: string })?.code ?? (e as { cause?: { code?: string } })?.cause?.code;
  if (code === "23505") return new UserError("Something with that name, code or year already exists.");
  if (code === "23503") return new UserError("This is used elsewhere (an order, a template or a product), so it can't be deleted. Switch it off instead.");
  return e;
}

/* ---------- templates ---------- */

const readyFile = async (db: Db, id: string, purpose: t.FilePurpose) => {
  const [f] = await db.select().from(t.files).where(and(eq(t.files.id, id), eq(t.files.purpose, purpose), eq(t.files.status, "ready")));
  if (!f) throw new UserError("Upload the file first.");
  return f;
};

export async function addTemplateVersion(db: Db, st: Storage, templateId: string, i: { fileId: string; cutFileId: string | null; widthMm: number; bleedMm: number; safeMm: number; notes: string }) {
  if (!(i.bleedMm >= 0 && i.bleedMm <= 25)) throw new UserError("Bleed has to be between 0 and 25 mm.");
  if (!(i.safeMm >= 0 && i.safeMm <= 50)) throw new UserError("Safe zone has to be between 0 and 50 mm.");
  const f = await readyFile(db, i.fileId, "template_svg");
  if (i.cutFileId) await readyFile(db, i.cutFileId, "cut_file");
  const bytes = await st.read(f.path);
  if (!bytes?.length) throw new UserError("That upload is missing. Please upload it again.");
  let geometry: TemplateGeometry;
  try { geometry = buildGeometry({ ...parseTemplateSvg(new TextDecoder().decode(bytes), i.widthMm), bleedMm: i.bleedMm, safeMm: i.safeMm }); }
  catch (e) {
    if (e instanceof TemplateError) throw new UserError(e.message);
    console.error("[template]", e);
    throw new UserError("We couldn't read those cut lines. Check that every cut line is a closed shape, then export again.");
  }
  return db.transaction(async (tx) => {
    const [last] = await tx.select().from(t.templateVersions).where(eq(t.templateVersions.templateId, templateId)).orderBy(desc(t.templateVersions.version)).limit(1);
    const [v] = await tx.insert(t.templateVersions).values({ templateId, version: (last?.version ?? 0) + 1, geometry, sourceFileId: f.id, cutFileId: i.cutFileId, notes: i.notes }).returning();
    // A new shape has to be checked on the car again, so vehicles carry over as "to check"
    const old = last ? await tx.select().from(t.fitments).where(and(eq(t.fitments.templateVersionId, last.id), ne(t.fitments.status, "rejected"))) : [];
    if (old.length) await tx.insert(t.fitments).values(old.map((o) => ({ templateVersionId: v.id, vehicleId: o.vehicleId, trimId: o.trimId })));
    return v;
  });
}

/** One vehicle uses one template per product. When this version covers it, older confirmations step back to "to check". */
async function supersede(tx: Tx, versionId: string, by: string) {
  const [me] = await tx.select({ v: t.templateVersions, tp: t.templates }).from(t.templateVersions).innerJoin(t.templates, eq(t.templates.id, t.templateVersions.templateId)).where(eq(t.templateVersions.id, versionId));
  if (me?.v.status !== "approved") return;
  const mine = await tx.select().from(t.fitments).where(and(eq(t.fitments.templateVersionId, versionId), eq(t.fitments.status, "verified")));
  for (const f of mine) {
    const others = await tx.select({ id: t.fitments.id }).from(t.fitments).innerJoin(t.templateVersions, eq(t.templateVersions.id, t.fitments.templateVersionId)).innerJoin(t.templates, eq(t.templates.id, t.templateVersions.templateId))
      .where(and(eq(t.templates.productId, me.tp.productId), ne(t.fitments.templateVersionId, versionId), eq(t.templateVersions.status, "approved"), eq(t.fitments.vehicleId, f.vehicleId), eq(t.fitments.status, "verified"), f.trimId ? eq(t.fitments.trimId, f.trimId) : isNull(t.fitments.trimId)));
    if (others.length) await tx.update(t.fitments).set({ status: "pending", note: `Replaced by ${me.tp.code} v${me.v.version} (${by})` }).where(inArray(t.fitments.id, others.map((o) => o.id)));
  }
}

export async function approveVersion(db: Db, versionId: string, by: string) {
  await db.transaction(async (tx) => {
    const [v] = await tx.update(t.templateVersions).set({ status: "approved", approvedAt: new Date(), approvedBy: by }).where(and(eq(t.templateVersions.id, versionId), eq(t.templateVersions.status, "draft"))).returning();
    if (!v) throw new UserError("Only a draft can be approved.");
    if (!v.geometry) throw new UserError("Upload the cut lines first.");
    await supersede(tx, versionId, by);
  });
}
export async function setFitment(db: Db, fitmentId: string, status: "pending" | "verified" | "rejected", note: string, by: string) {
  await db.transaction(async (tx) => {
    const done = status === "verified";
    const [f] = await tx.update(t.fitments).set({ status, note, verifiedAt: done ? new Date() : null, verifiedBy: done ? by : null }).where(eq(t.fitments.id, fitmentId)).returning();
    if (f && done) await supersede(tx, f.templateVersionId, by);
  });
}

/* ---------- publishing ---------- */

export async function publishProblems(db: Db, productId: string): Promise<string[]> {
  const [p] = await db.select().from(t.products).where(eq(t.products.id, productId));
  if (!p) return ["Product not found."];
  const out: string[] = [];
  if (p.basePriceCents <= 0) out.push("Set a price.");
  if (!(await db.select().from(t.productKits).where(and(eq(t.productKits.productId, productId), eq(t.productKits.active, true)))).length) out.push("Add at least one option customers can pick, such as “Complete kit”.");
  const fit = await db.select({ id: t.fitments.id }).from(t.fitments).innerJoin(t.templateVersions, eq(t.templateVersions.id, t.fitments.templateVersionId)).innerJoin(t.templates, eq(t.templates.id, t.templateVersions.templateId)).where(and(eq(t.templates.productId, productId), eq(t.templateVersions.status, "approved"), eq(t.fitments.status, "verified"))).limit(1);
  if (!fit.length) out.push("Approve a template and confirm its fit on at least one vehicle.");
  return out;
}

export async function designProblems(db: Db, designId: string): Promise<string[]> {
  const [d] = await db.select().from(t.designs).where(eq(t.designs.id, designId));
  if (!d) return ["Design not found."];
  const out: string[] = [];
  if (d.rights.trim().length < 3) out.push("Say who made the artwork or which license covers it.");
  const vs = (await db.select().from(t.designVariants).where(and(eq(t.designVariants.designId, designId), eq(t.designVariants.active, true)))).filter((v) => d.patternKey || v.artFileId);
  if (!vs.length) out.push(d.patternKey ? "Add at least one color version." : "Add at least one color version with artwork.");
  return out;
}

export function parseColors(text: string): string[] {
  const c = text.split(/[\s,]+/).filter(Boolean).map((x) => (x.startsWith("#") ? x : `#${x}`).toUpperCase());
  const bad = c.find((x) => !isHex(x));
  if (bad) throw new UserError(`“${bad}” isn't a color code. Use codes like #FFE500.`);
  return c.slice(0, 8);
}
export const checkPattern = (k: string) => { if (k && !isPattern(k)) throw new UserError("Pick a pattern from the list."); return k || null; };

/** A free web address based on `name`: neon-grid, neon-grid-2, ... */
export async function freeSlug(db: Pick<Db, "select">, table: typeof t.designs | typeof t.products, name: string) {
  const base = slugify(name) || "item", taken = new Set((await db.select({ slug: table.slug }).from(table)).map((r) => r.slug));
  let s = base;
  for (let n = 2; taken.has(s); n++) s = `${base}-${n}`;
  return s;
}

/** One draft design per uploaded file, named after the file */
export async function bulkDesigns(db: Db, fileIds: string[], o: { collectionId: string | null; rights: string; publish: boolean }) {
  if (!fileIds.length) throw new UserError("Upload at least one file.");
  if (o.rights.trim().length < 3) throw new UserError("Say who made the artwork or which license covers it.");
  const rows = await db.select().from(t.files).where(and(inArray(t.files.id, fileIds), eq(t.files.purpose, "design_art"), eq(t.files.status, "ready")));
  if (rows.length !== new Set(fileIds).size) throw new UserError("One of the files didn't finish uploading. Remove it and try again.");
  await db.transaction(async (tx) => {
    for (const f of rows) {
      const raw = f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || "Untitled", name = raw[0].toUpperCase() + raw.slice(1);
      const [d] = await tx.insert(t.designs).values({ slug: await freeSlug(tx, t.designs, name), name: name.slice(0, 80), rights: o.rights.trim(), published: o.publish }).returning();
      await tx.insert(t.designVariants).values({ designId: d.id, name: "Original", artFileId: f.id });
      if (o.collectionId) await tx.insert(t.designCollections).values({ designId: d.id, collectionId: o.collectionId });
    }
  });
  return rows.length;
}

/** Give someone staff access, or take it away. They sign in with this email. */
export async function setRole(db: Db, me: t.Customer, email: string, role: t.Customer["role"]) {
  if (email === me.email) throw new UserError("You can't change your own access. Ask another admin.");
  await db.insert(t.customers).values({ email, role }).onConflictDoUpdate({ target: t.customers.email, set: { role } });
}
