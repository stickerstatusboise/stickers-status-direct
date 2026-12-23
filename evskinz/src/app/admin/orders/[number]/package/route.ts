import { isStaff } from "@/server/auth/actor";
import { getViewer } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import { friendly } from "@/server/errors";
import { orderDetail } from "@/server/orders";
import { productionPackage } from "@/server/production";
import { getStorage, streamBody } from "@/server/storage";

export const maxDuration = 120;
export async function GET(_req: Request, { params }: { params: Promise<{ number: string }> }) {
  if (!isStaff(await getViewer())) return new Response("Not found", { status: 404 });
  const db = await getDb(), d = await orderDetail(db, { number: (await params).number });
  if (!d) return new Response("Not found", { status: 404 });
  try {
    const z = await productionPackage(db, getStorage(), d);
    return new Response(streamBody(z.data), { headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${z.name}"`, "Cache-Control": "private, no-store" } });
  } catch (e) { return new Response(`Couldn't build the production files. ${friendly(e)}`, { status: 500 }); }
}
