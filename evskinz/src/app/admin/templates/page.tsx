import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { Empty, Head } from "@/components/admin/ui";
import { requireAdmin } from "@/server/auth/session";
import { yearRange } from "@/server/catalog";
import { getDb } from "@/server/db/client";
import * as t from "@/server/db/schema";

export default async function Templates() {
  await requireAdmin("/admin/templates");
  const db = await getDb();
  const [tpls, versions, fits] = await Promise.all([db.select({ x: t.templates, p: t.products }).from(t.templates).innerJoin(t.products, eq(t.products.id, t.templates.productId)).orderBy(asc(t.templates.code)), db.select({ id: t.templateVersions.id, templateId: t.templateVersions.templateId, version: t.templateVersions.version, status: t.templateVersions.status, isDemo: t.templateVersions.isDemo }).from(t.templateVersions).orderBy(asc(t.templateVersions.version)), db.select({ v: t.fitments.templateVersionId, s: t.fitments.status, y: t.vehicles.year }).from(t.fitments).innerJoin(t.vehicles, eq(t.vehicles.id, t.fitments.vehicleId))]);
  return <><Head title="Templates">Cut shapes at real size. To add one, open its product and choose “Add template”.</Head>
    {tpls.length ? <div className="overflow-x-auto"><table className="tbl"><thead><tr>{["Code", "Product", "Version", "Fit confirmed", "To check"].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{tpls.map(({ x, p }) => { const vs = versions.filter((v) => v.templateId === x.id), last = vs.at(-1), ids = vs.filter((v) => v.status === "approved").map((v) => v.id), waiting = fits.filter((f) => f.v === last?.id && f.s === "pending").length; return <tr key={x.id}><td><Link className="link font-semibold" href={`/admin/templates/${x.id}`}>{x.code}</Link>{last?.isDemo && <span className="tag ml-2">Demo</span>}</td><td>{p.name}</td><td>{last ? `v${last.version}, ${last.status}` : "Nothing uploaded"}</td><td>{yearRange(fits.filter((f) => ids.includes(f.v) && f.s === "verified").map((f) => f.y)) || "None"}</td><td>{waiting ? `${waiting} vehicle${waiting === 1 ? "" : "s"}` : ""}</td></tr>; })}</tbody></table></div> : <Empty>No templates yet.</Empty>}</>;
}
