import { buildGeometry } from "@/lib/art/geometry";
import { slugify } from "@/lib/format";
import { COLLECTIONS, demoTemplate, DESIGNS, FUTURE_MAKES, LOCATIONS, MATERIALS, TESLA } from "./seed-data";
import * as t from "./schema";
import type { Db } from "./types";

const COPY: Record<string, { price: number; minutes: string; difficulty: number; includes: string[]; steps: string[]; about: (m: string) => string; kits: [string, string[], number][] }> = {
  "frunk-skins": {
    price: 14900, minutes: "60 to 90 minutes", difficulty: 3, includes: ["Printed, laminated and pre-cut skin panels", "Felt-edge squeegee", "Surface prep wipes", "Printed install guide"],
    about: (m) => `Covers the plastic trim that frames the ${m} front trunk. It arrives as separate panels, each one pre-cut around the latch and fasteners, so there is no trimming on the car.`,
    steps: ["Wash and dry the trim, then go over it with the prep wipes. Vinyl won't stick to wax or trim dressing.", "Dry-fit every panel and mark its position with masking tape.", "Start with the rear cowl panel. Peel a few inches of backing and tack the edge down.", "Work from the center out with the squeegee, peeling the backing as you go.", "Fit both side rails, then the latch panel.", "Warm the edges with a hair dryer and press them down firmly."],
    kits: [["Complete kit", [], 0]],
  },
  "b-pillar-skins": {
    price: 4900, minutes: "20 to 30 minutes", difficulty: 1, includes: ["Printed, laminated and pre-cut pillar skins", "Felt-edge squeegee", "Surface prep wipes", "Printed install guide"],
    about: (m) => `A skin for the panel between the ${m} side windows, with openings cut for the camera housings. A good first install.`,
    steps: ["Clean the pillar with the prep wipe and let it dry.", "Line the camera opening up first. Everything else follows from it.", "Tack the top edge, then squeegee downward in short overlapping strokes.", "Press the edges down and check that the camera glass is completely uncovered."],
    kits: [["Both sides", [], 0], ["Driver side only", ["driver"], -2000], ["Passenger side only", ["passenger"], -2000]],
  },
  "door-jamb-skins": {
    price: 11900, minutes: "45 to 75 minutes", difficulty: 2, includes: ["Printed, laminated and pre-cut jamb skins", "Felt-edge squeegee", "Surface prep wipes", "Printed install guide"],
    about: (m) => `Graphics for the flat jamb area you see when a ${m} door opens, cut to clear the striker and fasteners. Factory labels should stay readable, so check their position before you install.`,
    steps: ["Open the door fully and clean the jamb with the prep wipe.", "Dry-fit the skin around the striker opening.", "Peel the top third of the backing and tack it in place.", "Squeegee from the top down, away from the striker.", "Close the door gently and check that nothing touches the seal."],
    kits: [["Complete kit, all doors", [], 0], ["Front doors", ["front-driver", "front-passenger"], -5000], ["Rear doors", ["rear-driver", "rear-passenger"], -5000], ["Driver door only", ["front-driver"], -8000]],
  },
};
const DEMO_NOTE = "DEMO: placeholder shape, not measured on a real vehicle.";

