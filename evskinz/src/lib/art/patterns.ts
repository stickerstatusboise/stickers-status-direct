/**
 * EVSkinz original pattern library. Each pattern is drawn by code as vector art, so it prints sharp at any size
 * and can be recolored. Units are millimetres. Output is plain SVG shapes (no filters, no scripts) so the same
 * markup works in the browser, the print SVG and the PDF export.
 */

/** Repeatable random numbers: the same design always draws exactly the same way. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const n = (v: number) => (Math.round(v * 10) / 10).toString();
type Pt = [number, number];
const poly = (pts: Pt[]) => "M" + pts.map((p) => `${n(p[0])} ${n(p[1])}`).join("L") + "Z";

/** Smooth closed curve through points */
function blob(pts: Pt[]) {
  const m = pts.map((p, i) => { const q = pts[(i + 1) % pts.length]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] as Pt; });
  return `M${n(m[0][0])} ${n(m[0][1])}` + pts.map((_, i) => {
    const c = pts[(i + 1) % pts.length], e = m[(i + 1) % pts.length];
    return `Q${n(c[0])} ${n(c[1])} ${n(e[0])} ${n(e[1])}`;
  }).join("") + "Z";
}

/** Smooth 2D noise, 0..1 */
function noise(seed: number) {
  const h = (x: number, y: number) => {
    let v = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177);
    v = Math.imul(v ^ (v >>> 13), 1274126177);
    return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
  };
  const s = (t: number) => t * t * (3 - 2 * t);
  const one = (x: number, y: number) => {
    const X = Math.floor(x), Y = Math.floor(y), fx = s(x - X), fy = s(y - Y);
    const a = h(X, Y) + (h(X + 1, Y) - h(X, Y)) * fx, b = h(X, Y + 1) + (h(X + 1, Y + 1) - h(X, Y + 1)) * fx;
    return a + (b - a) * fy;
  };
  return (x: number, y: number) => one(x, y) * 0.65 + one(x * 2.1 + 9, y * 2.1 + 5) * 0.25 + one(x * 4.3 + 3, y * 4.3) * 0.1;
}

/** Contour segments of a noise field at one level (marching squares) */
function contour(f: (x: number, y: number) => number, w: number, h: number, step: number, level: number) {
  let d = "";
  const cols = Math.ceil(w / step), rows = Math.ceil(h / step);
  const g: number[][] = [];
  for (let j = 0; j <= rows; j++) { g[j] = []; for (let i = 0; i <= cols; i++) g[j][i] = f(i * step, j * step); }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = g[j][i], b = g[j][i + 1], c = g[j + 1][i + 1], e = g[j + 1][i], x = i * step, y = j * step;
    const t = (p: number, q: number) => ((level - p) / (q - p)) * step;
    const cr: Pt[] = [];
    if (a > level !== b > level) cr.push([x + t(a, b), y]);
    if (b > level !== c > level) cr.push([x + step, y + t(b, c)]);
    if (e > level !== c > level) cr.push([x + t(e, c), y + step]);
    if (a > level !== e > level) cr.push([x, y + t(a, e)]);
    for (let k = 0; k + 1 < cr.length; k += 2) d += `M${n(cr[k][0])} ${n(cr[k][1])}L${n(cr[k + 1][0])} ${n(cr[k + 1][1])}`;
  }
  return d;
}

