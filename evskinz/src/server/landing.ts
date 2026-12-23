import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb } from "./db/client";
import { locations, manufacturers, models } from "./db/schema";

export async function findModel(make: string, model: string) {
  const [r] = await (await getDb()).select({ model: models, make: manufacturers }).from(models).innerJoin(manufacturers, eq(manufacturers.id, models.manufacturerId)).where(and(eq(manufacturers.slug, make), eq(models.slug, model), eq(models.active, true), eq(manufacturers.active, true)));
  return r ?? null;
}
export async function findLocation(slug: string) { const [l] = await (await getDb()).select().from(locations).where(eq(locations.slug, slug)); return l && l.status !== "hidden" ? l : null; }
/** The words people search with, per location */
export const SEARCH_NAME: Record<string, string> = { "frunk-skins": "frunk wraps and decals", "b-pillar-skins": "B-pillar skins and wraps", "door-jamb-skins": "door jamb stickers and skins" };
