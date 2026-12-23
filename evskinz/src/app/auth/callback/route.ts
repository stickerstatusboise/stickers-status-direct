import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { claimGuestWork, linkCustomer, safeNext } from "@/server/auth/actor";
import { getActor, origin, supabaseServer } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import { supabaseEnv } from "@/server/env";

/** Where the sign-in email link lands */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams, base = await origin(), next = safeNext(q.get("next"));
  if (!supabaseEnv()) return NextResponse.redirect(new URL("/login", base));
  const { guestHash } = await getActor();
  const sb = await supabaseServer(), code = q.get("code"), token_hash = q.get("token_hash"), type = q.get("type") as EmailOtpType | null;
  const { data, error } = code ? await sb.auth.exchangeCodeForSession(code) : token_hash && type ? await sb.auth.verifyOtp({ token_hash, type }) : { data: { user: null }, error: true };
  if (error || !data.user?.email) return NextResponse.redirect(new URL(`/login?error=link&next=${encodeURIComponent(next)}`, base));
  const db = await getDb(), c = await linkCustomer(db, { id: data.user.id, email: data.user.email });
  await claimGuestWork(db, c.id, guestHash);
  return NextResponse.redirect(new URL(next, base));
}
