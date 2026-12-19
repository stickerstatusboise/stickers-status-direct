import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SendProofForm } from "@/components/admin/SendProofForm";
import { OrderItemSticker } from "@/components/order/ItemSticker";
import { OrderItemSpecs } from "@/components/order/OrderItemSpecs";
import { ProofSheet } from "@/components/order/ProofSheet";
import { StatusPill } from "@/components/order/StatusPill";
import { Icon } from "@/components/ui/Icon";
import { getProduct, getShipping, type ArtKey } from "@/lib/catalog";
import { fmtDate, fmtDT, fmtDTfull, fmtSize, money } from "@/lib/format";
import { getAdminOrder } from "@/server/admin";
import { requireStaff } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import { proofFileView } from "@/server/proof-view";

export const metadata: Metadata = { title: "Order (staff)" };

const EMAIL_LABEL: Record<string, string> = {
  received: "Order confirmation",
  proof_ready: "Proof ready",
  production: "Approved, in production",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  staff_new_order: "Shop alert: new order",
  staff_changes_requested: "Shop alert: changes requested",
  staff_approved: "Shop alert: approved",
};

export default async function AdminOrderPage({ params }: PageProps<"/admin/orders/[number]">) {
  const { number } = await params;
  await requireStaff(`/admin/orders/${number}`);
  const d = await getAdminOrder(getDb(), number);
  if (!d) notFound();

  const { order: o, items, proofs } = d;
  const cur = proofs.at(-1);
  const approved = proofs.find((p) => p.status === "approved");
  const shown = approved ?? cur;
  const lastChange = [...proofs].reverse().find((p) => p.status === "changes_requested");
  const canSend = !approved && ["received", "review", "changes_requested"].includes(o.status);
  const shownFile = await proofFileView(shown?.file);
  const first = items[0];
  const artwork = d.files.filter((f) => f.kind !== "proof");
  const proofArt = ((shown?.file?.sampleArt as ArtKey | null) ?? d.art) || null;

  return (
    <div className="adm">
      <div className="adm-top">
        <div className="wrap">
          <Link href="/admin" className="small" style={{ color: "#bdb4b4" }}>
            ← All orders
          </Link>
          <span className="ttl">
            SSD <i>Admin</i>
          </span>
        </div>
      </div>
      <div className="adm-order">
        <div className="adm-order-hd">
          <h1>{o.number}</h1>
          <StatusPill status={o.status} who="admin" />
          <span className="spacer" />
          <Link className="btn btn-line btn-sm" href={`/account/orders/${o.number}`}>
            View as customer
          </Link>
        </div>

        {o.status === "changes_requested" && lastChange ? (
          <div className="revreq">
            <b>Customer requested changes on v{lastChange.version}:</b> “{lastChange.customerNote}”
            <br />
            <span className="small muted">{lastChange.respondedAt ? fmtDT(lastChange.respondedAt) : ""}</span>
          </div>
        ) : null}

        <div className="card">
          <h3>Status</h3>
          <p>
            <StatusPill status={o.status} who="admin" />
            {o.dueAt ? (
              <span className="small muted">
                {" "}
                · Due {fmtDate(o.dueAt)}
                {o.isRush ? " · RUSH" : ""}
                {o.approvedAt ? ` · approved ${fmtDTfull(o.approvedAt)}` : ""}
              </span>
            ) : null}
          </p>
          <p className="small muted" style={{ marginTop: 8 }}>
            Changing status by hand, shipping and tracking, and adding notes come with the full admin dashboard (step 7).
          </p>
        </div>

        <div className="grid2">
          <div className="card">
            <h3>Customer</h3>
            <dl className="kv">
              <dt>Name</dt>
              <dd>{o.name}</dd>
              {o.company ? (
                <>
                  <dt>Company</dt>
                  <dd>{o.company}</dd>
                </>
              ) : null}
              <dt>Email</dt>
              <dd>
                <a className="link" href={`mailto:${o.email}`}>
                  {o.email}
                </a>
              </dd>
              <dt>Phone</dt>
              <dd>{o.phone ? <a href={`tel:${o.phone}`}>{o.phone}</a> : "—"}</dd>
              <dt>Ship to</dt>
              <dd>
                {o.shipAddress.line1}
                {o.shipAddress.line2 ? `, ${o.shipAddress.line2}` : ""}, {o.shipAddress.city}, {o.shipAddress.state} {o.shipAddress.zip}
              </dd>
            </dl>
          </div>
          <div className="card">
            <h3>Payment</h3>
            <dl className="kv">
              <dt>Subtotal</dt>
              <dd>{money(o.subtotalCents)}</dd>
              <dt>Shipping</dt>
              <dd>
                {getShipping(o.shipMethod).name} · {o.shippingCents ? money(o.shippingCents) : "Free"}
              </dd>
              <dt>Tax</dt>
              <dd>{money(o.taxCents)}</dd>
              <dt>Total</dt>
              <dd>{money(o.totalCents)}</dd>
              <dt>Card</dt>
              <dd>
                {o.cardBrand ? `${o.cardBrand} ${o.cardLast4} · ` : ""}
                {o.paymentStatus}
              </dd>
              <dt>Ordered</dt>
              <dd>{fmtDT(o.createdAt)}</dd>
            </dl>
          </div>
        </div>

        <div className="card">
          <h3>Order details</h3>
          {items.map((it) => (
            <div key={it.id} className="citem" style={{ gridTemplateColumns: "90px minmax(0,1fr)" }}>
              <div className="art">
                <OrderItemSticker item={it} art={it === first ? d.art : null} />
              </div>
              <div>
                <b>
                  {getProduct(it.productId).name} · {money(it.priceCents)}
                </b>
                <OrderItemSpecs item={it} files={d.files} />
                {it.designNotes ? (
                  <p className="small" style={{ marginTop: 8 }}>
                    <b>Design notes:</b> {it.designNotes}
                  </p>
                ) : null}
              </div>
            </div>
          ))}
          <h3 style={{ marginTop: 14 }}>Customer artwork</h3>
          <div className="files">
            {artwork.length ? (
              artwork.map((f) => (
                <div key={f.id} className="file">
                  <span className="thumb">
                    <Icon name="file" size={22} />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div className="fname">{f.originalName}</div>
                    <div className="fmeta">
                      {f.ext.toUpperCase()} · {fmtSize(f.sizeBytes)}
                      {f.width && f.height ? ` · ${f.width}×${f.height}px` : ""}
                    </div>
                  </div>
                  <div className="acts">
                    {f.sampleArt ? (
                      <span className="small muted">Sample</span>
                    ) : (
                      <a href={`/api/files/${f.id}/download`}>
                        <Icon name="download" size={16} /> Download
                      </a>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <p className="muted small">No files. Design help order.</p>
            )}
          </div>
        </div>

        <div className="card" id="proofs">
          <h3>Proofs</h3>
          {proofs.length ? (
            <div className="pv-list" style={{ marginBottom: 14 }}>
              {[...proofs].reverse().map((p) => (
                <div key={p.id} className="pv">
                  <span className="pvn">v{p.version}</span>
                  <div style={{ flex: 1 }}>
                    <b>
                      {p.status === "approved"
                        ? "Approved by customer"
                        : p.status === "changes_requested"
                          ? "Changes requested"
                          : p.status === "superseded"
                            ? "Replaced"
                            : "Sent, awaiting customer"}
                    </b>{" "}
                    · <span className="small muted">sent {fmtDT(p.sentAt)}</span>
                    {p.file && !p.file.sampleArt ? (
                      <>
                        {" · "}
                        <a className="link small" href={`/api/files/${p.file.id}/download`}>
                          {p.file.originalName}
                        </a>
                      </>
                    ) : null}
                    {p.respondedAt ? (
                      <>
                        <br />
                        <span className="small muted mono">
                          {p.status === "approved" ? `APPROVED ${fmtDTfull(p.respondedAt)} · LOCKED` : `responded ${fmtDT(p.respondedAt)}`}
                        </span>
                      </>
                    ) : null}
                    {p.staffMessage ? (
                      <>
                        <br />
                        <span className="small muted">Message: {p.staffMessage}</span>
                      </>
                    ) : null}
                    {p.customerNote ? <q>“{p.customerNote}”</q> : null}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted small" style={{ marginBottom: 12 }}>
              No proofs sent yet.
            </p>
          )}
          {shown && first ? (
            <div style={{ marginBottom: 14 }}>
              <ProofSheet orderNumber={o.number} version={shown.version} sentAt={shown.sentAt} art={proofArt} item={first} file={shownFile} />
            </div>
          ) : null}
          {approved ? (
            <div className="approved-lock">
              <Icon name="lock" size={20} />
              <div>
                v{approved.version} is the locked production artwork
                <small>{approved.respondedAt ? fmtDTfull(approved.respondedAt) : ""}</small>
              </div>
            </div>
          ) : canSend ? (
            <SendProofForm number={o.number} version={proofs.length + 1} revising={o.status === "changes_requested"} />
          ) : o.status === "proof_ready" ? (
            <div className="note">Waiting for the customer to approve v{cur?.version} or ask for changes. They got an email and a notification.</div>
          ) : null}
        </div>

        <div className="card">
          <h3>Internal notes</h3>
          <div className="stack">
            {d.notes.length ? (
              d.notes.map((n) => (
                <div key={n.id} className="note">
                  {n.text}
                  <small>
                    {n.authorName} · {fmtDT(n.createdAt)}
                  </small>
                </div>
              ))
            ) : (
              <p className="muted small">No notes. The customer never sees these.</p>
            )}
          </div>
        </div>

        <div className="card">
          <h3>Emails</h3>
          {d.emails.length ? (
            <ol className="timeline">
              {[...d.emails].reverse().map((e) => (
                <li key={e.id}>
                  <span>
                    {EMAIL_LABEL[e.kind] ?? e.kind}{" "}
                    <span className="small muted">
                      · {e.audience === "staff" ? "to the shop" : `to ${e.toEmail}`} ·{" "}
                      {e.status === "sent"
                        ? "Sent"
                        : e.status === "pending" || e.status === "sending"
                          ? "Waiting to send"
                          : e.status === "skipped"
                            ? "Not sent"
                            : "Failed, will retry"}
                      {e.lastError && e.status !== "sent" ? ` (${e.lastError})` : ""}
                    </span>
                    <small>{fmtDT(e.sentAt ?? e.createdAt)}</small>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="muted small">No emails for this order yet.</p>
          )}
        </div>

        <div className="card">
          <h3>Activity</h3>
          <ol className="timeline">
            {[...d.allEvents].reverse().map((e) => (
              <li key={e.id}>
                <span>
                  {e.text} <span className="small muted">· {e.actorName}</span>
                  <small>{fmtDT(e.createdAt)}</small>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
