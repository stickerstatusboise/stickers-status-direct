import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { devLogin, sendLogin } from "@/app/actions";
import { ActionForm, Field, Submit } from "@/components/ui/Form";
import { safeNext } from "@/server/auth/actor";
import { getViewer } from "@/server/auth/session";
import { devLoginEnabled, supabaseEnv } from "@/server/env";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const q = await searchParams, next = safeNext(q.next);
  if (await getViewer()) redirect(next);
  return <div className="wrap band max-w-xl"><h1>Sign in</h1><p className="mt-4 text-lg text-[#d6d6d6]">See your orders, approve proofs and pick up saved designs. New here? The same link creates your account.</p>
    {q.error && <p role="alert" className="mt-5 border-l-4 border-red-500 pl-3">That sign-in link expired or was already used. Send yourself a new one.</p>}
    {supabaseEnv() ? <ActionForm action={sendLogin} className="mt-8"><input type="hidden" name="next" value={next} /><Field label="Email" name="email" type="email" autoComplete="email" required /><Submit className="btn btn-volt mt-4 w-full">Email me a sign-in link</Submit></ActionForm>
      : devLoginEnabled() ? <div className="panel mt-8"><h2 className="!text-2xl">Local demo sign-in</h2><p className="hint mt-2">No sign-in service is connected, so these stand in on your own computer. They don&apos;t exist in a production build.</p><div className="mt-5 grid gap-3">{[["customer", "customer"], ["admin", "admin"], ["production", "production staff"]].map(([e, l]) => <form key={e} action={devLogin}><input type="hidden" name="next" value={next} /><input type="hidden" name="email" value={`${e}@demo.evskinz.test`} /><button className="btn btn-line w-full">Continue as demo {l}</button></form>)}</div></div>
      : <p className="panel mt-8">Accounts aren&apos;t switched on yet. You can still track an order with its number and your email.</p>}
  </div>;
}
