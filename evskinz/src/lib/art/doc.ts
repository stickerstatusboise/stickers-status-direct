/**
 * The artwork document. Premade designs, studio designs and staff-made files all end up as one of these,
 * and `renderDoc` turns it into the same SVG in the editor, in previews and in the print file.
 * So what the customer sees is what gets printed. All positions are millimetres on the template.
 */
import type { Font } from "opentype.js";
import { isHex, isPattern, renderPattern } from "./patterns";
import { flatten, inside, type TemplateGeometry } from "./geometry";

interface Base { id: string; x: number; y: number; rotation: number; opacity: number }
/** x,y is always the centre of the layer */
export interface PatternLayer extends Base { type: "pattern"; w: number; h: number; scale: number; pattern: string; colors: string[]; variantId: string | null; name: string }
export interface ImageLayer extends Base { type: "image"; w: number; h: number; fileId: string; pxW: number; pxH: number; name: string; variantId?: string | null }
export interface TextLayer extends Base { type: "text"; text: string; font: FontId; size: number; color: string }
export type Layer = PatternLayer | ImageLayer | TextLayer;
export interface ArtDoc { v: 1; background: string; layers: Layer[] }

export const FONTS = {
  saira: "Saira", barlow: "Barlow", chakra: "Chakra", bebas: "Bebas", orbitron: "Orbitron", racing: "Racing", blackops: "Black Ops", marker: "Marker", pacifico: "Pacifico",
} as const;
export type FontId = keyof typeof FONTS;
export type FontMap = Partial<Record<FontId, Font>>;
export const MAX_LAYERS = 40;

const num = (v: unknown, lo: number, hi: number, d: number) => { const x = Number(v); return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d; };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/** Rebuild an untrusted document from only the fields we know. Nothing else survives, so it's safe to render. */
export function parseDoc(input: unknown): ArtDoc {
  const i = (input ?? {}) as { background?: unknown; layers?: unknown };
  const layers: Layer[] = [];
  for (const [k, raw] of (Array.isArray(i.layers) ? i.layers.slice(0, MAX_LAYERS) : []).entries()) {
    const l = (raw ?? {}) as Record<string, unknown>;
    const base = { id: `l${k}`, x: num(l.x, -5000, 10000, 0), y: num(l.y, -5000, 10000, 0), rotation: num(l.rotation, -360, 360, 0), opacity: num(l.opacity, 0, 1, 1) };
    const name = String(l.name ?? "").slice(0, 120);
    const box = { w: num(l.w, 1, 10000, 100), h: num(l.h, 1, 10000, 100) };
    if (l.type === "pattern" && isPattern(l.pattern))
      layers.push({ ...base, ...box, type: "pattern", scale: num(l.scale, 0.1, 10, 1), pattern: l.pattern, colors: (Array.isArray(l.colors) ? l.colors : []).filter(isHex).slice(0, 8), variantId: isUuid(l.variantId) ? l.variantId : null, name });
    else if (l.type === "image" && isUuid(l.fileId))
      layers.push({ ...base, ...box, type: "image", fileId: l.fileId, pxW: num(l.pxW, 1, 100000, 1), pxH: num(l.pxH, 1, 100000, 1), name, variantId: isUuid(l.variantId) ? l.variantId : null });
    else if (l.type === "text" && typeof l.text === "string")
       
      layers.push({ ...base, type: "text", text: l.text.replace(/[\u0000-\u0009\u000b-\u001f]/g, "").slice(0, 200), font: Object.hasOwn(FONTS, String(l.font)) ? (l.font as FontId) : "saira", size: num(l.size, 3, 2000, 60), color: isHex(l.color) ? l.color : "#FFFFFF" });
  }
  return { v: 1, background: isHex(i.background) ? i.background : "#181818", layers };
}

const f = (v: number) => (Math.round(v * 100) / 100).toString();

export function textBox(l: TextLayer, fonts: FontMap) {
  const font = fonts[l.font], lines = l.text.split("\n");
  const w = font ? Math.max(1, ...lines.map((t) => font.getAdvanceWidth(t, l.size))) : Math.max(1, ...lines.map((t) => t.length)) * l.size * 0.5;
  return { w, h: lines.length * l.size * 1.05 };
}
export const layerBox = (l: Layer, fonts: FontMap) => (l.type === "text" ? textBox(l, fonts) : { w: l.w, h: l.h });

export interface RenderOptions { fonts: FontMap; imageHref: (l: ImageLayer) => string; uid?: string }

/** One layer, drawn around its own centre (the caller applies position and rotation) */
export function renderLayerInner(l: Layer, o: RenderOptions): string {
  const uid = `${o.uid ?? "a"}${l.id}`;
  if (l.type === "pattern") {
    const w = l.w / l.scale, h = l.h / l.scale;
    return `<g transform="translate(${f(-l.w / 2)} ${f(-l.h / 2)}) scale(${l.scale})"><clipPath id="${uid}"><rect width="${f(w)}" height="${f(h)}"/></clipPath><g clip-path="url(#${uid})">${renderPattern(l.pattern, l.colors, w, h, uid)}</g></g>`;
  }
  if (l.type === "image") return `<image x="${f(-l.w / 2)}" y="${f(-l.h / 2)}" width="${f(l.w)}" height="${f(l.h)}" preserveAspectRatio="xMidYMid slice" href="${o.imageHref(l).replace(/[&"<>]/g, (c) => `&#${c.charCodeAt(0)};`)}"/>`;
  const font = o.fonts[l.font];
  if (!font) return "";
  const { h } = textBox(l, o.fonts);
  // Text becomes outlines, so the print shop never needs the font
  const d = l.text.split("\n").map((t, i) => font.getPath(t, -font.getAdvanceWidth(t, l.size) / 2, -h / 2 + l.size * (0.82 + i * 1.05), l.size).toPathData(2)).join("");
  return `<path d="${d}" fill="${l.color}"/>`;
}

