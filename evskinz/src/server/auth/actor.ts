import { and, eq, isNull } from "drizzle-orm";
import { cartItems, carts, customers, designRequests, files, studioDesigns, type Customer } from "../db/schema";
import type { Db } from "../db/types";

/** Who is making this request: a signed-in customer, a guest browser (secret cookie, stored hashed), or neither. */
export interface Actor { customer: Customer | null; guestHash: string | null }

export const isStaff = (c: Pick<Customer, "role"> | null | undefined) => c?.role === "admin" || c?.role === "production";
export const isAdmin = (c: Pick<Customer, "role"> | null | undefined) => c?.role === "admin";
export const safeNext = (n: unknown, d = "/account") => (typeof n === "string" && /^\/(?![/\\])/.test(n) ? n : d);

/** Find or create the customer for a verified Supabase sign-in. Past guest orders are matched by email. */
export async function linkCustomer(db: Db, u: { id: string; email: string }): Promise<Customer> {
  const email = u.email.trim().toLowerCase();
  const [byAuth] = await db.select().from(customers).where(eq(customers.authUserId, u.id));
  if (byAuth) return byAuth;
  const role = process.env.ADMIN_EMAIL && process.env.ADMIN_EMAIL.trim().toLowerCase() === email ? ({ role: "admin" } as const) : {};
  const [c] = await db.insert(customers).values({ email, authUserId: u.id, name: "", ...role }).onConflictDoUpdate({ target: customers.email, set: { authUserId: u.id, ...role } }).returning();
  return c;
}

/** On sign-in, move what this browser made as a guest into the account. */
export async function claimGuestWork(db: Db, customerId: string, guestHash: string | null) {
  if (!guestHash) return;
  await db.transaction(async (tx) => {
    for (const t of [files, studioDesigns, designRequests]) await tx.update(t).set({ customerId, guestHash: null }).where(and(eq(t.guestHash, guestHash), isNull(t.customerId)));
    const [guest] = await tx.select().from(carts).where(and(eq(carts.guestHash, guestHash), isNull(carts.convertedAt)));
    if (!guest) return;
    const [mine] = await tx.select().from(carts).where(and(eq(carts.customerId, customerId), isNull(carts.convertedAt)));
    if (mine && mine.id !== guest.id) {
      await tx.update(cartItems).set({ cartId: mine.id }).where(eq(cartItems.cartId, guest.id));
      await tx.delete(carts).where(eq(carts.id, guest.id));
    } else await tx.update(carts).set({ customerId, guestHash: null }).where(eq(carts.id, guest.id));
  });
}
