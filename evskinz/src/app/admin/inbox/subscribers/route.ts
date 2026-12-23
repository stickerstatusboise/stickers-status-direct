import { asc, isNull } from "drizzle-orm";
import { isAdmin } from "@/server/auth/actor";
import { getViewer } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import { subscribers } from "@/server/db/schema";

// A leading =, +, - or @ would run as a formula when the file is opened in Excel
const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
export async function GET() {
  if (!isAdmin(await getViewer())) return new Response("Not found", { status: 404 });
  const rows = await (await getDb()).select().from(subscribers).where(isNull(subscribers.unsubscribedAt)).orderBy(asc(subscribers.createdAt));
  return new Response(["email,source,signed_up", ...rows.map((r) => [r.email, r.source, r.createdAt.toISOString()].map(cell).join(","))].join("\r\n"), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="evskinz-subscribers.csv"', "Cache-Control": "private, no-store" } });
}
