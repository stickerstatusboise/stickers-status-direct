"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { isStaff } from "@/server/auth/customers";
import { getViewer } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import { orders } from "@/server/db/schema";
import { sendQueuedEmailsAfterResponse } from "@/server/email/send";
import { OrderRuleError, sendProof, type Actor } from "@/server/orders";

export interface StaffActionResult {
  ok: boolean;
  error?: string;
}

/** Staff send the uploaded proof file to the customer, who gets an email and a notification. */
export async function sendProofAction(number: string, fileId: string, message: string): Promise<StaffActionResult> {
  const viewer = await getViewer();
  if (!viewer || !isStaff(viewer)) return { ok: false, error: "Staff only. Please sign in again." };
  if (!/^[0-9a-f-]{36}$/i.test(fileId)) return { ok: false, error: "Upload the proof file first." };
  if (message.length > 2000)
    return {
      ok: false,
      error: "Please keep the message under 2,000 characters.",
    };
  const db = getDb();
  const [order] = await db.select({ id: orders.id }).from(orders).where(eq(orders.number, number));
  if (!order) return { ok: false, error: "Order not found." };
  const actor: Actor = {
    type: "staff",
    id: viewer.id,
    name: viewer.name || "Staff",
  };
  try {
    await sendProof(db, order.id, { fileId, staffMessage: message }, actor);
  } catch (e) {
    return {
      ok: false,
      error: e instanceof OrderRuleError ? e.message : "Couldn't send the proof. Try again.",
    };
  }
  sendQueuedEmailsAfterResponse();
  revalidatePath(`/admin/orders/${number}`);
  revalidatePath("/admin");
  return { ok: true };
}
