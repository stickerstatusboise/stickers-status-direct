import { timingSafeEqual } from "node:crypto";
import { and, eq, exists, isNotNull, isNull, lt, gt } from "drizzle-orm";
import { getDb } from "@/server/db/client";
import { cartItems, carts, rateLimits } from "@/server/db/schema";
import { sendEmail } from "@/server/email";
import { emailReady } from "@/server/env";

/** Once a day: one reminder for carts whose owner asked for it, 4 hours to 7 days after they stopped. */
export async function GET(req: Request) {
  const want = Buffer.from(`Bearer ${process.env.CRON_SECRET ?? ""}`), got = Buffer.from(req.headers.get("authorization") ?? "");
  if (!process.env.CRON_SECRET || want.length !== got.length || !timingSafeEqual(want, got)) return new Response("Unauthorized", { status: 401 });
  const db = await getDb(), h = (n: number) => new Date(Date.now() - n * 3600_000);
  await db.delete(rateLimits).where(lt(rateLimits.resetAt, new Date()));
  if (!emailReady()) return Response.json({ reminded: 0, note: "Email isn't connected" });
  const due = await db.select().from(carts).where(and(isNull(carts.convertedAt), isNull(carts.remindedAt), isNotNull(carts.email), eq(carts.remindOk, true), lt(carts.updatedAt, h(4)), gt(carts.updatedAt, h(24 * 7)), exists(db.select().from(cartItems).where(eq(cartItems.cartId, carts.id))))).limit(100);
  for (const c of due) {
    await db.update(carts).set({ remindedAt: new Date(), updatedAt: c.updatedAt }).where(eq(carts.id, c.id));
    await sendEmail(db, { to: c.email!, subject: "Your EVSkinz cart is still here", body: "You asked us to remind you. Your skins are still in your cart on the device you used.\n\nThis is the only reminder we'll send for this cart.", link: { label: "Open your cart", path: "/cart" } });
  }
  return Response.json({ reminded: due.length });
}
