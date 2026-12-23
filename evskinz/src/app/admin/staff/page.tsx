import { asc, ne } from "drizzle-orm";
import { changeRole } from "@/app/admin/actions";
import { Head, Section } from "@/components/admin/ui";
import { ActionForm, Field, Submit } from "@/components/ui/Form";
import { requireAdmin } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import * as t from "@/server/db/schema";

export default async function Staff() {
  const me = await requireAdmin("/admin/staff"), rows = await (await getDb()).select().from(t.customers).where(ne(t.customers.role, "customer")).orderBy(asc(t.customers.email));
  return <><Head title="Staff">Admins can change everything. Production staff see orders only: files, proofs, notes, status and shipping, but not refunds or the catalog.</Head>
    <ul>{rows.map((c) => <li key={c.id} className="border-b border-edge py-3"><ActionForm action={changeRole} className="flex flex-wrap items-center gap-4"><span className="min-w-64 flex-1">{c.name && <strong className="block">{c.name}</strong>}{c.email}</span><input type="hidden" name="email" value={c.email} />{c.id === me.id ? <span className="hint">You, {c.role}</span> : <><select name="role" aria-label={`Access for ${c.email}`} defaultValue={c.role} className="field !w-44"><option value="admin">Admin</option><option value="production">Production</option><option value="customer">No staff access</option></select><Submit className="btn btn-line">Save</Submit></>}</ActionForm></li>)}</ul>
    <Section title="Add someone"><ActionForm action={changeRole} clear className="panel grid max-w-2xl gap-4 sm:grid-cols-2"><Field label="Email" name="email" type="email" required hint="They sign in on the normal sign-in page with this address" /><Field as="select" label="Access" name="role" defaultValue="production"><option value="production">Production</option><option value="admin">Admin</option></Field><Submit className="btn btn-volt justify-self-start">Give access</Submit></ActionForm></Section></>;
}
