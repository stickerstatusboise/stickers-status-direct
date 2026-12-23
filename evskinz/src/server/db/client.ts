import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { isDev } from "../env";
import * as schema from "./schema";
import type { Db } from "./types";

/**
 * DATABASE_URL set → that Postgres (Supabase "Transaction pooler").
 * Not set, on a developer's computer → a private demo database in .data/, created and filled on first use.
 */
const g = globalThis as unknown as { evsDb?: Promise<Db> };

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) return drizzle(postgres(url, { prepare: false, max: 5 }), { schema }) as unknown as Db;
  if (!isDev()) throw new Error("DATABASE_URL is not set. Add it in your hosting provider's environment variables.");
  const { openDemoDb } = await import("./demo");
  return openDemoDb();
}
export const getDb = () => (g.evsDb ??= connect().catch((e) => { g.evsDb = undefined; throw e; }));
