/** Uploads: size and type rules, content checks, web previews, and who may open what. */
import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import sharp from "sharp";
import type { Actor } from "./auth/actor";
import { isStaff } from "./auth/actor";
import { files, orderItems, orders, proofs, type FilePurpose, type FileRow } from "./db/schema";
import type { Db } from "./db/types";
import { UserError } from "./errors";
import type { Storage } from "./storage";

const MB = 1024 * 1024;
const PHOTO = ["png", "jpg", "jpeg", "webp"], ART = [...PHOTO, "tif", "tiff", "svg"];
export const RULES: Record<FilePurpose, { ext: string[]; max: number; staff: boolean; isPublic: boolean }> = {
  customer_art: { ext: PHOTO, max: 40 * MB, staff: false, isPublic: false },
  reference: { ext: [...PHOTO, "svg", "pdf", "ai", "eps", "psd"], max: 40 * MB, staff: false, isPublic: false },
  design_art: { ext: ART, max: 200 * MB, staff: true, isPublic: true },
  photo: { ext: PHOTO, max: 25 * MB, staff: true, isPublic: true },
  template_svg: { ext: ["svg"], max: 5 * MB, staff: true, isPublic: false },
  cut_file: { ext: ["svg", "pdf", "ai", "eps", "dxf", "plt"], max: 100 * MB, staff: true, isPublic: false },
  proof: { ext: [...PHOTO, "pdf"], max: 40 * MB, staff: true, isPublic: false },
};
const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", tif: "image/tiff", tiff: "image/tiff", svg: "image/svg+xml", pdf: "application/pdf" };

const ext = (name: string) => /\.([a-z0-9]{2,5})$/i.exec(name)?.[1].toLowerCase() ?? "";
/** Do the first bytes match the file's extension? */
export function looksLike(e: string, b: Uint8Array): boolean {
  const s = Buffer.from(b.subarray(0, 1024)).toString("latin1");
  switch (e) {
    case "png": return s.startsWith("\x89PNG\r\n\x1a\n");
    case "jpg": case "jpeg": return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case "webp": return s.startsWith("RIFF") && s.slice(8, 12) === "WEBP";
    case "tif": case "tiff": return s.startsWith("II*\0") || s.startsWith("MM\0*");
    case "svg": return /<svg[\s>]/i.test(s) || /^\s*(\xef\xbb\xbf)?<(\?xml|!--|!doctype)/i.test(s);
    case "pdf": return s.includes("%PDF-");
    case "ai": return s.includes("%PDF-") || s.startsWith("%!PS");
    case "eps": return s.startsWith("%!PS") || (b[0] === 0xc5 && b[1] === 0xd0);
    case "psd": return s.startsWith("8BPS");
    case "dxf": case "plt": return b.length > 0;
  }
  return false;
}

