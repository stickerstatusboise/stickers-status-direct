/**
 * Runs on Vercel before each production build (package.json "vercel-build"):
 * 1. updates the tables, so the live database always matches the code;
 * 2. creates the private storage bucket if the service key is set;
 * 3. if SEED_CATALOG=true and the database is empty, loads the starting catalog.
 * Preview deployments never touch the database. If a step fails, the build fails and the old version stays live.
 */
import { seedCatalog } from "../src/server/db/seed";
import * as t from "../src/server/db/schema";
import { ensureBucket } from "../src/server/storage";
import { run, withDb } from "./connect";

run(async () => {
  const env = process.env.VERCEL_ENV, url = process.env.DATABASE_URL;
  if (env && env !== "production") return console.log(`[db] ${env} deployment: database left alone.`);
  if (!url) return console.log("[db] DATABASE_URL not set: skipping.");
  await withDb(url, async (db) => {
    if (process.env.SEED_CATALOG === "true" && !(await db.select().from(t.manufacturers).limit(1)).length) {
      await db.transaction(async (tx) => seedCatalog(tx as unknown as typeof db));
      console.log("[db] Starting catalog loaded.");
    }
  });
  console.log((await ensureBucket()) ? "[storage] Bucket ready." : "[storage] SUPABASE_SERVICE_ROLE_KEY not set: uploads stay off.");
});
