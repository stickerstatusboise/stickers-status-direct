import { eq, sql } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SalesChart, type Bar } from "@/components/admin/SalesChart";
import { Head, Section } from "@/components/admin/ui";
import { money } from "@/lib/format";
import { OPEN_STATUSES, staffLabel } from "@/lib/status";
import { openByStatus, salesReport } from "@/server/analytics";
import { isAdmin } from "@/server/auth/actor";
import { requireStaff } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import * as t from "@/server/db/schema";
import { authReady, emailReady, payMode } from "@/server/env";
import { storageReady } from "@/server/storage";

const RANGES = [7, 30, 90, 365];
const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ days?: string; test?: string }> }) {
  if (!isAdmin(await requireStaff())) redirect("/admin/orders");
  const q = await searchParams, days = RANGES.includes(Number(q.days)) ? Number(q.days) : 30, test = q.test === "1", db = await getDb();
  const count = async (table: typeof t.reviews | typeof t.contactMessages, w: ReturnType<typeof eq>) => (await db.select({ n: sql<number>`count(*)::int` }).from(table).where(w))[0].n;
  const [r, by, reviews, messages] = await Promise.all([salesReport(db, days, test), openByStatus(db), count(t.reviews, eq(t.reviews.status, "pending")), count(t.contactMessages, eq(t.contactMessages.handled, false))]);
  const size = days > 90 ? 7 : days > 30 ? 3 : 1, bars: Bar[] = [];
  for (let i = 0; i < r.daily.length; i += size) { const c = r.daily.slice(i, i + size); bars.push({ label: size === 1 ? fmt(c[0].date) : `${fmt(c[0].date)} to ${fmt(c[c.length - 1].date)}`, cents: c.reduce((s, x) => s + x.cents, 0) }); }
  const setup = [
    [payMode() === "live", payMode() === "test" ? "Stripe is in test mode, so no real cards are charged." : "Payments aren't connected. Add your Stripe keys to take orders."],
    [authReady() && !!process.env.NEXT_PUBLIC_SUPABASE_URL, "Customer sign-in isn't connected. Add your Supabase keys."],
    [storageReady() && !!process.env.SUPABASE_SERVICE_ROLE_KEY, "Online file storage isn't connected. Files are only kept on this computer."],
    [emailReady(), "Email isn't connected. Messages are written to the log but not sent."],
  ].filter(([ok]) => !ok).map(([, m]) => m as string);
  const href = (d: number, tst: boolean) => `/admin?days=${d}${tst ? "&test=1" : ""}`;
  const top = (title: string, rows: typeof r.models) => { const max = rows[0]?.cents || 1; return <div><h3>{title}</h3>{rows.length ? <ul className="mt-3 grid gap-3">{rows.map((x) => <li key={x.name}><div className="flex justify-between gap-3"><span>{x.name}</span><span className="tabular-nums">{money(x.cents)}</span></div><div className="mt-1 h-1.5 rounded-r-[4px] bg-volt" style={{ width: `${Math.max(1, (x.cents / max) * 100)}%` }} /></li>)}</ul> : <p className="hint mt-3">No sales in this period.</p>}</div>; };
  return <><Head title="Dashboard" />
    {setup.length > 0 && <section className="mb-8 border-l-4 border-volt bg-coal px-5 py-4"><h2 className="!text-xl">Before you can sell for real</h2><ul className="mt-2 list-disc pl-5">{setup.map((m) => <li key={m}>{m}</li>)}</ul></section>}
    <div className="flex flex-wrap gap-2">{OPEN_STATUSES.map((s) => { const n = by.find((x) => x.status === s)?.n ?? 0; return <Link key={s} href={`/admin/orders?status=${s}`} className={`bg-coal px-4 py-2.5 hover:text-volt ${n ? "" : "text-steel"}`}><strong className="mr-2 text-xl">{n}</strong>{staffLabel(s)}</Link>; })}</div>
    {(reviews > 0 || messages > 0) && <p className="mt-4 flex gap-6">{messages > 0 && <Link className="link" href="/admin/inbox">{messages} unanswered message{messages === 1 ? "" : "s"}</Link>}{reviews > 0 && <Link className="link" href="/admin/reviews">{reviews} review{reviews === 1 ? "" : "s"} to check</Link>}</p>}
    <Section title="Sales">
      <div className="mb-6 flex flex-wrap items-center gap-2">{RANGES.map((d) => <Link key={d} href={href(d, test)} aria-current={d === days ? "true" : undefined} className={`btn btn-sm ${d === days ? "btn-volt" : "btn-line"}`}>{d === 365 ? "1 year" : `${d} days`}</Link>)}<Link href={href(days, !test)} className="link ml-3">{test ? "Show real orders" : "Show test orders"}</Link></div>
      {test && <p className="mb-4 border-l-4 border-volt pl-3">These are test orders. No money changed hands.</p>}
      <dl className="mb-8 grid grid-cols-2 gap-x-8 gap-y-6 md:grid-cols-4">{[["Sales", money(r.revenue), "After discounts and refunds, before tax"], ["Orders", String(r.orders), `${r.open} still open`], ["Average order", money(r.average), ""], ["Carts that became orders", r.carts.all ? `${Math.round((r.carts.bought / r.carts.all) * 100)}%` : "–", `${r.carts.bought} of ${r.carts.all} carts`], ["Custom design sales", money(r.customCents), `${money(r.designFeeCents)} of it design fees`]].map(([l, v, h]) => <div key={l}><dt className="hint">{l}</dt><dd className="font-sans text-3xl font-semibold">{v}</dd>{h && <dd className="hint">{h}</dd>}</div>)}</dl>
      <SalesChart bars={bars} unit={size === 1 ? "day" : size === 3 ? "3 days" : "week"} />
      <div className="mt-12 grid gap-10 md:grid-cols-3">{top("Best models", r.models)}{top("Best locations", r.locations)}{top("Best designs", r.designs)}</div>
    </Section></>;
}