export async function startUpload(db: Db, st: Storage, a: Actor, input: { purpose?: unknown; name?: unknown; size?: unknown }) {
  const rule = Object.hasOwn(RULES, String(input.purpose)) ? RULES[input.purpose as FilePurpose] : null;
  if (!rule || (rule.staff && !isStaff(a.customer))) throw new UserError("You can't upload that here.");
   
  const name = String(input.name ?? "").replace(/[\u0000-\u001f\\/:*?"<>|]/g, "_").slice(-120), e = ext(name), size = Number(input.size);
  if (!rule.ext.includes(e)) throw new UserError(`That file type isn't supported. Use ${rule.ext.filter((x) => x !== "jpeg" && x !== "tiff").join(", ").toUpperCase()}.`);
  if (!(size > 0)) throw new UserError("That file is empty.");
  if (size > rule.max) throw new UserError(`That file is too big. The limit is ${rule.max / MB} MB.`);
  const id = randomUUID();
  const [f] = await db.insert(files).values({ id, purpose: input.purpose as FilePurpose, isPublic: rule.isPublic, path: `${input.purpose}/${id}.${e}`, name, mime: MIME[e] ?? "application/octet-stream", sizeBytes: size, customerId: a.customer?.id ?? null, guestHash: a.customer ? null : a.guestHash }).returning();
  return { id: f.id, url: await st.uploadUrl(f.path, f.id) };
}
export const owns = (f: Pick<FileRow, "customerId" | "guestHash">, a: Actor) => (!!a.customer && f.customerId === a.customer.id) || (!!a.guestHash && f.guestHash === a.guestHash);

/** Runs after the bytes arrive: check what they really are, measure images and make a web-sized preview. */
export async function finishUpload(db: Db, st: Storage, a: Actor, id: string) {
  const [f] = await db.select().from(files).where(eq(files.id, id));
  if (!f || !owns(f, a)) throw new UserError("Upload not found.");
  if (f.status !== "pending") return f;
  const reject = async (msg: string): Promise<never> => { await db.update(files).set({ status: "rejected" }).where(eq(files.id, id)); throw new UserError(msg); };
  const bytes = await st.read(f.path);
  if (!bytes?.length) return reject("The upload didn't finish. Please try again.");
  if (bytes.length > RULES[f.purpose].max) return reject("That file is too big.");
  const e = ext(f.path);
  if (!looksLike(e, bytes)) return reject(`That file isn't really ${/^[aeiou]/.test(e) ? "an" : "a"} ${e.toUpperCase()} file. Export it again and retry.`);
  const patch: Partial<FileRow> = { status: "ready", sizeBytes: bytes.length };
  // SVG is only rasterised for staff uploads; customers' SVG references are download-only
  if (PHOTO.includes(e) || (ART.includes(e) && RULES[f.purpose].staff && f.purpose !== "template_svg" && f.purpose !== "cut_file")) {
    try {
      const img = sharp(bytes, { limitInputPixels: 500_000_000, density: e === "svg" ? 144 : undefined });
      const m = await img.metadata();
      const flip = (m.orientation ?? 1) >= 5;
      const svgBig = e === "svg" ? 40 : 1; // vector art has no real pixel limit
      patch.widthPx = (flip ? m.height! : m.width!) * svgBig; patch.heightPx = (flip ? m.width! : m.height!) * svgBig;
      const preview = await img.rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: e !== "svg" }).webp({ quality: 82 }).toBuffer();
      patch.previewPath = `preview/${id}.webp`;
      await st.write(patch.previewPath, new Uint8Array(preview), "image/webp");
    } catch { return reject("We couldn't open that image. It may be damaged."); }
  }
  return (await db.update(files).set(patch).where(eq(files.id, id)).returning())[0];
}

/** Public files expose only the preview. Originals need the owner or staff. */
export async function canOpen(db: Db, f: FileRow, a: Actor, original: boolean) {
  if (f.status !== "ready") return false;
  if (f.isPublic && !original) return true;
  if (isStaff(a.customer) || owns(f, a)) return true;
  if (f.purpose !== "proof" || !a.customer) return false;
  return (await db.select({ id: proofs.id }).from(proofs).innerJoin(orderItems, eq(orderItems.id, proofs.orderItemId)).innerJoin(orders, eq(orders.id, orderItems.orderId)).where(and(eq(proofs.fileId, f.id), eq(orders.customerId, a.customer.id))).limit(1)).length > 0;
}

/** Only this person's own finished uploads; throws if any id isn't theirs. */
export async function ownFiles(db: Db, a: Actor, ids: string[], purposes: FilePurpose[]) {
  if (!ids.length) return [];
  const rows = await db.select().from(files).where(inArray(files.id, ids));
  if (rows.length !== new Set(ids).size || rows.some((f) => f.status !== "ready" || !purposes.includes(f.purpose) || !(owns(f, a) || isStaff(a.customer)))) throw new UserError("One of the uploaded files is missing. Please upload it again.");
  return rows;
}
