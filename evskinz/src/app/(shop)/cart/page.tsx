import type { Metadata } from "next";
import Link from "next/link";
import { changeQty } from "@/app/actions";
import { priceTag, money } from "@/lib/format";
import { getActor } from "@/server/auth/session";
import { loadCart } from "@/server/cart";
import { getDb } from "@/server/db/client";

export const metadata: Metadata = { title: "Cart", robots: { index: false } };
export default async function Cart({ searchParams }: { searchParams: Promise<{ added?: string }> }) {
  const { lines, priced, blocked, rate } = await loadCart(await getDb(), await getActor()), added = (await searchParams).added;
  if (!lines.length) return <div className="wrap band"><h1>Your cart is empty</h1><p className="mt-4 text-lg">Start with your vehicle, or find a design you like.</p><div className="mt-6 flex flex-wrap gap-3"><Link href="/shop" className="btn btn-volt">Shop your vehicle</Link><Link href="/designs" className="btn btn-line">Browse designs</Link></div></div>;
  return <div className="wrap py-12"><h1>Cart</h1>
    {added === "request" && <p role="status" className="mt-5 border-l-4 border-volt bg-coal p-4">We saved your design request. Check out to get it to our designers. You&apos;ll see a proof before anything prints.</p>}
    <div className="mt-8 grid gap-10 lg:grid-cols-[1.8fr_1fr]">
      <ul>{lines.map((l, n) => <li key={l.id} className="grid grid-cols-[6rem_1fr] gap-4 border-b border-edge py-6 first:pt-0 sm:grid-cols-[11rem_1fr_auto]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/api/preview/cart/${l.id}`} alt="" className="aspect-[4/3] w-full bg-coal object-contain p-2" />
        <div className="min-w-0"><h2 className="!text-xl"><Link href={`/products/${l.snapshot.productSlug}`} className="hover:text-volt">{l.snapshot.productName}</Link></h2>
          <p className="mt-1 text-[#d6d6d6]">{[l.snapshot.designName, l.snapshot.variantName].filter(Boolean).join(", ")}</p>
          <p className="hint">{l.snapshot.kitName}, {l.snapshot.materialName.toLowerCase()}</p><p className="hint">{l.snapshot.vehicle}{l.snapshot.trim ? `, ${l.snapshot.trim}` : ""}</p>{l.isDemo && <span className="tag mt-2">Demo product</span>}
          {l.problems.map((p) => <p key={p} className="mt-2 border-l-4 border-red-500 pl-3 text-red-200">{p}</p>)}
          <div className="mt-3 flex items-center gap-4">{l.kind !== "custom" && <form action={changeQty} className="flex items-center gap-2"><input type="hidden" name="id" value={l.id} /><label htmlFor={`q${l.id}`} className="hint">Qty</label><input key={l.qty} id={`q${l.id}`} name="qty" type="number" min={1} max={50} defaultValue={l.qty} className="field !min-h-10 !w-20 !py-1" /><button className="link">Update</button></form>}<form action={changeQty}><input type="hidden" name="id" value={l.id} /><input type="hidden" name="qty" value="0" /><button className="link">Remove</button></form></div></div>
        <div className="col-start-2 sm:col-start-3 sm:text-right"><p className="text-lg font-semibold">{money(priced.lines[n].lineCents)}</p>{l.qty > 1 && <p className="hint">{money(priced.lines[n].unitCents)} each</p>}{l.price.designFeeCents > 0 && <p className="hint">includes {priceTag(l.price.designFeeCents)} design work</p>}</div>
      </li>)}</ul>
      <aside className="panel self-start lg:sticky lg:top-24"><h2 className="!text-2xl">Summary</h2>
        <dl className="mt-4 grid gap-2"><div className="flex justify-between"><dt>Subtotal</dt><dd>{money(priced.subtotalCents)}</dd></div>{priced.bundles.map((b) => <div key={b.name} className="flex justify-between text-volt"><dt>{b.name}</dt><dd>−{money(b.cents)}</dd></div>)}<div className="flex justify-between"><dt>Shipping{rate ? `, ${rate.name.toLowerCase()}` : ""}</dt><dd>{priced.shippingCents ? money(priced.shippingCents) : "Free"}</dd></div><div className="mt-2 flex justify-between border-t border-edge pt-3 text-xl font-semibold"><dt>Total before tax</dt><dd>{money(priced.totalCents)}</dd></div></dl>
        {blocked ? <p className="mt-5 border-l-4 border-red-500 pl-3">Fix the items marked in red to check out.</p> : <Link href="/checkout" className="btn btn-volt mt-6 w-full">Check out</Link>}
      </aside>
    </div></div>;
}
