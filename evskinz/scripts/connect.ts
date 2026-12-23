import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import * as schema from "../src/server/db/schema";
import type { Db } from "../src/server/db/types";

/** Opens DATABASE_URL, brings its tables up to date, runs `work`, closes. */
export async function withDb(url: string, work: (db: Db) => Promise<void>) {
  const client = postgres(url, { prepare: false, max: 1, onnotice: () => {} });
  try {
    const db = drizzle(client, { schema });
    await migrate(db, { migrationsFolder: "drizzle" });
    console.log("[db] Tables are up to date.");
    await work(db as unknown as Db);
  } finally { await client.end(); }
}
export const run = (main: () => Promise<void>) => main().catch((e) => { console.error("[db] Failed:", e); process.exit(1); });
