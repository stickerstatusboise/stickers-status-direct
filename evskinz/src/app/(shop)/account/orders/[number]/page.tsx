import Link from "next/link";
import { notFound } from "next/navigation";
import { reorder, respondToProof, submitReview } from "@/app/actions";
import { Tracker, Tracking } from "@/components/order/Tracker";
import { ActionForm, Check, Field, Submit } from "@/components/ui/Form";
import { dayTime, money } from "@/lib/format";
import { requireCustomer } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import { orderDetail } from "@/server/orders";

export default async function OrderPage({ params }: { params: Promise<{ number: string }> }) {
  const { number } = await params, c = await requireCustomer(`/account/orders/${number}`), d = await orderDetail(await getDb(), { number });
  if (!d || d.order.customerId !== c.id) notFound();
  const o = d.order;
  return <><h1 className="!text-5xl">{o.number}</h1>{o.mode !== "live" && <p className="hint mt-2">Test order. Nothing will be made or shipped.</p>}
    <div className="panel mt-6"><Tracker status={o.status} hasCustom={d.hasCustom} hasProof={d.hasProof} /><Tracking carrier={o.carrier} number={o.trackingNumber} /></div>
    {d.items.map((i) => { const p = i.proofs[0], used = i.proofs.filter((x) => x.status === "changes_requested").length, canRevise = i.kind !== "custom" || used < i.revisionLimit; return (
      <section key={i.id} className="mt-10 grid gap-6 border-t border-edge pt-8 lg:grid-cols-[18rem_1fr]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/api/preview/order/${i.id}`} alt={`${i.snapshot.productName} artwork`} className="aspect-[4/3] w-full bg-coal object-contain p-3" />
        <div><h2 className="!text-2xl">{i.snapshot.productName}{i.qty > 1 ? ` × ${i.qty}` : ""}</h2><p className="mt-1">{[i.snapshot.designName, i.snapshot.variantName, i.snapshot.kitName, i.snapshot.materialName].filter(Boolean).join(", ")}</p><p className="hint">{i.snapshot.vehicle}{i.snapshot.trim ? `, ${i.snapshot.trim}` : ""}. Template {i.snapshot.templateCode} v{i.snapshot.templateVersion}.</p>
          {i.request && <details className="mt-3"><summary className="link w-fit">Your design request</summary><div className="mt-2 border-l-2 border-edge pl-4 text-[#d6d6d6]"><p className="whitespace-pre-line">{i.request.brief.description}</p>{i.request.brief.colors && <p>Colors: {i.request.brief.colors}</p>}{i.request.brief.text && <p>Text: {i.request.brief.text}</p>}</div></details>}
          {p && <div className={`mt-5 p-5 ${p.status === "sent" ? "border-2 border-volt" : "bg-coal"}`}><h3>Proof v{p.version}{p.status === "approved" ? ", approved" : p.status === "changes_requested" ? ", changes requested" : ""}</h3>
            {p.staffNote && <p className="mt-2 whitespace-pre-line">{p.staffNote}</p>}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <a href={`/api/files/${p.fileId}`} target="_blank" className="mt-3 block">{<img src={`/api/files/${p.fileId}`} alt={`Proof version ${p.version}. Opens full size.`} className="max-h-[32rem] w-full bg-jet object-contain" />}<span className="link mt-2 inline-block">Open the proof in a new tab</span></a>
            {p.customerNote && <p className="mt-3">You said: “{p.customerNote}”</p>}
            {p.status === "sent" && <div className="mt-6 grid gap-6 md:grid-cols-2">
              <ActionForm action={respondToProof} hideOnOk><input type="hidden" name="proofId" value={p.id} /><input type="hidden" name="answer" value="approve" /><Check name="sure" label="I've checked spelling, colors and placement. Print it like this." required /><Submit className="btn btn-volt mt-3">Approve and print</Submit></ActionForm>
              {canRevise ? <ActionForm action={respondToProof} hideOnOk><input type="hidden" name="proofId" value={p.id} /><input type="hidden" name="answer" value="changes" /><Field id={`n${p.id}`} as="textarea" label="What should we change?" name="note" required hint={i.kind === "custom" ? `${i.revisionLimit - used} of ${i.revisionLimit} revisions left.` : undefined} /><Submit className="btn btn-line mt-3">Request changes</Submit></ActionForm> : <p>You&apos;ve used your {i.revisionLimit} included revisions. <Link className="link" href="/contact?topic=Custom+design">Contact us</Link> if it still isn&apos;t right.</p>}
            </div>}</div>}
          <div className="mt-4 flex flex-wrap gap-5">{i.kind !== "custom" && <ActionForm action={reorder}><input type="hidden" name="itemId" value={i.id} /><Submit className="btn btn-line btn-sm">Order again</Submit></ActionForm>}<Link href={`/installation#${i.snapshot.locationId}`} className="link self-center">Installation guide</Link></div>
          {o.status === "delivered" && !i.reviewed && <details className="mt-5 bg-coal p-4"><summary className="font-semibold">Leave a review</summary><ActionForm action={submitReview} className="mt-4 grid gap-3" hideOnOk><input type="hidden" name="itemId" value={i.id} /><Field as="select" id={`r${i.id}`} label="Rating" name="rating" defaultValue="5">{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} out of 5</option>)}</Field><Field id={`b${i.id}`} as="textarea" label="Your review" name="body" required /><Field id={`d${i.id}`} label="Name to show" name="displayName" defaultValue={c.name.split(" ")[0]} /><Submit>Send review</Submit></ActionForm></details>}
        </div></section>); })}
    <div className="mt-12 grid gap-10 border-t border-edge pt-8 md:grid-cols-3">
      <section><h2 className="!text-xl">Ship to</h2><p className="mt-2">{o.shipTo.name}<br />{o.shipTo.line1}{o.shipTo.line2 && <><br />{o.shipTo.line2}</>}<br />{o.shipTo.city}, {o.shipTo.state} {o.shipTo.zip}</p></section>
      <section><h2 className="!text-xl">Payment</h2><dl className="mt-2">{([["Subtotal", o.subtotalCents], ["Set discount", -o.bundleDiscountCents], [`Code ${o.discountCode ?? ""}`, -o.codeDiscountCents], [`Shipping, ${o.shippingName}`, o.shippingCents], ["Tax", o.taxCents]] as const).filter(([l, v]) => v || l.startsWith("Ship")).map(([l, v]) => <div key={l} className="flex justify-between"><dt>{l}</dt><dd>{money(v)}</dd></div>)}<div className="mt-1 flex justify-between border-t border-edge pt-1 font-semibold"><dt>Total</dt><dd>{money(o.totalCents)}</dd></div>{o.refundedCents > 0 && <div className="flex justify-between text-volt"><dt>Refunded</dt><dd>{money(o.refundedCents)}</dd></div>}</dl></section>
      <section><h2 className="!text-xl">History</h2><ol className="mt-2 grid gap-2">{d.events.filter((e) => e.customerVisible).map((e) => <li key={e.id}>{e.text}<span className="hint block">{dayTime(e.createdAt)}</span></li>)}</ol></section>
    </div></>;
}
