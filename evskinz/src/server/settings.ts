import { settings } from "./db/schema";
import type { Db } from "./db/types";

/** Store-wide options, editable under Admin → Settings. */
export const DEFAULT_SETTINGS = {
  customDesignFeeCents: 7500,
  customRevisionLimit: 2,
  studioFeeCents: 1500,
  contactEmail: "",
  contactPhone: "",
  shopLocation: "Boise, Idaho",
  instagram: "",
  facebook: "",
  tiktok: "",
  youtube: "",
  aiDailyLimit: 5,
  aiFreeGenerations: 3,
};
export type Settings = typeof DEFAULT_SETTINGS;

export async function getSettings(db: Db): Promise<Settings> {
  const out: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const r of await db.select().from(settings)) if (r.key in out && typeof r.value === typeof out[r.key]) out[r.key] = r.value;
  return out as Settings;
}
export async function saveSettings(db: Db, patch: Partial<Settings>) {
  for (const [key, value] of Object.entries(patch)) await db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
}
