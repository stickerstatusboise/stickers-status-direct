import { mkdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "./schema";
import { seedCatalog, seedDemoPeople } from "./seed";
import type { Db } from "./types";

export async function openDemoDb(dir = process.env.DEMO_DB_DIR ?? ".data/pg"): Promise<Db> {
  mkdirSync(dir, { recursive: true });
  const db = drizzle(new PGlite(dir), { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  const out = db as unknown as Db;
  if (!(await out.select().from(schema.manufacturers).limit(1)).length) { await seedCatalog(out); await seedDemoPeople(out); }
  return out;
}
