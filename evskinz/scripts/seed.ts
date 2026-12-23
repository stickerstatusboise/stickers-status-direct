/**
 * npm run db:seed: loads the starting catalog (vehicles, locations, demo products and templates, designs) into DATABASE_URL.
 * Does nothing if the database already has vehicles in it.
 */
import { seedCatalog } from "../src/server/db/seed";
import * as t from "../src/server/db/schema";
import { run, withDb } from "./connect";

run(async () => {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local and fill it in.");
  await withDb(process.env.DATABASE_URL, async (db) => {
    if ((await db.select().from(t.manufacturers).limit(1)).length) return console.log("[db] There's already a catalog here. Nothing changed.");
    await db.transaction(async (tx) => seedCatalog(tx as unknown as typeof db));
    console.log("[db] Starting catalog loaded. The products are demonstrations until you replace their templates.");
  });
});
