import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { Empty, Head } from "@/components/admin/ui";
import { dayTime, money, vehicleLabel } from "@/lib/format";
import { staffLabel } from "@/lib/status";
import { requireAdmin } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import * as t from "@/server/db/schema";

export default async function Requests() {
  await requireAdmin("/admin/requests");
  const rows = await (await getDb()).select({ r: t.designRequests, p: t.products.name, y: t.vehicles, m: t.models.name, k: t.manufacturers.name, o: t.orders }).from(t.designRequests).innerJoin(t.products, eq(t.products.id, t.designRequests.productId)).innerJoin(t.vehicles, eq(t.vehicles.id, t.designRequests.vehicleId)).innerJoin(t.models, eq(t.models.id, t.vehicles.modelId)).innerJoin(t.manufacturers, eq(t.manufacturers.id, t.models.manufacturerId)).leftJoin(t.orders, eq(t.orders.id, t.designRequests.orderId)).orderBy(desc(t.designRequests.createdAt)).limit(200);
  return <><Head title="Design requests">Work starts once a request is paid. Unpaid ones are still sitting in a customer&apos;s cart.</Head>
    {rows.length ? <ul className="grid gap-4">{rows.map(({ r, p, y, m, k, o }) => <li key={r.id} className="panel"><div className="flex flex-wrap items-baseline justify-between gap-3"><h2 className="!text-xl">DR-{r.seq}, {p}</h2>{o ? <Link className="link" href={`/admin/orders/${o.number}`}>{o.number}: {staffLabel(o.status)}</Link> : <span className="tag">{r.status === "closed" ? "Closed" : "Not paid"}</span>}</div><p className="hint mt-1">{r.name}, <a className="link" href={`mailto:${r.email}`}>{r.email}</a>. {vehicleLabel({ year: y.year, generation: y.generation, make: k, model: m })}. {money(r.feeCents)} fee, {r.revisionLimit} revisions. {dayTime(r.createdAt)}</p><p className="mt-3 max-w-3xl whitespace-pre-line">{r.brief.description}</p>{r.fileIds.length > 0 && <p className="mt-3">{r.fileIds.map((f, i) => <a key={f} className="link mr-4" href={`/api/files/${f}?original=1`}>File {i + 1}</a>)}</p>}</li>)}</ul> : <Empty>No design requests yet.</Empty>}</>;
}
