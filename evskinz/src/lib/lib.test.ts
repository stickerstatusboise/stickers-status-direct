import { describe, expect, it } from "vitest";
import { checkDoc, designDoc, parseDoc, renderDoc, type ArtDoc } from "./art/doc";
import { buildGeometry, flatten, inside, roomiest } from "./art/geometry";
import { parseTemplateSvg } from "./art/template-svg";
import { calculatePrice, type PriceItem } from "./pricing";
import { productionBlock, stagesFor } from "./status";

const sq = (x: number, y: number, s: number) => `M${x} ${y}h${s}v${s}h-${s}Z`;
const geo = buildGeometry({ widthMm: 200, heightMm: 200, bleedMm: 3, safeMm: 6, pieces: [{ key: "a", label: "A", side: "center", cut: sq(20, 20, 160), openings: [{ label: "Cam", d: sq(90, 90, 20) }] }] });

describe("template geometry", () => {
  it("pushes bleed out past the cut and into the opening", () => {
    const b = flatten(geo.pieces[0].bleed);
    expect(inside(b, 18, 100)).toBe(true); expect(inside(b, 16, 100)).toBe(false);
    expect(inside(b, 92, 100)).toBe(true); expect(inside(b, 100, 100)).toBe(false);
  });
  it("keeps the safe zone away from the cut and the opening", () => {
    const s = flatten(geo.pieces[0].safe);
    expect(inside(s, 24, 100)).toBe(false); expect(inside(s, 27, 100)).toBe(true); expect(inside(s, 86, 100)).toBe(false);
  });
});

describe("placing new artwork", () => {
  it("finds a spot inside the safe zone, not in the hollow of a C shape", () => {
    const c = buildGeometry({ widthMm: 200, heightMm: 300, bleedMm: 3, safeMm: 6, pieces: [{ key: "c", label: "C", side: "left", cut: "M0 0H200V60H50V240H200V300H0Z", openings: [{ label: "Clip", d: sq(22, 150, 6) }] }] });
    const s = roomiest(c, 4.6);
    expect(s.found).toBe(true);
    const safe = flatten(c.pieces[0].safe), h = s.w / 4.6, [a, b] = s.rotation ? [h, s.w] : [s.w, h];
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) expect(inside(safe, s.x + (i * a) / 2.05, s.y + (j * b) / 2.05)).toBe(true);
    expect(s.w).toBeGreaterThan(120);
    expect(Math.abs(25 - s.x) > a / 2 || Math.abs(153 - s.y) > b / 2).toBe(true);
  });
});

