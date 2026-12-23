/** Server-side drawing: previews for screens and print-ready files for production, from the same artwork document. */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { inArray } from "drizzle-orm";
import { parse, type Font } from "opentype.js";
import sharp from "sharp";
import { FONTS, renderDoc, type ArtDoc, type FontId, type FontMap } from "@/lib/art/doc";
import { cutArea, pickPieces, type TemplateGeometry } from "@/lib/art/geometry";
import { files } from "./db/schema";
import type { Db } from "./db/types";
import type { Storage } from "./storage";

const cache = new Map<FontId, Promise<Font>>();
const loadFont = (id: FontId) => { let f = cache.get(id); if (!f) { f = readFile(path.join(process.cwd(), "public", "fonts", `${id}.woff`)).then((b) => parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)); cache.set(id, f); } return f; };
export async function fontsFor(doc: ArtDoc | null): Promise<FontMap> {
  const ids = [...new Set((doc?.layers ?? []).flatMap((l) => (l.type === "text" && l.font in FONTS ? [l.font] : [])))];
  return Object.fromEntries(await Promise.all(ids.map(async (id) => [id, await loadFont(id)])));
}

const uri = (mime: string, b: Uint8Array) => `data:${mime};base64,${Buffer.from(b).toString("base64")}`;
/** Pictures used in a document, inlined. Previews use the small web copy, print uses the full-size original. */
export async function imagesFor(db: Db, st: Storage, doc: ArtDoc | null, quality: "preview" | "print") {
  const ids = [...new Set((doc?.layers ?? []).flatMap((l) => (l.type === "image" ? [l.fileId] : [])))];
  const out = new Map<string, string>();
  if (!ids.length) return out;
  for (const f of await db.select().from(files).where(inArray(files.id, ids))) {
    const b = await st.read(quality === "preview" ? (f.previewPath ?? f.path) : f.path);
    if (!b?.length) { if (quality === "print") throw new Error(`Missing original file ${f.name}`); continue; }
    if (quality === "preview") out.set(f.id, uri("image/webp", new Uint8Array(await sharp(b).resize(900, 900, { fit: "inside", withoutEnlargement: true }).webp({ quality: 75 }).toBuffer())));
    // Upright, and in a format both Illustrator and the PDF writer accept
    else if (f.mime === "image/jpeg") out.set(f.id, uri("image/jpeg", new Uint8Array(await sharp(b, { limitInputPixels: false }).rotate().jpeg({ quality: 97, chromaSubsampling: "4:4:4" }).toBuffer())));
    else out.set(f.id, uri("image/png", new Uint8Array(await sharp(b, { limitInputPixels: false, density: f.mime === "image/svg+xml" ? 600 : undefined }).rotate().png().toBuffer())));
  }
  return out;
}

const BLANK = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

/** The skin on its own, trimmed to the cut line, for thumbnails and order pages */
export async function previewSvg(db: Db, st: Storage, doc: ArtDoc | null, g: TemplateGeometry, pieces: string[] = []) {
  const [fonts, imgs] = await Promise.all([fontsFor(doc), imagesFor(db, st, doc, "preview")]);
  const ps = pickPieces(g, pieces);
  const x = Math.min(...ps.map((p) => p.box.x)) - 14, y = Math.min(...ps.map((p) => p.box.y)) - 14;
  const w = Math.max(...ps.map((p) => p.box.x + p.box.w)) + 14 - x, h = Math.max(...ps.map((p) => p.box.y + p.box.h)) + 14 - y;
  const d = ps.map(cutArea).join("");
  const art = doc ? renderDoc(doc, g, { fonts, imageHref: (l) => imgs.get(l.fileId) ?? BLANK }) : `<rect width="${g.widthMm}" height="${g.heightMm}" fill="#232323"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}"><clipPath id="cut"><path d="${d}" clip-rule="evenodd"/></clipPath><g clip-path="url(#cut)">${art}</g><path d="${d}" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="1.6"/></svg>`;
}
export const svgResponse = (svg: string, cacheControl: string) => new Response(svg, { headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": cacheControl, "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox" } });
