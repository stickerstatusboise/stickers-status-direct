import { NextResponse, type NextRequest } from "next/server";
import { sendQueuedEmails } from "@/server/email/send";

/** Daily safety net (vercel.json): retry emails that couldn't be sent at the time (e.g. the email service was down). Needs CRON_SECRET. */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new NextResponse("Unauthorized", { status: 401 });
  const r = await sendQueuedEmails();
  return NextResponse.json(r ?? { note: "email not configured" });
}
