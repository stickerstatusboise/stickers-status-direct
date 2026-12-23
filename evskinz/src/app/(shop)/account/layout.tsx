import Link from "next/link";
import { requireCustomer } from "@/server/auth/session";
export const metadata = { title: "Account", robots: { index: false } };
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const c = await requireCustomer("/account");
  return <div className="wrap py-10"><div className="flex flex-wrap items-center justify-between gap-4"><p className="hint">Signed in as {c.email}</p><form action="/auth/signout" method="post"><button className="link">Sign out</button></form></div>
    <nav aria-label="Account" className="mt-4 flex gap-6 overflow-x-auto border-b border-edge">{[["/account", "Orders"], ["/account/designs", "Designs"], ["/account/garage", "Vehicles"], ["/account/addresses", "Details and addresses"], ["/installation", "Installation guides"]].map(([h, l]) => <Link key={h} href={h} className="whitespace-nowrap py-3 font-semibold hover:text-volt">{l}</Link>)}</nav><div className="pt-8">{children}</div></div>;
}
