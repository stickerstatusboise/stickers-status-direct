import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "../db/schema";
import { seedCatalog, seedDemoPeople } from "../db/seed";
import type { Db } from "../db/types";

/** A fresh in-memory Postgres with every migration and the demo catalog. */
export async function testDb(): Promise<Db> {
  const db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  await seedCatalog(db as unknown as Db);
  await seedDemoPeople(db as unknown as Db);
  return db as unknown as Db;
}
