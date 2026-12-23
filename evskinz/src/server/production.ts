/**
 * Production package for one order: a ZIP with, per item, print artwork with bleed, separate cut paths, a layered PDF,
 * the template, original uploads and a job ticket. Everything is at real size (1 SVG unit = 1 mm).
 */
import { inArray } from "drizzle-orm";
import { strToU8, zipSync, type Zippable } from "fflate";
import PDFDocument from "pdfkit";
import SVGtoPDF from "svg-to-pdfkit";
import { renderDoc, type ArtDoc } from "@/lib/art/doc";
import { pickPieces, type TemplateGeometry, type TemplatePiece } from "@/lib/art/geometry";
import { dayTime, slugify } from "@/lib/format";
import { STATUS } from "@/lib/status";
import { files, templateVersions } from "./db/schema";
import type { Db } from "./db/types";
import { UserError } from "./errors";
import type { OrderDetail } from "./orders";
import { fontsFor, imagesFor } from "./render";
import type { Storage } from "./storage";

const MM = 72 / 25.4; // PDF points per millimetre
const MARGIN = 10;
/** Spot color name most cutting workflows look for. Shown as magenta on screen. */
export const CUT_COLOR = "CutContour";

const x = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const open = (g: TemplateGeometry) => `<svg xmlns="http://www.w3.org/2000/svg" width="${g.widthMm + MARGIN * 2}mm" height="${g.heightMm + MARGIN * 2}mm" viewBox="${-MARGIN} ${-MARGIN} ${g.widthMm + MARGIN * 2} ${g.heightMm + MARGIN * 2}">`;
const cutLayer = (ps: TemplatePiece[]) => `<g id="CUT" fill="none" stroke="#FF00FF" stroke-width="0.25">${ps.map((p) => `<path id="cut-${x(p.key)}" d="${p.cut}"/>${p.openings.map((o, i) => `<path id="opening-${x(p.key)}-${x(slugify(o.label))}-${i + 1}" d="${o.d}"/>`).join("")}`).join("")}</g>`;
/** Registration dots in the corners so print and cut can be lined up */
const marks = (g: TemplateGeometry) => [[-6, -6], [g.widthMm + 6, -6], [-6, g.heightMm + 6], [g.widthMm + 6, g.heightMm + 6]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="2.5" fill="#000000"/>`).join("");

export interface ItemFiles { print: string; cut: string; template: string; layered: string }
export function itemSvgs(g: TemplateGeometry, pieces: string[], art: string | null): ItemFiles {
  const ps = pickPieces(g, pieces);
  const clip = `<clipPath id="bleed"><path d="${ps.map((p) => p.bleed).join("")}" clip-rule="evenodd"/></clipPath>`;
  const print = art === null ? "" : `<defs>${clip}</defs><g id="PRINT" clip-path="url(#bleed)">${art}</g>`;
  const zones = `<g id="BLEED" fill="none" stroke="#00A0FF" stroke-width="0.25">${ps.map((p) => `<path d="${p.bleed}"/>`).join("")}</g><g id="SAFE" fill="none" stroke="#00B050" stroke-width="0.25" stroke-dasharray="3 2">${ps.map((p) => `<path d="${p.safe}"/>`).join("")}</g>`;
  return {
    print: `${open(g)}${print}<g id="REGISTRATION">${marks(g)}</g></svg>`,
    cut: `${open(g)}${cutLayer(ps)}<g id="REGISTRATION">${marks(g)}</g></svg>`,
    template: `${open(g)}${zones}${cutLayer(ps)}</svg>`,
    layered: `${open(g)}${print}<g id="REGISTRATION">${marks(g)}</g>${cutLayer(ps)}</svg>`,
  };
}

/** Page 1: artwork with the cut lines on top as a spot color. Page 2: cut lines only. */
export function itemPdf(g: TemplateGeometry, pieces: string[], art: string | null, title: string): Promise<Uint8Array> {
  const W = g.widthMm + MARGIN * 2, H = g.heightMm + MARGIN * 2, ps = pickPieces(g, pieces), s = itemSvgs(g, pieces, art);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const doc: any = new PDFDocument({ size: [W * MM, H * MM], margin: 0, autoFirstPage: false, info: { Title: title, Creator: "EVSkinz" } });
  const out: Buffer[] = [];
  doc.on("data", (b: Buffer) => out.push(b));
  const done = new Promise<Uint8Array>((res, rej) => { doc.on("end", () => res(new Uint8Array(Buffer.concat(out)))); doc.on("error", rej); });
  doc.addSpotColor(CUT_COLOR, 0, 100, 0, 0);
  for (const withArt of art === null ? [false] : [true, false]) {
    doc.addPage();
    // The svg's mm size is dropped so the viewBox maps exactly onto the page
    if (withArt) SVGtoPDF(doc, s.print.replace(/ width="[^"]+mm" height="[^"]+mm"/, ""), 0, 0, { width: W * MM, height: H * MM, assumePt: true });
    doc.save().scale(MM).translate(MARGIN, MARGIN).lineWidth(0.25);
    for (const p of ps) for (const d of [p.cut, ...p.openings.map((o) => o.d)]) doc.path(d).stroke(CUT_COLOR);
    if (!withArt) for (const [a, b] of [[-6, -6], [g.widthMm + 6, -6], [-6, g.heightMm + 6], [g.widthMm + 6, g.heightMm + 6]]) doc.circle(a, b, 2.5).fill("#000000");
    doc.restore();
  }
  doc.end();
  return done;
}

export async function drawArt(db: Db, st: Storage, doc: ArtDoc | null, g: TemplateGeometry) {
  if (!doc) return null;
  const [fonts, imgs] = await Promise.all([fontsFor(doc), imagesFor(db, st, doc, "print")]);
  return renderDoc(doc, g, { fonts, imageHref: (l) => { const h = imgs.get(l.fileId); if (!h) throw new Error("Artwork file missing"); return h; } });
}

export async function productionPackage(db: Db, st: Storage, d: OrderDetail): Promise<{ name: string; data: Uint8Array }> {
  if (!d.items.length) throw new UserError("This order has no items.");
  const { order: o } = d, zip: Zippable = {}, ticket: string[] = [];
  const versions = await db.select().from(templateVersions).where(inArray(templateVersions.id, d.items.map((i) => i.templateVersionId)));
  const a = o.shipTo;
  ticket.push(`EVSKINZ JOB TICKET`, ``, `Order:     ${o.number}${o.mode === "live" ? "" : `   *** ${o.mode.toUpperCase()} ORDER, DO NOT PRODUCE ***`}`, `Placed:    ${dayTime(o.createdAt)}`, `Status:    ${STATUS[o.status].label}`, `Customer:  ${o.name} <${o.email}>${o.phone ? ` ${o.phone}` : ""}`, `Ship to:   ${[a.name, a.line1, a.line2, `${a.city}, ${a.state} ${a.zip}`].filter(Boolean).join(", ")}`, `Shipping:  ${o.shippingName}`, d.block ? `\n!!! HOLD: ${d.block}` : "", "");
  for (const [n, i] of d.items.entries()) {
    const v = versions.find((q) => q.id === i.templateVersionId), g = v?.geometry, s = i.snapshot;
    if (!v || !g) throw new Error(`Template missing for item ${n + 1}`);
    const dir = `${String(n + 1).padStart(2, "0")}-${slugify(s.productName)}/`;
    const base = `${o.number}-${n + 1}`;
    const art = await drawArt(db, st, i.doc, g);
    const svg = itemSvgs(g, s.pieces, art);
    if (art !== null) { zip[`${dir}${base}-PRINT.svg`] = strToU8(svg.print); zip[`${dir}${base}-LAYERED.svg`] = strToU8(svg.layered); }
    zip[`${dir}${base}-CUT.svg`] = strToU8(svg.cut);
    zip[`${dir}${base}-TEMPLATE.svg`] = strToU8(svg.template);
    zip[`${dir}${base}-${art === null ? "CUT" : "PRINT+CUT"}.pdf`] = await itemPdf(g, s.pieces, art, `${base} ${s.productName}`);
    if (i.doc) zip[`${dir}${base}-design.json`] = strToU8(JSON.stringify(i.doc, null, 2));

    // Original uploads, untouched
    const approved = i.proofs.find((p) => p.status === "approved");
    const want = new Map<string, string>();
    for (const l of i.doc?.layers ?? []) if (l.type === "image") want.set(l.fileId, "originals");
    for (const id of i.request?.fileIds ?? []) want.set(id, "references");
    if (approved) want.set(approved.fileId, "approved-proof");
    if (i.finalArtFileId) want.set(i.finalArtFileId, "final-art");
    if (v.cutFileId) want.set(v.cutFileId, "cut-file");
    if (want.size) for (const f of await db.select().from(files).where(inArray(files.id, [...want.keys()]))) {
      const b = await st.read(f.path);
      if (b?.length) zip[`${dir}${want.get(f.id)}/${f.id.slice(0, 8)}-${f.name}`] = [b, { level: 0 }];
      else ticket.push(`!!! Missing file: ${f.name}`);
    }
    ticket.push(`ITEM ${n + 1}: ${s.productName}`, `  Quantity:  ${i.qty}`, `  Vehicle:   ${s.vehicle}${s.trim ? `, ${s.trim}` : ""}`, `  Kit:       ${s.kitName}`, `  Pieces:    ${pickPieces(g, s.pieces).map((p) => p.label).join(", ")}`, `  Template:  ${s.templateCode} v${s.templateVersion} (${g.widthMm} x ${g.heightMm} mm, bleed ${g.bleedMm} mm)${v.isDemo ? "  *** DEMO TEMPLATE, NOT A REAL FIT ***" : ""}`, `  Material:  ${s.materialName}, ${s.materialFinish}`, `  Design:    ${[s.designName, s.variantName].filter(Boolean).join(", ")}`,
      ...(i.kind === "custom" ? [`  Artwork:   ${i.finalArtFileId ? "see final-art folder" : "NOT UPLOADED YET"}`, `  Brief:     ${i.request?.brief.description.replace(/\s+/g, " ") ?? ""}`] : []), "");
  }
  if (d.notes.length) ticket.push("PRODUCTION NOTES", ...d.notes.map((q) => `  ${dayTime(q.createdAt)} ${q.author}: ${q.text}`), "");
  ticket.push("FILES", "  PRINT.svg      artwork with bleed", "  CUT.svg        cut paths only", "  LAYERED.svg    both, on named layers", `  PRINT+CUT.pdf  page 1 art + cut, page 2 cut only; cut lines use spot color "${CUT_COLOR}"`, "", "Open the files in Adobe Illustrator and check size, layers and spot color before sending them to the printer or cutter.", "These exports haven't been tested with every RIP or cutter.");
  zip["JOB-TICKET.txt"] = strToU8(ticket.join("\r\n"));
  return { name: `${o.number}-production.zip`, data: zipSync(zip, { level: 6 }) };
}