/** Vehicles, locations, demo products and templates, the design library and starting prices. */
export async function seedCatalog(db: Db) {
  const [tesla] = await db.insert(t.manufacturers).values({ slug: "tesla", name: "Tesla", sort: 0 }).returning();
  await db.insert(t.manufacturers).values(FUTURE_MAKES.map((name, i) => ({ slug: slugify(name), name, active: false, sort: i + 1 })));
  const locs = await db.insert(t.locations).values(LOCATIONS.map((l, sort) => ({ ...l, sort }))).returning();
  await db.insert(t.materials).values(MATERIALS.map((m, sort) => ({ ...m, sort })));
  await db.insert(t.shippingRates).values([
    { name: "Standard", detail: "USPS or UPS Ground", priceCents: 695, freeOverCents: 15000, sort: 0 },
    { name: "Expedited", detail: "UPS 2nd Day Air", priceCents: 1995, sort: 1 },
  ]);
  await db.insert(t.bundles).values([
    { name: "Matched set", description: "Frunk, B-pillar and door jamb skins in the same design", locationIds: locs.slice(0, 3).map((l) => l.id), percentOff: 15 },
    { name: "Frunk + B-pillar", description: "Frunk and B-pillar skins in the same design", locationIds: locs.slice(0, 2).map((l) => l.id), percentOff: 10 },
  ]);

  let k = 1;
  for (const [sort, m] of TESLA.entries()) {
    const [model] = await db.insert(t.models).values({ manufacturerId: tesla.id, slug: m.slug, name: m.name, intro: m.intro, sort }).returning();
    await db.insert(t.trims).values(m.trims.map((name) => ({ modelId: model.id, name })));
    const cars: { id: string; generation: string }[] = [];
    for (const [generation, from, to] of m.gens) for (let year = from; year <= to; year++) cars.push((await db.insert(t.vehicles).values({ modelId: model.id, year, generation }).returning())[0]);
    for (const l of locs.slice(0, 3)) {
      const c = COPY[l.slug];
      const [p] = await db.insert(t.products).values({
        slug: `tesla-${m.slug}-${slugify(l.singular)}`, name: `Tesla ${m.name} ${l.singular.replace("Door", "door").replace("Frunk", "frunk")}`, modelId: model.id, locationId: l.id,
        description: c.about(m.name), includes: c.includes, basePriceCents: c.price, difficulty: c.difficulty, installMinutes: c.minutes, installSteps: c.steps, published: true, isDemo: true,
      }).returning();
      await db.insert(t.productKits).values(c.kits.map(([name, pieces, priceDeltaCents], i) => ({ productId: p.id, name, pieces, priceDeltaCents, sort: i })));
      for (const [generation, from, to] of m.gens) {
        k = 0.92 + ((k * 7.13) % 0.16);
        const raw = demoTemplate(l.scene as "frunk", k);
        const code = `DEMO-${m.slug.replace("model-", "M").toUpperCase()}-${l.slug.split("-skins")[0].toUpperCase()}-${from}`;
        const [tpl] = await db.insert(t.templates).values({ productId: p.id, code, name: `${m.name} ${from}–${to}${generation ? ` ${generation}` : ""}` }).returning();
        const [v] = await db.insert(t.templateVersions).values({ templateId: tpl.id, version: 1, status: "approved", geometry: buildGeometry({ ...raw, bleedMm: 3, safeMm: 6 }), isDemo: true, notes: DEMO_NOTE, approvedAt: new Date(), approvedBy: "Demo data" }).returning();
        await db.insert(t.fitments).values(cars.filter((x) => x.generation === generation).map((x) => ({ templateVersionId: v.id, vehicleId: x.id, status: "verified" as const, note: DEMO_NOTE, verifiedAt: new Date(), verifiedBy: "Demo data" })));
      }
    }
  }

  const cols = await db.insert(t.collections).values(COLLECTIONS.map(([slug, name, description], sort) => ({ slug, name, description, sort }))).returning();
  for (const [i, [name, col, patternKey, featured, priceDeltaCents, tags, description, variants]] of DESIGNS.entries()) {
    const [d] = await db.insert(t.designs).values({ slug: slugify(name), name, description, patternKey, featured, priceDeltaCents, tags: tags.split(" "), published: true, rights: "Original artwork, drawn in code for EVSkinz", createdAt: new Date(Date.now() - i * 86400000) }).returning();
    await db.insert(t.designCollections).values({ designId: d.id, collectionId: cols.find((c) => c.slug === col)!.id });
    await db.insert(t.designVariants).values(variants.map(([vn, colors], sort) => ({ designId: d.id, name: vn, colors, sort })));
  }
}

/** Demo sign-ins for local development. Never run against a live database. */
export async function seedDemoPeople(db: Db) {
  await db.insert(t.customers).values([
    { email: "admin@demo.evskinz.test", name: "Demo Admin", role: "admin" },
    { email: "production@demo.evskinz.test", name: "Demo Production", role: "production" },
    { email: "customer@demo.evskinz.test", name: "Demo Customer" },
  ]);
}
