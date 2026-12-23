/**
 * Phase 3: AI artwork. The rules (limits, moderation, credits, cost tracking) live here; the image service plugs in as a
 * `AiProvider`. No provider is connected, so `aiProvider()` returns null and the site never shows the feature.
 * To launch: implement AiProvider in its own server file, return it below when its key is set, then build the customer page.
 */
import { and, eq, gte, ne, sql } from "drizzle-orm";
import { aiCredits, aiGenerations, type Customer } from "../db/schema";
import type { Db } from "../db/types";
import { UserError } from "../errors";
import type { Settings } from "../settings";

export interface AiProvider {
  /** Reject prompts and pictures that break the content rules */
  moderate(prompt: string): Promise<{ ok: boolean; reason?: string }>;
  /** Returns saved file ids (purpose "customer_art") and what the call cost us */
  generate(prompt: string, o: { count: number; customer: Customer }): Promise<{ fileIds: string[]; costCents: number }>;
}
export const aiProvider = (): AiProvider | null => null;

export async function generateArtwork(db: Db, provider: AiProvider, customer: Customer, rawPrompt: string, s: Pick<Settings, "aiDailyLimit" | "aiFreeGenerations">) {
  const prompt = rawPrompt.trim().slice(0, 1000);
  if (prompt.length < 5) throw new UserError("Describe the design you want.");
  const mine = and(eq(aiGenerations.customerId, customer.id), ne(aiGenerations.status, "failed"));
  const count = async (since?: Date) => (await db.select({ n: sql<number>`count(*)::int` }).from(aiGenerations).where(since ? and(mine, gte(aiGenerations.createdAt, since)) : mine))[0].n;
  if ((await count(new Date(Date.now() - 86400_000))) >= s.aiDailyLimit) throw new UserError("You've reached today's limit. Try again tomorrow.");
  const ok = await provider.moderate(prompt);
  if (!ok.ok) {
    await db.insert(aiGenerations).values({ customerId: customer.id, prompt, status: "blocked" });
    throw new UserError(ok.reason ?? "We can't create that design. Please try a different idea.");
  }
  const usedCredit = (await count()) >= s.aiFreeGenerations;
  if (usedCredit) {
    const [c] = await db.update(aiCredits).set({ balance: sql`${aiCredits.balance} - 1` }).where(and(eq(aiCredits.customerId, customer.id), sql`${aiCredits.balance} > 0`)).returning();
    if (!c) throw new UserError("You've used your free designs. Buy credits to make more.");
  }
  try {
    const r = await provider.generate(prompt, { count: 3, customer });
    return (await db.insert(aiGenerations).values({ customerId: customer.id, prompt, status: "done", fileIds: r.fileIds, costCents: r.costCents, usedCredit }).returning())[0];
  } catch (e) {
    console.error("[ai]", e);
    if (usedCredit) await db.update(aiCredits).set({ balance: sql`${aiCredits.balance} + 1` }).where(eq(aiCredits.customerId, customer.id));
    await db.insert(aiGenerations).values({ customerId: customer.id, prompt, status: "failed" });
    throw new UserError("The design generator had a problem. You weren't charged.");
  }
}
