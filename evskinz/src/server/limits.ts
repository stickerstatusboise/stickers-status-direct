import { sql } from "drizzle-orm";
import { rateLimits } from "./db/schema";
import type { Db } from "./db/types";
import { UserError } from "./errors";

/** Simple shared limiter in Postgres, so it works across serverless instances. */
export async function rateLimit(db: Db, key: string, max: number, minutes: number) {
  const reset = new Date(Date.now() + minutes * 60_000);
  const [r] = await db.insert(rateLimits).values({ key, count: 1, resetAt: reset }).onConflictDoUpdate({
    target: rateLimits.key,
    set: { count: sql`case when ${rateLimits.resetAt} < now() then 1 else ${rateLimits.count} + 1 end`, resetAt: sql`case when ${rateLimits.resetAt} < now() then ${reset.toISOString()}::timestamptz else ${rateLimits.resetAt} end` },
  }).returning();
  if (r.count > max) throw new UserError("Too many tries. Please wait a few minutes and try again.");
}
