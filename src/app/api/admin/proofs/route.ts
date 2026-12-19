import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { isStaff } from "@/server/auth/customers";
import { getViewer } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import { orders } from "@/server/db/schema";
import { storageConfigured, supabaseStorage } from "@/server/storage";
import { startProofUpload, UploadError } from "@/server/uploads";

/** Staff only: start uploading a proof file for an order. The browser then sends it to storage and calls /api/uploads/complete. */
export async function POST(request: NextRequest) {
  const viewer = await getViewer().catch(() => null);
  if (!viewer || !isStaff(viewer)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!storageConfigured()) return NextResponse.json({ error: "File storage isn't set up." }, { status: 503 });
  const body = (await request.json().catch(() => ({}))) as {
    orderNumber?: unknown;
    name?: unknown;
    size?: unknown;
  };
  const db = getDb();
  const [order] = await db
    .select()
    .from(orders)
    .where(eq(orders.number, String(body.orderNumber ?? "")));
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  try {
    const up = await startProofUpload(db, supabaseStorage(), {
      orderId: order.id,
      orderNumber: order.number,
      name: String(body.name ?? ""),
      size: Number(body.size),
      staffId: viewer.id,
    });
    return NextResponse.json(up);
  } catch (e) {
    if (e instanceof UploadError) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error("proof upload start failed", e);
    return NextResponse.json({ error: "Couldn't start the upload. Try again." }, { status: 500 });
  }
}
