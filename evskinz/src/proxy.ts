import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/** Keeps the Supabase session fresh. Access checks happen in the pages and actions, never here. */
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let response = NextResponse.next({ request });
  if (!url || !key || !request.cookies.getAll().some((c) => c.name.startsWith("sb-"))) return response;
  const sb = createServerClient(url, key, { cookies: {
    getAll: () => request.cookies.getAll(),
    setAll: (l) => { l.forEach((c) => request.cookies.set(c.name, c.value)); response = NextResponse.next({ request }); l.forEach((c) => response.cookies.set(c.name, c.value, c.options)); },
  } });
  await sb.auth.getUser();
  return response;
}
export const config = { matcher: ["/((?!_next/|fonts/|api/art/|api/stripe/|.*\\.(?:svg|png|ico)$).*)"] };
