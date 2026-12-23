import { eq } from "drizzle-orm";
import { addAddress, removeAddress, saveProfile } from "@/app/actions";
import { ActionForm, Field, Submit } from "@/components/ui/Form";
import { requireCustomer } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import { addresses } from "@/server/db/schema";
export default async function Details() {
  const c = await requireCustomer("/account/addresses"), rows = await (await getDb()).select().from(addresses).where(eq(addresses.customerId, c.id));
  return <div className="grid gap-12 lg:grid-cols-2"><section><h1 className="!text-4xl">Your details</h1><ActionForm action={saveProfile} className="mt-5 grid gap-4"><Field label="Name" name="name" id="pn" defaultValue={c.name} autoComplete="name" /><Field label="Phone" name="phone" type="tel" defaultValue={c.phone ?? ""} autoComplete="tel" /><Submit>Save details</Submit></ActionForm></section>
    <section><h2 className="!text-4xl">Shipping addresses</h2><p className="hint mt-2">Kept here for reference. You&apos;ll confirm the address on the payment page.</p><ul className="mt-3">{rows.map((r) => <li key={r.id} className="flex justify-between gap-4 border-b border-edge py-4"><span><strong>{r.label}</strong><br />{r.address.name}, {r.address.line1}{r.address.line2 && `, ${r.address.line2}`}, {r.address.city}, {r.address.state} {r.address.zip}</span><form action={removeAddress}><input type="hidden" name="id" value={r.id} /><button className="link">Remove</button></form></li>)}</ul>
      <ActionForm action={addAddress} className="mt-6 grid gap-4 sm:grid-cols-2" clear><Field label="Label" name="label" placeholder="Home" /><Field label="Full name" name="name" required autoComplete="name" /><Field label="Street address" name="line1" required className="sm:col-span-2" autoComplete="address-line1" /><Field label="Apartment or suite" name="line2" className="sm:col-span-2" autoComplete="address-line2" /><Field label="City" name="city" required autoComplete="address-level2" /><div className="grid grid-cols-2 gap-4"><Field label="State" name="state" maxLength={2} placeholder="ID" required autoComplete="address-level1" /><Field label="ZIP" name="zip" required autoComplete="postal-code" /></div><Submit>Add address</Submit></ActionForm></section></div>;
}