const p = (d: string, fill: string, extra = "") => `<path d="${d}" fill="${fill}"${extra}/>`;
const line = (d: string, stroke: string, w: number, extra = "") => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${n(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const star = (cx: number, cy: number, r: number, rot = -90, k = 0.4) =>
  poly(Array.from({ length: 10 }, (_, i) => { const a = ((rot + i * 36) * Math.PI) / 180, q = i % 2 ? r * k : r; return [cx + Math.cos(a) * q, cy + Math.sin(a) * q] as Pt; }));

interface Ctx { c: string[]; w: number; h: number; r: () => number; uid: string }
type Draw = (x: Ctx) => string;

function ridge(w: number, h: number, base: number, amp: number, r: () => number, rough = 46) {
  const pts: Pt[] = [[0, h], [0, base]];
  for (let x = 0; x < w; ) { x += rough * (0.4 + r()); const up = pts.length % 2; pts.push([Math.min(x, w), base - (up ? r() * 0.25 : 0.4 + r() * 0.6) * amp]); }
  pts.push([w, h]);
  return pts;
}
function bolt(x: number, y: number, len: number, ang: number, r: () => number, depth: number, out: { d: string; w: number }[], w: number) {
  const pts: Pt[] = [[x, y]];
  const seg = 9 + Math.floor(r() * 4);
  for (let i = 0; i < seg; i++) {
    const a = ang + (r() - 0.5) * 1.5;
    x += (Math.cos(a) * len) / seg; y += (Math.sin(a) * len) / seg;
    pts.push([x, y]);
    if (depth && r() < 0.38) bolt(x, y, len * 0.45, ang + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.5), r, depth - 1, out, w * 0.5);
  }
  out.push({ d: "M" + pts.map((q) => `${n(q[0])} ${n(q[1])}`).join("L"), w });
}

const DRAW: Record<string, Draw> = {
  camo: ({ c, w, h, r }) => {
    let out = "";
    for (let k = 1; k < c.length; k++) {
      let d = "";
      const count = Math.ceil((w * h) / 15000);
      for (let i = 0; i < count; i++) {
        const cx = r() * w, cy = r() * h, R = 34 + r() * 48, m = 9;
        d += blob(Array.from({ length: m }, (_, j) => { const a = (j / m) * 6.283, q = R * (0.45 + r() * 0.95); return [cx + Math.cos(a) * q * 1.5, cy + Math.sin(a) * q * 0.72] as Pt; }));
      }
      out += p(d, c[k]);
    }
    return out;
  },
  digital: ({ c, w, h, r }) => {
    const f = noise(Math.floor(r() * 1e4)), s = 13;
    const d = c.map(() => "");
    for (let y = 0; y < h; y += s) for (let x = 0; x < w; ) {
      const pick = (X: number) => Math.min(c.length - 1, Math.max(0, Math.floor((f(X / 85, y / 62) - 0.24) * 1.95 * c.length)));
      const k = pick(x); let e = x + s;
      while (e < w && pick(e) === k) e += s;
      if (k) d[k] += `M${n(x)} ${n(y)}H${n(e)}V${n(y + s)}H${n(x)}Z`;
      x = e;
    }
    return d.map((q, i) => (q ? p(q, c[i]) : "")).join("");
  },
  topo: ({ c, w, h, r }) => {
    const f = noise(Math.floor(r() * 1e4)), g = (x: number, y: number) => f(x / 170, y / 170);
    let out = "";
    for (let i = 0; i < 15; i++) out += line(contour(g, w, h, 9, 0.2 + i * 0.043), i % 5 === 2 ? c[2] ?? c[1] : c[1], i % 5 === 2 ? 2.2 : 1);
    return out;
  },
  stars: ({ c, w, h, r }) => {
    // Diagonal banner stripes with a star field
    let a = "", b = "";
    for (let x = -h; x < w + h; x += 92) a += poly([[x, 0], [x + 46, 0], [x + 46 - h * 0.6, h], [x - h * 0.6, h]]);
    let out = p(a, c[1]);
    const edge = w * 0.42;
    out += p(poly([[0, 0], [edge + h * 0.28, 0], [edge - h * 0.28, h], [0, h]]), c[2]);
    for (let y = 30, k = 0; y < h; y += 52, k++) for (let x = 30 + (k % 2) * 32; x < edge + (h / 2 - y) * 0.56 - 24; x += 64) b += star(x, y, 17);
    out += p(b, c[3] ?? "#FFFFFF");
    let scuff = "";
    for (let i = 0; i < (w * h) / 5200; i++) { const x = r() * w, y = r() * h, l = 6 + r() * 34; scuff += `M${n(x)} ${n(y)}l${n(l)} ${n(r() * 3 - 1.5)}`; }
    return out + line(scuff, c[0], 1.3, ' opacity="0.45"');
  },
  lonestar: ({ c, w, h }) => {
    const k = Math.max(w, h) * 0.05;
    let out = p(poly([[0, 0], [w * 0.36, 0], [w * 0.36, h], [0, h]]), c[1]) + p(`M${n(w * 0.36)} ${n(h / 2)}H${n(w)}V${n(h)}H${n(w * 0.36)}Z`, c[2]);
    const cx = w * 0.18, cy = h / 2, R = Math.min(w * 0.15, h * 0.36);
    for (let i = 4; i > 0; i--) out += line(star(cx, cy, R + i * k * 0.55), c[3], 1.4, ` opacity="${0.75 - i * 0.14}"`);
    return out + p(star(cx, cy, R), c[3]);
  },
  gemstate: ({ c, w, h, r }) => {
    // Faceted gems over a jagged range: Idaho-inspired
    let out = "";
    const s = 96;
    for (let j = 0; j * s * 0.86 < h + s; j++) for (let i = 0; i * s < w + s; i++) {
      const x = i * s + (j % 2) * (s / 2), y = j * s * 0.86, R = s * 0.42;
      const o = Array.from({ length: 8 }, (_, k) => [x + Math.cos((k * 45 + 22.5) * 0.017453) * R, y + Math.sin((k * 45 + 22.5) * 0.017453) * R] as Pt);
      const q = Array.from({ length: 8 }, (_, k) => [x + Math.cos((k * 45 + 22.5) * 0.017453) * R * 0.5, y + Math.sin((k * 45 + 22.5) * 0.017453) * R * 0.5] as Pt);
      for (let k = 0; k < 8; k++) out += p(poly([o[k], o[(k + 1) % 8], q[(k + 1) % 8], q[k]]), c[1 + Math.floor(r() * (c.length - 1))], ` opacity="${n(0.55 + r() * 0.45)}"`);
      out += p(poly(q), c[1 + ((i + j) % (c.length - 1))]);
    }
    return out;
  },
  ridgeline: ({ c, w, h, r }) => {
    let out = `<circle cx="${n(w * 0.68)}" cy="${n(h * 0.3)}" r="${n(Math.min(w, h) * 0.17)}" fill="${c[1]}"/>`;
    const layers = c.length - 2;
    for (let i = 0; i < layers; i++) {
      const pts = ridge(w, h, h * (0.56 + (i / layers) * 0.42), h * (0.3 - i * 0.035), r, 78 - i * 9);
      out += p(poly(pts), c[i + 2]);
      if (i === 0) for (let k = 2; k < pts.length - 2; k++) if (pts[k][1] < pts[k - 1][1] && pts[k][1] < pts[k + 1][1]) {
        const [x, y] = pts[k], s = 0.32, L = pts[k - 1], R = pts[k + 1];
        out += p(poly([[x, y], [x + (R[0] - x) * s, y + (R[1] - y) * s], [x + 4, y + 13], [x - 3, y + 22], [x - 8, y + 11], [x + (L[0] - x) * s, y + (L[1] - y) * s]]), c[1], ' opacity="0.85"');
      }
    }
    return out;
  },
  carbon: ({ c, w, h }) => {
    const s = 15; let a = "", b = "", g = "";
    for (let j = 0; j * s < h; j++) for (let i = 0; i * s < w; i++) {
      const k = (i + j) % 4, x = i * s, y = j * s;
      if (k < 2) { a += `M${x} ${y}h${s}v${s}h-${s}Z`; if (k === 0) g += `M${x + 2} ${y + 4}h${s * 2 - 4}`; } else if (k === 2) b += `M${x + 4} ${y + 2}v${s * 2 - 4}`;
    }
    return p(a, c[1]) + line(g, c[2], 1.2, ' opacity="0.55"') + line(b, c[1], 1.4);
  },
  hex: ({ c, w, h, r }) => {
    const R = 27, d = c.map(() => ""); let o = "";
    for (let j = 0; j * R * 1.5 < h + R; j++) for (let i = 0; i * R * 1.732 < w + R; i++) {
      const x = i * R * 1.732 + (j % 2) * R * 0.866, y = j * R * 1.5;
      const hx = (q: number) => poly(Array.from({ length: 6 }, (_, k) => [x + Math.cos(((k * 60 + 30) * Math.PI) / 180) * q, y + Math.sin(((k * 60 + 30) * Math.PI) / 180) * q] as Pt));
      const v = r(); o += hx(R - 2);
      if (v > 0.94) d[c.length - 1] += hx(R - 2); else if (v > 0.62) d[Math.min(2, c.length - 2)] += hx(R - 2);
    }
    return p(o, c[1]) + d.map((q, i) => (q && i ? p(q, c[i]) : "")).join("");
  },
  facets: ({ c, w, h, r }) => {
    const s = 82, cols = Math.ceil(w / s) + 2, rows = Math.ceil(h / s) + 2;
    const g = Array.from({ length: rows }, (_, j) => Array.from({ length: cols }, (_, i) => [(i - 0.5) * s + (r() - 0.5) * s * 0.75, (j - 0.5) * s + (r() - 0.5) * s * 0.75] as Pt));
    let out = "";
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
      const [A, B, C, D] = [g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]];
      for (const t of r() < 0.5 ? [[A, B, C], [A, C, D]] : [[A, B, D], [B, C, D]]) { const k = c[Math.floor(r() * c.length)]; out += `<path d="${poly(t)}" fill="${k}" stroke="${k}" stroke-width="0.6"/>`; }
    }
    return out;
  },
  graffiti: ({ c, w, h, r }) => {
    let out = "";
    for (let i = 0; i < (w * h) / 7000; i++) {
      const k = c[1 + (i % (c.length - 1))], x = r() * w, y = r() * h, t = r();
      if (t < 0.4) {
        let d = `M${n(x)} ${n(y)}`; for (let q = 0; q < 4; q++) d += `q${n(r() * 90 - 20)} ${n(r() * 110 - 80)} ${n(r() * 80 - 10)} ${n(r() * 60 - 30)}`;
        out += line(d, c[0], 22) + line(d, k, 14);
        out += line(`M${n(x)} ${n(y)}v${n(24 + r() * 60)}`, k, 4);
      } else if (t < 0.62) {
        const R = 16 + r() * 26; let s = "";
        for (let q = 0; q < 14; q++) { const a = r() * 6.283, l = R * (1.05 + r() * 0.8), z = 1.5 + r() * 4; s += `M${n(x + Math.cos(a) * l - z)} ${n(y + Math.sin(a) * l)}a${n(z)} ${n(z)} 0 1 0 ${n(z * 2)} 0a${n(z)} ${n(z)} 0 1 0 ${n(-z * 2)} 0Z`; }
        out += p(blob(Array.from({ length: 10 }, (_, q) => [x + Math.cos(q * 0.628) * R * (0.7 + r() * 0.5), y + Math.sin(q * 0.628) * R * (0.7 + r() * 0.5)] as Pt)) + s, k);
      } else if (t < 0.8) out += line(`M${n(x)} ${n(y)}l20 -26l20 26l20 -26l20 26`, k, 8);
      else { const s = star(x, y, 26, r() * 70, 0.45); out += line(s, k, 6); }
    }
    return out;
  },
  volties: ({ c, w, h, r }) => {
    // Original EVSkinz cartoon characters: a bolt, a battery and a plug
    let out = ""; const s = 104;
    for (let j = 0; j * s < h + s; j++) for (let i = 0; i * s < w + s; i++) {
      const x = i * s + (j % 2) * (s / 2), y = j * s + 26, k = (i + j * 2) % 3, a = Math.round(r() * 34 - 17), ink = c[1];
      const face = (fy: number) => `<circle cx="-8" cy="${fy}" r="4" fill="${ink}"/><circle cx="8" cy="${fy}" r="4" fill="${ink}"/><path d="M-7 ${fy + 8}q7 9 14 0" fill="none" stroke="${ink}" stroke-width="3" stroke-linecap="round"/>`;
      const body = k === 0 ? `<path d="M10 -40L-24 6H-4L-12 40L26 -8H5Z" fill="${c[2]}" stroke="${ink}" stroke-width="5" stroke-linejoin="round"/>${face(-7)}`
        : k === 1 ? `<path d="M-8 -36H8V-28H-8Z" fill="${ink}"/><rect x="-22" y="-29" width="44" height="60" rx="9" fill="${c[3]}" stroke="${ink}" stroke-width="5"/>${face(-6)}`
        : `<path d="M-9 -38V-20M9 -38V-20" stroke="${ink}" stroke-width="7" stroke-linecap="round"/><path d="M-24 -20H24V2A24 24 0 0 1 -24 2Z" fill="${c[4] ?? c[2]}" stroke="${ink}" stroke-width="5" stroke-linejoin="round"/><path d="M0 26q-2 18 14 16" fill="none" stroke="${ink}" stroke-width="5" stroke-linecap="round"/>${face(-6)}`;
      out += `<g transform="translate(${n(x)} ${n(y)}) rotate(${a})">${body}</g>`;
    }
    return out;
  },
  galaxy: ({ c, w, h, r, uid }) => {
    let defs = "", out = "";
    for (let i = 0; i < Math.max(9, (w * h) / 62000); i++) {
      const k = c[1 + (i % (c.length - 1))], g = `${uid}n${i}`, R = 130 + r() * 170;
      defs += `<radialGradient id="${g}"><stop offset="0" stop-color="${k}" stop-opacity="0.62"/><stop offset="0.45" stop-color="${k}" stop-opacity="0.22"/><stop offset="1" stop-color="${k}" stop-opacity="0"/></radialGradient>`;
      out += `<circle cx="${n(r() * w)}" cy="${n(r() * h)}" r="${n(R)}" fill="url(#${g})"/>`;
    }
    let s = "", b = "";
    for (let i = 0; i < (w * h) / 1500; i++) { const x = r() * w, y = r() * h, q = 0.5 + r() * r() * 2; s += `M${n(x - q)} ${n(y)}a${n(q)} ${n(q)} 0 1 0 ${n(q * 2)} 0a${n(q)} ${n(q)} 0 1 0 ${n(-q * 2)} 0Z`; }
    for (let i = 0; i < (w * h) / 42000; i++) { const x = r() * w, y = r() * h, q = 7 + r() * 9; b += `M${n(x)} ${n(y - q)}L${n(x + 1.3)} ${n(y - 1.3)}L${n(x + q)} ${n(y)}L${n(x + 1.3)} ${n(y + 1.3)}L${n(x)} ${n(y + q)}L${n(x - 1.3)} ${n(y + 1.3)}L${n(x - q)} ${n(y)}L${n(x - 1.3)} ${n(y - 1.3)}Z`; }
    return `<defs>${defs}</defs>${out}` + p(s, "#FFFFFF", ' opacity="0.9"') + p(b, "#FFFFFF");
  },
  lightning: ({ c, w, h, r }) => {
    const all: { d: string; w: number }[] = [];
    const count = Math.max(3, Math.round(w / 150));
    for (let i = 0; i < count; i++) bolt(((i + 0.2 + r() * 0.6) / count) * w, -10, h * (0.85 + r() * 0.4), 1.57 + (r() - 0.5) * 0.7, r, 2, all, 5);
    return all.map((b) => line(b.d, c[1], b.w * 5, ' opacity="0.13"')).join("") + all.map((b) => line(b.d, c[1], b.w * 1.7)).join("") + all.map((b) => line(b.d, c[2] ?? "#FFFFFF", b.w * 0.55)).join("");
  },
  circuit: ({ c, w, h, r }) => {
    let d = "", v = "", hot = "", hv = ""; const s = 17;
    for (let i = 0; i < (w * h) / 4400; i++) {
      let x = Math.round((r() * w) / s) * s, y = Math.round((r() * h) / s) * s; const x0 = x, y0 = y;
      const dir = r() < 0.5 ? 1 : -1, a = (2 + Math.floor(r() * 5)) * s, k = (1 + Math.floor(r() * 3)) * s, m = r() < 0.5 ? 1 : -1;
      const q = `M${x} ${y}h${a * dir}l${k * dir} ${k * m}h${a * dir}`; x += (2 * a + k) * dir; y += k * m;
      const via = (X: number, Y: number) => `M${X - 4} ${Y}a4 4 0 1 0 8 0a4 4 0 1 0 -8 0Z`;
      if (r() < 0.12) { hot += q; hv += via(x0, y0) + via(x, y); } else { d += q; v += via(x0, y0) + via(x, y); }
    }
    return line(d, c[1], 2) + p(v, c[1]) + line(hot, c[2], 2.6) + p(hv, c[2]);
  },
  motorsport: ({ c, w, h }) => {
    const k = 0.55, band = (x: number, z: number) => poly([[x + h * k, 0], [x + z + h * k, 0], [x + z, h], [x, h]]);
    let out = p(band(w * 0.24, 150), c[1]) + p(band(w * 0.24 + 166, 34), c[2]) + p(band(w * 0.24 + 214, 12), c[2]) + p(band(w * 0.24 - 40, 14), c[3] ?? c[2]);
    let q = ""; const s = 26;
    for (let j = 0; j * s < h; j++) for (let i = 0; i < 9; i++) if ((i + j) % 2) { const x = w * 0.62 + i * s + (h - j * s) * k, z = s * (1 - i * 0.085); q += poly([[x, j * s], [x + z, j * s], [x + z - s * k, j * s + z], [x - s * k, j * s + z]]); }
    out += p(q, c[3] ?? c[1]);
    return out;
  },
  floral: ({ c, w, h, r }) => {
    let out = "";
    for (let i = 0; i < (w * h) / 7600; i++) { const x = r() * w, y = r() * h, a = r() * 360; out += `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(a)})"><path d="M0 0Q20 -20 48 0Q20 20 0 0Z" fill="${c[1]}"/><path d="M2 0H42" stroke="${c[0]}" stroke-width="1.4"/></g>`; }
    for (let i = 0; i < (w * h) / 10500; i++) {
      const x = r() * w, y = r() * h, R = 20 + r() * 20, k = c[2 + (i % (c.length - 2))], m = 6; let g = "";
      for (let l = 0; l < 2; l++) for (let q = 0; q < m; q++) g += `<ellipse cx="0" cy="${n(-R * (0.62 - l * 0.26))}" rx="${n(R * (0.4 - l * 0.13))}" ry="${n(R * (0.6 - l * 0.22))}" transform="rotate(${n((q + l * 0.5) * (360 / m))})" fill="${k}" stroke="${c[0]}" stroke-width="1.2"/>`;
      out += `<g transform="translate(${n(x)} ${n(y)})">${g}<circle r="${n(R * 0.17)}" fill="${c[1]}"/></g>`;
    }
    return out;
  },
  leopard: ({ c, w, h, r }) => {
    let a = "", b = ""; const s = 48;
    for (let j = 0; j * s * 0.8 < h + s; j++) for (let i = 0; i * s < w + s; i++) {
      const x = i * s + (j % 2) * (s / 2) + (r() - 0.5) * 15, y = j * s * 0.8 + (r() - 0.5) * 13, R = 13 + r() * 6, st = r() * 6.283;
      a += blob(Array.from({ length: 7 }, (_, q) => [x + Math.cos(q * 0.897) * R * (0.7 + r() * 0.4), y + Math.sin(q * 0.897) * R * (0.6 + r() * 0.4)] as Pt));
      for (let q = 0; q < 3; q++) { const t = st + q * 2.1, e = t + 1.1 + r() * 0.5; b += `M${n(x + Math.cos(t) * R)} ${n(y + Math.sin(t) * R * 0.85)}A${n(R)} ${n(R * 0.85)} 0 0 1 ${n(x + Math.cos(e) * R)} ${n(y + Math.sin(e) * R * 0.85)}`; }
    }
    return p(a, c[1]) + line(b, c[2], 7.5);
  },
  tiger: ({ c, w, h, r }) => {
    let d = "";
    for (let y = -20; y < h + 30; y += 36) for (const side of [0, 1]) {
      const L = w * (0.3 + r() * 0.24), x0 = side ? w : 0, q = side ? -1 : 1, y0 = y + r() * 16, t = 9 + r() * 10, s = r() * 40 - 6;
      d += `M${n(x0)} ${n(y0)}C${n(x0 + q * L * 0.35)} ${n(y0 + s)} ${n(x0 + q * L * 0.6)} ${n(y0 - s * 0.4)} ${n(x0 + q * L)} ${n(y0 + s)}C${n(x0 + q * L * 0.6)} ${n(y0 + t)} ${n(x0 + q * L * 0.35)} ${n(y0 + s + t * 1.6)} ${n(x0)} ${n(y0 + t)}Z`;
    }
    return p(d, c[1]);
  },
  flow: ({ c, w, h, r }) => {
    let out = ""; const bands = 13, ph = r() * 6, amp = h * 0.13;
    for (let i = 0; i < bands; i++) {
      const y = -amp + (i / bands) * (h + amp); let d = `M0 ${n(h)}L0 ${n(y)}`;
      for (let x = 0; x <= w; x += 20) d += `L${n(x)} ${n(y + Math.sin(x / 150 + ph + i * 0.34) * amp + Math.sin(x / 67 + i * 0.7) * amp * 0.24)}`;
      out += p(d + `L${n(w)} ${n(h)}Z`, c[i % c.length]);
    }
    return out;
  },
  frost: ({ c, w, h, r }) => {
    let out = "";
    for (let i = 0; i < (w * h) / 5500; i++) {
      const R = 9 + r() * 28, x = r() * w, y = r() * h; let d = "";
      for (let k = 0; k < 6; k++) { const a = k * 1.0472, C = Math.cos(a), S = Math.sin(a); d += `M0 0L${n(C * R)} ${n(S * R)}`; for (const q of [0.5, 0.75]) for (const z of [-0.6, 0.6]) d += `M${n(C * R * q)} ${n(S * R * q)}l${n(Math.cos(a + z) * R * 0.27)} ${n(Math.sin(a + z) * R * 0.27)}`; }
      out += `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(r() * 60)})">${line(d, c[1 + (i % (c.length - 1))], 1.4 + R / 20)}</g>`;
    }
    return out;
  },
  sweater: ({ c, w, h }) => {
    const s = 9, rows = ["x.......x.......", ".x.....x.x.....x", "..x...x...x...x.", "...x.x..x..x.x..", "....x..xxx..x...", "...x.x..x..x.x..", "..x...x...x...x.", ".x.....x.x.....x", "x.......x.......", "................", "xx..xx..xx..xx..", "..xx..xx..xx..xx", "................"];
    const d = c.map(() => "");
    for (let j = 0; j * s < h; j++) for (let i = 0; i * s < w; i++) if (rows[j % rows.length][i % 16] === "x") d[1 + (Math.floor(j / rows.length) % (c.length - 1))] += `M${i * s} ${j * s}l${s / 2} 3l${s / 2} -3v${s - 2}l-${s / 2} 3l-${s / 2} -3Z`;
    return d.map((q, i) => (q ? p(q, c[i]) : "")).join("");
  },
  pinline: ({ c, w, h }) => {
    let a = "", b = ""; const k = h * 0.7;
    for (let x = -k, i = 0; x < w + 10; x += 19, i++) { const d = `M${n(x)} ${n(h)}L${n(x + k)} 0`; if (i % 11 === 5) b += d; else a += d; }
    return line(a, c[1], 1) + line(b, c[2], 4);
  },
  sunset: ({ c, w, h }) => {
    let out = ""; const cx = w * 0.12, cy = h * 1.08, s = Math.max(w, h) * 0.072;
    for (let i = c.length - 1 + 5; i > 0; i--) { const k = 1 + ((i - 1) % (c.length - 1)); out += `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(s * (i * 1.35 + 2.4))}" fill="${i > c.length - 1 ? (i % 2 ? c[0] : c[k]) : c[k]}"/>`; }
    return out + `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(s * 2.3)}" fill="${c[0]}"/>`;
  },
};

