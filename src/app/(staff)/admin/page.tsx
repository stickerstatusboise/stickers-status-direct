import type { Metadata } from "next";
import Link from "next/link";
import { OrderItemSticker } from "@/components/order/ItemSticker";
import { StatusPill } from "@/components/order/StatusPill";
import { getProduct, getMaterial, getShape } from "@/lib/catalog";
import { inch } from "@/lib/config";
import { fmtDate, fmtDT, fmtQty, money, money0 } from "@/lib/format";
import { STATUS, type OrderStatus } from "@/lib/status";
import { listAdminOrders, type AdminOrderRow } from "@/server/admin";
import { requireStaff } from "@/server/auth/session";
import { getDb } from "@/server/db/client";

export const metadata: Metadata = { title: "Admin" };

const GROUPS: OrderStatus[] = [
  "received",
  "review",
  "proof_ready",
  "changes_requested",
  "approved",
  "production",
  "qc",
  "ready_to_ship",
  "shipped",
  "delivered",
  "cancelled",
];
/** Groups that need the shop to act: their counts show in red. */
const HOT: OrderStatus[] = ["received", "changes_requested"];

/** Revenue in the last 7 days and orders placed today (Boise time). */
function summarize(all: AdminOrderRow[], now = new Date()) {
  const weekAgo = now.getTime() - 7 * 864e5;
  const rev7 = all.filter((r) => r.order.createdAt.getTime() > weekAgo && r.order.status !== "cancelled").reduce((s, r) => s + r.order.totalCents, 0);
  const today = fmtDate(now);
  return {
    rev7,
    placedToday: all.filter((r) => fmtDate(r.order.createdAt) === today).length,
  };
}

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  await requireStaff("/admin");
  const sp = await searchParams;
  const group = typeof sp.status === "string" && sp.status in STATUS ? (sp.status as OrderStatus) : "all";
  const all = await listAdminOrders(getDb());
  const count = (s: OrderStatus) => all.filter((r) => r.order.status === s).length;
  const list = group === "all" ? all : all.filter((r) => r.order.status === group);
  const { rev7, placedToday } = summarize(all);

  return (
    <div className="adm">
      <div className="adm-top">
        <div className="wrap">
          <span className="ttl">
            SSD <i>Admin</i>
          </span>
          <span className="small" style={{ color: "#bdb4b4" }}>
            Order management
          </span>
        </div>
      </div>
      <div className="adm-body">
        <nav className="adm-side" aria-label="Order status">
          <h4>ORDERS</h4>
          <Link href="/admin" aria-current={group === "all"} className="adm-link">
            <span>All orders</span>
            <span className="c">{all.length}</span>
          </Link>
          <h4>BY STATUS</h4>
          {GROUPS.map((s) => (
            <Link key={s} href={`/admin?status=${s}`} aria-current={group === s} className="adm-link">
              <span>{s === "received" ? "New Orders" : STATUS[s].admin}</span>
              <span className={`c ${HOT.includes(s) && count(s) ? "hot" : ""}`}>{count(s)}</span>
            </Link>
          ))}
        </nav>
        <main className="adm-main">
          <div className="kpis">
            <div className={`kpi ${count("received") ? "hot" : ""}`}>
              <span>New orders</span>
              <b>{count("received")}</b>
            </div>
            <div className="kpi">
              <span>Awaiting customer</span>
              <b>{count("proof_ready")}</b>
            </div>
            <div className="kpi">
              <span>On the floor</span>
              <b>{count("approved") + count("production") + count("qc")}</b>
            </div>
            <div className="kpi">
              <span>Revenue · 7 days</span>
              <b>{money0(rev7)}</b>
            </div>
          </div>
          <div className="row" style={{ marginBottom: 12 }}>
            <h2 style={{ fontSize: 30 }}>{group === "all" ? "All orders" : STATUS[group].admin}</h2>
            <span className="muted small">
              {list.length} order{list.length === 1 ? "" : "s"} · {placedToday} placed today
            </span>
          </div>
          <div className="tbl-wrap">
            <table className="tbl tbl-orders">
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Customer</th>
                  <th>Product</th>
                  <th>Qty</th>
                  <th>Total</th>
                  <th>Artwork</th>
                  <th>Status</th>
                  <th>Ordered</th>
                </tr>
              </thead>
              <tbody>
                {list.map(({ order: o, first: it, itemCount, art }) => (
                  <tr key={o.id}>
                    <td className="oid">
                      <Link className="rowlink" href={`/admin/orders/${o.number}`}>
                        {o.number}
                      </Link>
                    </td>
                    <td>
                      <b>{o.name}</b>
                      <br />
                      <span className="small muted">{o.company || o.email}</span>
                    </td>
                    <td>
                      {it ? (
                        <>
                          {getProduct(it.productId).name}
                          {itemCount > 1 ? ` +${itemCount - 1} more` : ""}
                          <br />
                          <span className="small muted">
                            {getShape(it.shape).name} · {inch(it.widthIn)} × {inch(it.heightIn)} · {getMaterial(it.material).name}
                            {it.designHelp ? (
                              <>
                                {" · "}
                                <b style={{ color: "var(--red-ink)" }}>Design help</b>
                              </>
                            ) : null}
                          </span>
                        </>
                      ) : null}
                    </td>
                    <td className="num">{it ? fmtQty(it.qty) : ""}</td>
                    <td className="num">{money(o.totalCents)}</td>
                    <td>{it ? <span className="th-art">{<OrderItemSticker item={it} art={art} />}</span> : null}</td>
                    <td>
                      <StatusPill status={o.status} who="admin" />
                    </td>
                    <td className="small num">{fmtDT(o.createdAt)}</td>
                  </tr>
                ))}
                {!list.length ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="muted"
                      style={{
                        padding: 30,
                        textAlign: "center",
                        cursor: "default",
                      }}
                    >
                      No orders here.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
          <p className="small muted" style={{ marginTop: 12 }}>
            Click an order number to open it, send proofs and see the customer&apos;s notes.
          </p>
        </main>
      </div>
    </div>
  );
}
