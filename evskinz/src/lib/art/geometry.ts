/**
 * Template geometry: cut paths, protected openings, bleed and safe zones, all in real millimetres.
 * Shapes are offset with Clipper, so the bleed edge is a true vector path in the print file.
 */
import ClipperLib from "clipper-lib";
import svgpath from "svgpath";

export interface TemplatePiece {
  key: string;
  label: string;
  side: "left" | "right" | "center";
  /** Outer cut line */
  cut: string;
  /** Holes that must stay clear: cameras, latches, sensors */
  openings: { label: string; d: string }[];
  /** Printed area: cut line pushed outward (and openings pushed inward) by the bleed */
  bleed: string;
  /** Keep text and logos inside this */
  safe: string;
  box: { x: number; y: number; w: number; h: number };
}

export interface TemplateGeometry {
  widthMm: number;
  heightMm: number;
  bleedMm: number;
  safeMm: number;
  pieces: TemplatePiece[];
}

export type RawPiece = Pick<TemplatePiece, "key" | "label" | "side" | "cut" | "openings">;
type Pt = { X: number; Y: number };
const K = 1000; // Clipper works on integers: 1 unit = 1 micron
const r2 = (v: number) => Math.round(v * 100) / 100;

/** Path → polygons, with curves split finely enough that the error is far below cutter tolerance */
export function flatten(d: string): [number, number][][] {
  const out: [number, number][][] = [];
  let cur: [number, number][] = [];
  svgpath(d).abs().unarc().unshort().iterate((s, _i, x, y) => {
    const c = s[0];
    if (c === "M") { if (cur.length > 2) out.push(cur); cur = [[s[1], s[2]]]; }
    else if (c === "L") cur.push([s[1], s[2]]);
    else if (c === "H") cur.push([s[1], y]);
    else if (c === "V") cur.push([x, s[1]]);
    else if (c === "C" || c === "Q") {
      const p = c === "C" ? [x, y, s[1], s[2], s[3], s[4], s[5], s[6]] : [x, y, x + (2 / 3) * (s[1] - x), y + (2 / 3) * (s[2] - y), s[3] + (2 / 3) * (s[1] - s[3]), s[4] + (2 / 3) * (s[2] - s[4]), s[3], s[4]];
      const len = Math.hypot(p[2] - p[0], p[3] - p[1]) + Math.hypot(p[4] - p[2], p[5] - p[3]) + Math.hypot(p[6] - p[4], p[7] - p[5]);
      const steps = Math.min(64, Math.max(6, Math.ceil(len / 4)));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps, u = 1 - t, a = u * u * u, b = 3 * u * u * t, e = 3 * u * t * t, f = t * t * t;
        cur.push([a * p[0] + b * p[2] + e * p[4] + f * p[6], a * p[1] + b * p[3] + e * p[5] + f * p[7]]);
      }
    }
  });
  if (cur.length > 2) out.push(cur);
  return out;
}

const toClip = (d: string): Pt[][] => flatten(d).map((q) => q.map(([x, y]) => ({ X: Math.round(x * K), Y: Math.round(y * K) })));
const toPath = (polys: Pt[][]) => polys.filter((q) => q.length > 2).map((q) => "M" + q.map((p) => `${r2(p.X / K)} ${r2(p.Y / K)}`).join("L") + "Z").join("");

function area(piece: RawPiece): Pt[][] {
  const c = new ClipperLib.Clipper();
  c.AddPaths(toClip(piece.cut), ClipperLib.PolyType.ptSubject, true);
  const holes = piece.openings.flatMap((o) => toClip(o.d));
  if (holes.length) c.AddPaths(holes, ClipperLib.PolyType.ptClip, true);
  const out: Pt[][] = [];
  c.Execute(ClipperLib.ClipType.ctDifference, out, ClipperLib.PolyFillType.pftNonZero, ClipperLib.PolyFillType.pftNonZero);
  return out;
}
function offset(polys: Pt[][], mm: number): Pt[][] {
  if (!mm) return polys;
  const co = new ClipperLib.ClipperOffset(2, 0.05 * K);
  co.AddPaths(polys, ClipperLib.JoinType.jtRound, ClipperLib.EndType.etClosedPolygon);
  const out: Pt[][] = [];
  co.Execute(out, mm * K);
  return out;
}

export function buildGeometry(raw: { widthMm: number; heightMm: number; bleedMm: number; safeMm: number; pieces: RawPiece[] }): TemplateGeometry {
  const pieces = raw.pieces.map((p): TemplatePiece => {
    const a = area(p);
    if (!a.length) throw new Error(`Piece "${p.label}" has no closed cut path`);
    const pts = a.flat();
    const xs = pts.map((q) => q.X / K), ys = pts.map((q) => q.Y / K);
    const x = Math.min(...xs), y = Math.min(...ys);
    return { ...p, bleed: toPath(offset(a, raw.bleedMm)), safe: toPath(offset(a, -raw.safeMm)), box: { x: r2(x), y: r2(y), w: r2(Math.max(...xs) - x), h: r2(Math.max(...ys) - y) } };
  });
  return { ...raw, pieces };
}

/** The cut line plus openings as one even-odd path */
export const cutArea = (p: Pick<TemplatePiece, "cut" | "openings">) => p.cut + p.openings.map((o) => o.d).join("");
export const pickPieces = (g: TemplateGeometry, keys: string[]) => (keys.length ? g.pieces.filter((p) => keys.includes(p.key)) : g.pieces);

/** Even-odd point test against flattened polygons */
export function inside(polys: [number, number][][], x: number, y: number) {
  let hit = false;
  for (const q of polys) for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
    const [xi, yi] = q[i], [xj, yj] = q[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** The biggest spot for something of this shape (width ÷ height) that stays inside a piece's safe zone, clear of openings */
export function roomiest(g: TemplateGeometry, ratio: number, turns = [0, -90]) {
  const N = 18, main = [...g.pieces].sort((a, b) => b.box.w * b.box.h - a.box.w * a.box.h)[0];
  let best = { x: main.box.x + main.box.w / 2, y: main.box.y + main.box.h / 2, w: Math.min(main.box.w, main.box.h * ratio) * 0.5, rotation: 0, found: false };
  for (const p of g.pieces) {
    const safe = flatten(p.safe), holes = p.openings.flatMap((o) => flatten(o.d).flat());
    const fits = (x: number, y: number, w: number, r: number) => {
      const h = w / ratio, [a, b] = r ? [h, w] : [w, h];
      // Small openings can slip between the sample points below, so check them directly
      if (holes.some(([hx, hy]) => Math.abs(hx - x) < a / 2 + g.safeMm && Math.abs(hy - y) < b / 2 + g.safeMm)) return false;
      for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) if (!inside(safe, x + (i / 6 - 0.5) * a, y + (j / 6 - 0.5) * b)) return false;
      return true;
    };
    for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) {
      const x = p.box.x + (p.box.w * i) / N, y = p.box.y + (p.box.h * j) / N;
      if (!inside(safe, x, y)) continue;
      // Only bother when this spot beats the best one so far. Turned text has to be clearly bigger.
      for (const rotation of turns) for (let w = best.found ? best.w * (rotation && !best.rotation ? 1.25 : 1.04) : 4; fits(x, y, w, rotation); w *= 1.04) best = { x, y, w, rotation, found: true };
    }
  }
  return best;
}