describe("template SVG import", () => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="10 0 100 50"><g id="cut-driver_side" transform="translate(5 0)"><rect x="10" y="5" width="20" height="30"/></g><path id="cut-passenger" d="M60 5h20v30h-20z"/><circle id="opening-driver-side-camera_1_" cx="25" cy="20" r="3"/><path id="notes" d="M0 0h5v5z"/></svg>`;
  it("reads pieces, applies transforms and scales to real size", () => {
    const t = parseTemplateSvg(svg, 1000);
    expect(t.heightMm).toBe(500);
    expect(t.pieces.map((p) => [p.key, p.side, p.openings.length])).toEqual([["driver-side", "left", 1], ["passenger", "right", 0]]);
    const g = buildGeometry({ ...t, bleedMm: 3, safeMm: 6 });
    expect(g.pieces[0].box).toEqual({ x: 50, y: 50, w: 200, h: 300 });
    expect(g.pieces[0].openings[0].label).toBe("Camera");
  });
  it("explains what is wrong", () => {
    expect(() => parseTemplateSvg("<svg viewBox='0 0 1 1'/>", 100)).toThrow(/cut-/);
    expect(() => parseTemplateSvg("hello", 100)).toThrow(/SVG/);
    expect(() => parseTemplateSvg('<!DOCTYPE svg [<!ENTITY a "b">]><svg/>', 100)).toThrow(/entities/i);
  });
});

describe("artwork documents", () => {
  it("drops anything unknown or dangerous", () => {
    const d = parseDoc({ background: '"/><script>', layers: [{ type: "text", text: "Hi", color: "red", font: "evil", size: 1e9, x: "NaN" }, { type: "script" }, { type: "image", fileId: "../../etc" }, { type: "pattern", pattern: "constructor" }] });
    expect(d.background).toBe("#181818"); expect(d.layers).toHaveLength(1);
    expect(d.layers[0]).toMatchObject({ font: "saira", color: "#FFFFFF", size: 2000, x: 0 });
  });
  it("covers the whole template even when rotated", () => {
    const d = designDoc({ variantId: "v", name: "n", pattern: "topo", colors: ["#000000", "#111111", "#222222"], file: null }, geo, { scale: 1, offsetX: 20, offsetY: 0, rotation: 30 });
    const l = d.layers[0]; if (l.type === "text") throw new Error();
    const r = (30 * Math.PI) / 180;
    for (const [x, y] of [[-3, -3], [203, -3], [-3, 203], [203, 203]]) {
      const dx = x - l.x, dy = y - l.y, u = dx * Math.cos(-r) - dy * Math.sin(-r), v = dx * Math.sin(-r) + dy * Math.cos(-r);
      expect(Math.abs(u)).toBeLessThanOrEqual(l.w / 2); expect(Math.abs(v)).toBeLessThanOrEqual(l.h / 2);
    }
    expect(renderDoc(d, geo, { fonts: {}, imageHref: () => "" })).toContain("rotate(30)");
  });
  const img = (o: object): ArtDoc => ({ v: 1, background: "#000000", layers: [{ id: "i", type: "image", x: 55, y: 55, w: 40, h: 40, rotation: 0, opacity: 1, fileId: "f", pxW: 2000, pxH: 2000, name: "logo", ...o }] });
  it("warns about blurry pictures and artwork over cut lines", () => {
    expect(checkDoc(img({}), geo, {})).toEqual([]);
    expect(checkDoc(img({ pxW: 50, pxH: 50 }), geo, {})[0]).toMatchObject({ level: "error" });
    expect(checkDoc(img({ x: 20 }), geo, {})[0].message).toMatch(/trimmed/);
    expect(checkDoc(img({ x: 100, y: 100 }), geo, {})[0].message).toMatch(/trimmed/);
    expect(checkDoc(img({ x: -100 }), geo, {})[0].message).toMatch(/outside/);
  });
});

describe("pricing", () => {
  const item = (o: Partial<PriceItem>): PriceItem => ({ id: "1", basePriceCents: 10000, kitDeltaCents: 0, materialDeltaCents: 0, designDeltaCents: 0, designFeeCents: 0, qty: 1, vehicleId: "v", locationId: "frunk", matchKey: "d", ...o });
  const b = [{ id: "3", name: "Set", locationIds: ["frunk", "pillar", "jamb"], percentOff: 15 }, { id: "2", name: "Pair", locationIds: ["frunk", "pillar"], percentOff: 10 }];
  const ship = { priceCents: 700, freeOverCents: 15000 };
  it("charges the design fee once per line, not per unit", () => {
    expect(calculatePrice([item({ qty: 3, designFeeCents: 7500, matchKey: null })], { bundles: b, code: null, shipping: null }).totalCents).toBe(37500);
  });
  it("gives the best bundle first and never counts a unit twice", () => {
    const p = calculatePrice([item({ qty: 2 }), item({ id: "2", locationId: "pillar", basePriceCents: 4000, qty: 2 }), item({ id: "3", locationId: "jamb", basePriceCents: 6000 })], { bundles: b, code: null, shipping: null });
    expect(p.bundles).toEqual([{ name: "Set", sets: 1, cents: 3000 }, { name: "Pair", sets: 1, cents: 1400 }]);
  });
  it("doesn't bundle different designs or different cars", () => {
    expect(calculatePrice([item({}), item({ id: "2", locationId: "pillar", matchKey: "x" })], { bundles: b, code: null, shipping: null }).bundleDiscountCents).toBe(0);
    expect(calculatePrice([item({}), item({ id: "2", locationId: "pillar", vehicleId: "w" })], { bundles: b, code: null, shipping: null }).bundleDiscountCents).toBe(0);
  });
  it("applies codes after bundles, and shipping after codes", () => {
    const code = { code: "X", kind: "percent" as const, value: 10, minSubtotalCents: 0 };
    expect(calculatePrice([item({ basePriceCents: 16000 })], { bundles: b, code, shipping: ship })).toMatchObject({ codeDiscountCents: 1600, shippingCents: 700, totalCents: 15100 });
    expect(calculatePrice([item({})], { bundles: b, code: { ...code, kind: "fixed", value: 99999 }, shipping: null }).totalCents).toBe(0);
    expect(calculatePrice([item({})], { bundles: b, code: { ...code, minSubtotalCents: 20000 }, shipping: ship }).codeDiscountCents).toBe(0);
    expect(calculatePrice([item({})], { bundles: b, code: { ...code, kind: "free_shipping" }, shipping: ship }).shippingCents).toBe(0);
  });
});

describe("order stages", () => {
  it("only shows stages that apply", () => {
    expect(stagesFor({ hasCustom: false, hasProof: false })).not.toContain("awaiting_approval");
    expect(stagesFor({ hasCustom: true, hasProof: false })).toContain("designing");
  });
  it("holds production until custom artwork is approved", () => {
    expect(productionBlock({ paymentStatus: "paid", items: [{ kind: "custom", latestProof: null }] })).toMatch(/custom/);
    expect(productionBlock({ paymentStatus: "paid", items: [{ kind: "premade", latestProof: "sent" }] })).toMatch(/approval/);
    expect(productionBlock({ paymentStatus: "paid", items: [{ kind: "custom", latestProof: "approved" }, { kind: "studio", latestProof: null }] })).toBeNull();
  });
});
