import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { DEV_USER, origin, supabaseServer } from "@/server/auth/session";
import { supabaseEnv } from "@/server/env";

export async function POST() {
  if (supabaseEnv()) await (await supabaseServer()).auth.signOut();
  (await cookies()).delete(DEV_USER);
  return NextResponse.redirect(new URL("/", await origin()), { status: 303 });
}
