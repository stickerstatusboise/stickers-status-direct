/**
 * Reads a template SVG saved from Illustrator. Naming rule for layers/objects (object name becomes the SVG id):
 *   cut-<piece>                outer cut line, e.g. cut-driver
 *   opening-<piece>-<name>     protected hole, e.g. opening-driver-camera
 * A layer named that way may contain several shapes. Anything else in the file is ignored.
 */
import { DOMParser, type Element as XEl } from "@xmldom/xmldom";
import svgpath from "svgpath";
import type { RawPiece } from "./geometry";

export class TemplateError extends Error {}
const attr = (e: XEl, k: string, d = 0) => { const v = parseFloat(e.getAttribute(k) ?? ""); return Number.isFinite(v) ? v : d; };

function shape(e: XEl): string | null {
  switch (e.localName) {
    case "path": return e.getAttribute("d");
    case "rect": {
      const x = attr(e, "x"), y = attr(e, "y"), w = attr(e, "width"), h = attr(e, "height");
      const rx = Math.min(attr(e, "rx", attr(e, "ry")), w / 2), ry = Math.min(attr(e, "ry", rx), h / 2);
      if (!w || !h) return null;
      return rx ? `M${x + rx} ${y}H${x + w - rx}A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}V${y + h - ry}A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h}H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z` : `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
    }
    case "circle": case "ellipse": {
      const cx = attr(e, "cx"), cy = attr(e, "cy"), rx = attr(e, "rx", attr(e, "r")), ry = attr(e, "ry", attr(e, "r"));
      return rx && ry ? `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z` : null;
    }
    case "polygon": case "polyline": {
      const v = (e.getAttribute("points") ?? "").trim().split(/[\s,]+/).map(Number);
      return v.length >= 6 && v.every(Number.isFinite) ? "M" + v.map((q, i) => (i % 2 ? `${q}` : `${i ? "L" : ""}${q} `)).join("") + "Z" : null;
    }
  }
  return null;
}

/** Illustrator writes spaces as _ or _x20_ and adds _1_ to duplicate names */
const cleanId = (s: string) => s.replace(/_x([0-9a-f]{2})_/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/_\d+_$/, "").trim().toLowerCase().replace(/[\s_]+/g, "-");
const title = (s: string) => s.split("-").filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");

export interface ParsedTemplate { widthMm: number; heightMm: number; pieces: RawPiece[] }

/** `widthMm` is the real, measured width of the whole artboard. Height follows from the file's proportions. */
export function parseTemplateSvg(source: string, widthMm: number): ParsedTemplate {
  if (source.length > 5_000_000) throw new TemplateError("That SVG is over 5 MB. Export only the cut lines.");
  if (/<!ENTITY/i.test(source)) throw new TemplateError("This SVG uses XML entities. In Illustrator, turn off “Preserve Illustrator Editing Capabilities” and export again.");
  if (!(widthMm > 0 && widthMm < 10_000)) throw new TemplateError("Enter the real width of the artboard.");
  let root: XEl | null = null;
  try { root = new DOMParser({ onError: () => {} }).parseFromString(source, "image/svg+xml").documentElement; } catch { /* reported below */ }
  if (!root || root.localName !== "svg") throw new TemplateError("That doesn't look like an SVG file.");
  const vb = (root.getAttribute("viewBox") ?? "").trim().split(/[\s,]+/).map(Number);
  const [vx, vy, vw, vh] = vb.length === 4 && vb.every(Number.isFinite) ? vb : [0, 0, attr(root, "width"), attr(root, "height")];
  if (!vw || !vh) throw new TemplateError("The SVG has no artboard size (viewBox).");
  const k = widthMm / vw;

  const pieces = new Map<string, RawPiece>();
  const holes: { piece: string; name: string; d: string }[] = [];
  const walk = (el: XEl, transforms: string[], tag: string | null) => {
    if (["defs", "clipPath", "mask", "symbol"].includes(el.localName ?? "")) return;
    const id = cleanId(el.getAttribute("data-name") || el.getAttribute("id") || "");
    const mine = /^(cut|opening)-./.test(id) ? id : tag;
    const t = el.getAttribute("transform");
    const ts = t && el !== root ? [...transforms, t] : transforms;
    const d = mine && shape(el);
    if (d) {
      let q = svgpath(d);
      if (q.err) throw new TemplateError(`The shape “${mine}” couldn't be read.`);
      for (const m of [...ts].reverse()) q = q.transform(m);
      const path = q.abs().translate(-vx, -vy).scale(k).round(3).toString();
      if (mine.startsWith("cut-")) {
        const key = mine.slice(4), old = pieces.get(key);
        if (old) old.cut += path;
        else pieces.set(key, { key, label: title(key), side: /driver|left|\blh\b/.test(key) ? "left" : /passenger|right|\brh\b/.test(key) ? "right" : "center", cut: path, openings: [] });
      } else holes.push({ piece: mine.slice(8), name: "", d: path });
    }
    for (let c = el.firstChild; c; c = c.nextSibling) if (c.nodeType === 1) walk(c as unknown as XEl, ts, mine);
  };
  walk(root, [], null);
  if (!pieces.size) throw new TemplateError("No cut lines found. Name each cut line “cut-<piece>”, for example “cut-driver”, then export again.");
  const keys = [...pieces.keys()].sort((a, b) => b.length - a.length);
  for (const h of holes) {
    const key = keys.find((q) => h.piece === q || h.piece.startsWith(`${q}-`));
    if (!key) throw new TemplateError(`Opening “opening-${h.piece}” doesn't match any piece (${keys.join(", ")}).`);
    pieces.get(key)!.openings.push({ label: title(h.piece.slice(key.length + 1)) || "Opening", d: h.d });
  }
  return { widthMm, heightMm: Math.round(vh * k * 100) / 100, pieces: [...pieces.values()] };
}