export const PATTERN_KEYS = Object.keys(DRAW);
export const isPattern = (k: unknown): k is string => typeof k === "string" && Object.hasOwn(DRAW, k);
const HEX = /^#[0-9a-f]{6}$/i;
export const isHex = (v: unknown): v is string => typeof v === "string" && HEX.test(v);

/** SVG markup that fills 0,0 → w,h. `uid` keeps gradient ids unique when several patterns share a page. */
export function renderPattern(key: string, colors: string[], w: number, h: number, uid = "p"): string {
  if (!isPattern(key)) throw new Error(`Unknown pattern ${key}`);
  const c = colors.filter(isHex);
  while (c.length < 5) c.push(c[c.length - 1] ?? "#FFFFFF");
  const seed = [...key].reduce((s, ch) => Math.imul(s, 31) + ch.charCodeAt(0), 7);
  const cols = colors.filter(isHex).length >= 3 ? colors.filter(isHex) : c.slice(0, 3);
  return `<rect width="${n(w)}" height="${n(h)}" fill="${cols[0]}"/>` + DRAW[key]({ c: cols, w, h, r: rng(seed), uid });
}

export const patternSvg = (key: string, colors: string[], w = 600, h = 600) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice"><defs><clipPath id="c"><rect width="${w}" height="${h}"/></clipPath></defs><g clip-path="url(#c)">${renderPattern(key, colors, w, h)}</g></svg>`;