export const renderLayer = (l: Layer, o: RenderOptions) =>
  `<g transform="translate(${f(l.x)} ${f(l.y)}) rotate(${f(l.rotation)})"${l.opacity < 1 ? ` opacity="${f(l.opacity)}"` : ""}>${renderLayerInner(l, o)}</g>`;

/** Everything, unclipped. Background covers the template plus a wide margin. */
export const renderDoc = (doc: ArtDoc, g: Pick<TemplateGeometry, "widthMm" | "heightMm">, o: RenderOptions) =>
  `<rect x="-60" y="-60" width="${f(g.widthMm + 120)}" height="${f(g.heightMm + 120)}" fill="${doc.background}"/>` + doc.layers.map((l) => renderLayer(l, o)).join("");

/* ---------- premade design → document ---------- */

export interface Placement { scale: number; offsetX: number; offsetY: number; rotation: number }
export const DEFAULT_PLACEMENT: Placement = { scale: 1, offsetX: 0, offsetY: 0, rotation: 0 };
export interface VariantArt { variantId: string; name: string; pattern: string | null; colors: string[]; file: { id: string; w: number; h: number } | null }

/** A full-coverage layer for a library design on this template */
export function designLayer(v: VariantArt, g: Pick<TemplateGeometry, "widthMm" | "heightMm" | "bleedMm">, p: Placement = DEFAULT_PLACEMENT): PatternLayer | ImageLayer {
  const W = g.widthMm + g.bleedMm * 2 + 4, H = g.heightMm + g.bleedMm * 2 + 4;
  const a = (Math.abs(p.rotation) * Math.PI) / 180, C = Math.abs(Math.cos(a)), S = Math.abs(Math.sin(a));
  // Grow the layer so it still covers every corner when rotated or shifted
  const ox = Math.abs(p.offsetX), oy = Math.abs(p.offsetY);
  const w = W * C + H * S + 2 * (ox * C + oy * S), h = W * S + H * C + 2 * (ox * S + oy * C);
  const base = { id: "design", x: g.widthMm / 2 + p.offsetX, y: g.heightMm / 2 + p.offsetY, rotation: p.rotation, opacity: 1, name: v.name, variantId: v.variantId };
  if (v.pattern) return { ...base, type: "pattern", w, h, scale: p.scale, pattern: v.pattern, colors: v.colors };
  if (!v.file) throw new Error("Design has no artwork");
  // Keep the picture's own proportions; never smaller than full coverage
  const k = Math.max(w / v.file.w, h / v.file.h) * Math.max(1, p.scale);
  return { ...base, type: "image", w: v.file.w * k, h: v.file.h * k, fileId: v.file.id, pxW: v.file.w, pxH: v.file.h };
}
export const designDoc = (v: VariantArt, g: TemplateGeometry, p?: Placement): ArtDoc => ({ v: 1, background: v.colors[0] ?? "#181818", layers: [designLayer(v, g, p)] });

/* ---------- checks ---------- */

export const PPI = { poor: 75, fair: 120 };
export const imagePpi = (l: ImageLayer) => Math.min(l.pxW / (l.w / 25.4), l.pxH / (l.h / 25.4));
export interface Warning { layerId: string; level: "error" | "warn"; message: string }

/** Artwork problems worth telling the customer about */
export function checkDoc(doc: ArtDoc, g: TemplateGeometry, fonts: FontMap): Warning[] {
  const out: Warning[] = [];
  const safe = g.pieces.map((p) => flatten(p.safe));
  const cut = g.pieces.map((p) => flatten(p.cut));
  for (const l of doc.layers) {
    if (l.type === "image") {
      const ppi = imagePpi(l);
      if (ppi < PPI.poor) out.push({ layerId: l.id, level: "error", message: `“${l.name || "Image"}” is too low resolution at this size (${Math.round(ppi)} PPI) and will print blurry. Make it smaller or upload a larger file.` });
      else if (ppi < PPI.fair) out.push({ layerId: l.id, level: "warn", message: `“${l.name || "Image"}” may look a little soft at this size (${Math.round(ppi)} PPI).` });
    }
    if (l.type === "pattern") continue;
    const { w, h } = layerBox(l, fonts), a = (l.rotation * Math.PI) / 180;
    // Images that cover most of the template are backgrounds: being trimmed is the point
    if (l.type === "image" && w * h > g.widthMm * g.heightMm * 0.6) continue;
    const label = l.type === "text" ? `Text “${l.text.split("\n")[0].slice(0, 24)}”` : `“${l.name || "Image"}”`;
    let ok = 0, seen = 0, total = 0;
    for (let i = 0; i <= 12; i++) for (let j = 0; j <= 4; j++) {
      const dx = (i / 12 - 0.5) * w * 0.98, dy = (j / 4 - 0.5) * h * (l.type === "text" ? 0.7 : 0.98);
      const x = l.x + dx * Math.cos(a) - dy * Math.sin(a), y = l.y + dx * Math.sin(a) + dy * Math.cos(a);
      total++;
      if (safe.some((q) => inside(q, x, y))) ok++;
      if (cut.some((q) => inside(q, x, y))) seen++;
    }
    if (!seen) out.push({ layerId: l.id, level: "error", message: `${label} is completely outside the skin and won't be printed.` });
    else if (ok < total) out.push({ layerId: l.id, level: "warn", message: `${label} crosses a cut line, opening or the safe zone, so part of it may be trimmed.` });
  }
  return out;
}
