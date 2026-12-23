/**
 * All price math, in one pure function. The server is the only place that calls it for real money;
 * prices, fees and rules come from the database (admin → Products / Promotions / Settings).
 */
export interface PriceItem {
  id: string;
  basePriceCents: number;
  kitDeltaCents: number;
  materialDeltaCents: number;
  /** Library design surcharge, or the studio fee */
  designDeltaCents: number;
  /** One-time custom design fee, not multiplied by quantity */
  designFeeCents: number;
  qty: number;
  vehicleId: string;
  locationId: string;
  /** Same key + same vehicle = "matching" for bundles. null = never bundles. */
  matchKey: string | null;
}
export interface PriceBundle { id: string; name: string; locationIds: string[]; percentOff: number }
export interface PriceCode { code: string; kind: "percent" | "fixed" | "free_shipping"; value: number; minSubtotalCents: number }
export interface PriceShipping { priceCents: number; freeOverCents: number | null }

export interface Priced {
  lines: { id: string; unitCents: number; designFeeCents: number; lineCents: number }[];
  subtotalCents: number;
  bundles: { name: string; sets: number; cents: number }[];
  bundleDiscountCents: number;
  codeDiscountCents: number;
  shippingCents: number;
  /** Before sales tax, which Stripe Tax works out from the address */
  totalCents: number;
}

export const unitPrice = (i: Pick<PriceItem, "basePriceCents" | "kitDeltaCents" | "materialDeltaCents" | "designDeltaCents">) =>
  Math.max(0, i.basePriceCents + i.kitDeltaCents + i.materialDeltaCents + i.designDeltaCents);

export function calculatePrice(items: PriceItem[], rules: { bundles: PriceBundle[]; code: PriceCode | null; shipping: PriceShipping | null }): Priced {
  const lines = items.map((i) => {
    const unitCents = unitPrice(i);
    return { id: i.id, unitCents, designFeeCents: i.designFeeCents, lineCents: unitCents * i.qty + i.designFeeCents };
  });
  const subtotalCents = lines.reduce((s, l) => s + l.lineCents, 0);

  // Bundles: matching design on the same vehicle across all the bundle's locations. Each unit counts once,
  // biggest discount first.
  const left = new Map(items.map((i) => [i.id, i.qty]));
  const groups = new Map<string, PriceItem[]>();
  for (const i of items) if (i.matchKey) { const k = `${i.vehicleId}|${i.matchKey}`; groups.set(k, [...(groups.get(k) ?? []), i]); }
  const found = new Map<string, { name: string; sets: number; cents: number }>();
  for (const b of [...rules.bundles].sort((x, y) => y.percentOff - x.percentOff || y.locationIds.length - x.locationIds.length)) {
    if (b.locationIds.length < 2) continue;
    for (const g of groups.values()) for (;;) {
      const set = b.locationIds.map((loc) => g.filter((i) => i.locationId === loc && left.get(i.id)! > 0).sort((x, y) => unitPrice(y) - unitPrice(x))[0]);
      if (set.some((i) => !i)) break;
      set.forEach((i) => left.set(i.id, left.get(i.id)! - 1));
      const cents = Math.round((set.reduce((s, i) => s + unitPrice(i), 0) * b.percentOff) / 100);
      const f = found.get(b.id) ?? { name: b.name, sets: 0, cents: 0 };
      found.set(b.id, { ...f, sets: f.sets + 1, cents: f.cents + cents });
    }
  }
  const bundles = [...found.values()];
  const bundleDiscountCents = bundles.reduce((s, b) => s + b.cents, 0);
  const after = subtotalCents - bundleDiscountCents;

  const code = rules.code && after >= rules.code.minSubtotalCents ? rules.code : null;
  const codeDiscountCents = !code ? 0 : code.kind === "percent" ? Math.round((after * Math.min(100, code.value)) / 100) : code.kind === "fixed" ? Math.min(after, code.value) : 0;
  const merch = after - codeDiscountCents;
  const s = rules.shipping;
  const shippingCents = !s || !items.length || code?.kind === "free_shipping" || (s.freeOverCents != null && merch >= s.freeOverCents) ? 0 : s.priceCents;
  return { lines, subtotalCents, bundles, bundleDiscountCents, codeDiscountCents, shippingCents, totalCents: merch + shippingCents };
}
