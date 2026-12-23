import Link from "next/link";
import { Nav } from "@/components/admin/Nav";
import { Logo } from "@/components/site/Logo";
import { isAdmin } from "@/server/auth/actor";
import { requireStaff } from "@/server/auth/session";

export const metadata = { title: "Admin", robots: { index: false, follow: false } };
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const me = await requireStaff();
  return <div className="min-h-screen lg:grid lg:grid-cols-[15rem_1fr]">
    <aside className="border-b border-edge bg-pit px-4 py-4 lg:border-b-0 lg:border-r lg:py-6"><div className="mb-4 flex items-center justify-between lg:mb-8 lg:block lg:px-3"><Link href="/admin" aria-label="Admin home"><Logo className="text-2xl" /></Link><div className="flex items-baseline gap-5 lg:mt-3"><Link href="/" className="link text-sm">View shop</Link><form action="/auth/signout" method="post" className="text-sm"><button className="link">Sign out</button></form></div></div><Nav admin={isAdmin(me)} /></aside>
    <main id="main" className="min-w-0 px-4 py-8 lg:px-10">{children}</main></div>;
}
