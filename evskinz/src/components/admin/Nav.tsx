"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const GROUPS: [string, [string, string][]][] = [
  ["", [["/admin", "Dashboard"], ["/admin/orders", "Orders"], ["/admin/requests", "Design requests"], ["/admin/inbox", "Inbox"]]],
  ["Catalog", [["/admin/vehicles", "Vehicles"], ["/admin/locations", "Locations"], ["/admin/products", "Products"], ["/admin/templates", "Templates"], ["/admin/designs", "Designs"], ["/admin/collections", "Collections"]]],
  ["Store", [["/admin/pricing", "Discounts and sets"], ["/admin/shipping", "Materials and shipping"], ["/admin/reviews", "Reviews and gallery"], ["/admin/staff", "Staff"], ["/admin/settings", "Settings"]]],
];
export function Nav({ admin }: { admin: boolean }) {
  const path = usePathname();
  const groups = admin ? GROUPS : ([["", [["/admin/orders", "Orders"]]]] as typeof GROUPS);
  return <nav aria-label="Admin" className="flex gap-6 overflow-x-auto lg:block lg:overflow-visible">{groups.map(([g, links]) => <div key={g} className="flex shrink-0 items-center gap-1 lg:mb-7 lg:block">{g && <p className="hint hidden px-3 pb-1 lg:block">{g}</p>}{links.map(([h, l]) => { const on = h === "/admin" ? path === h : path.startsWith(h); return <Link key={h} href={h} aria-current={on ? "page" : undefined} className={`block whitespace-nowrap px-3 py-2 ${on ? "bg-volt font-semibold text-jet" : "hover:text-volt"}`}>{l}</Link>; })}</div>)}</nav>;
}
