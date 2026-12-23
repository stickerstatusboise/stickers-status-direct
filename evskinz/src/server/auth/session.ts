import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { createServerClient } from "@supabase/ssr";
import { eq } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "../db/client";
import { customers, type Customer } from "../db/schema";
import { devLoginEnabled, supabaseEnv } from "../env";
import { isAdmin, isStaff, linkCustomer, type Actor } from "./actor";

const GUEST = "evs_guest";
export const DEV_USER = "evs_dev_user";
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const secure = process.env.NODE_ENV === "production";

export async function supabaseServer() {
  const env = supabaseEnv();
  if (!env) throw new Error("Sign-in isn't set up");
  const store = await cookies();
  return createServerClient(env.url, env.key, { cookies: { getAll: () => store.getAll(), setAll: (l) => { try { l.forEach((c) => store.set(c.name, c.value, c.options)); } catch { /* server components can't set cookies; src/proxy.ts refreshes them */ } } } });
}

/** The signed-in person, or null. Checked with Supabase on every request, so a forged cookie can't pass. */
export const getViewer = cache(async (): Promise<Customer | null> => {
  const db = await getDb();
  if (devLoginEnabled()) {
    const id = (await cookies()).get(DEV_USER)?.value;
    return id && /^[0-9a-f-]{36}$/.test(id) ? ((await db.select().from(customers).where(eq(customers.id, id)))[0] ?? null) : null;
  }
  if (!supabaseEnv()) return null;
  const { data } = await (await supabaseServer()).auth.getUser();
  return data.user?.email ? linkCustomer(db, { id: data.user.id, email: data.user.email }) : null;
});

export async function getActor(): Promise<Actor> {
  const g = (await cookies()).get(GUEST)?.value;
  return { customer: await getViewer(), guestHash: g ? hash(g) : null };
}
/** Same, but gives a new visitor a guest cookie. Only for server actions and route handlers. */
export async function ensureActor(): Promise<Actor> {
  const a = await getActor();
  if (a.customer || a.guestHash) return a;
  const token = randomBytes(32).toString("base64url");
  (await cookies()).set(GUEST, token, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 60 * 60 * 24 * 90 });
  return { customer: null, guestHash: hash(token) };
}

export async function requireCustomer(next: string) { return (await getViewer()) ?? redirect(`/login?next=${encodeURIComponent(next)}`); }
/** Staff pages. Signed-in customers get a plain 404. Production staff only reach orders. */
export async function requireStaff(next = "/admin") { const c = await requireCustomer(next); if (!isStaff(c)) notFound(); return c; }
export async function requireAdmin(next = "/admin") { const c = await requireCustomer(next); if (!isAdmin(c)) notFound(); return c; }

export async function origin() {
  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  return process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || `${h.get("x-forwarded-proto") ?? (/^(localhost|127\.)/.test(host) ? "http" : "https")}://${host}`;
}
export async function clientIp() { return (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "local"; }
