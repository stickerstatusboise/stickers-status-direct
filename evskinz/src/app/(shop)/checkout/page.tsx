import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckoutForm } from "@/components/shop/CheckoutForm";
import { getActor } from "@/server/auth/session";
import { loadCart } from "@/server/cart";
import { getDb } from "@/server/db/client";
import { emailReady, payMode } from "@/server/env";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };
export default async function Checkout({ searchParams }: { searchParams: Promise<{ canceled?: string }> }) {
  const a = await getActor(), c = await loadCart(await getDb(), a), mode = payMode();
  if (!c.lines.length || c.blocked) redirect("/cart");
  return <div className="wrap py-12"><h1>Checkout</h1>
    {(await searchParams).canceled && <p role="status" className="mt-5 border-l-4 border-volt bg-coal p-4">Payment was cancelled. You weren&apos;t charged, and your cart is still here.</p>}
    {mode === "off" ? <div className="panel mt-8 max-w-2xl"><h2 className="!text-2xl">Checkout isn&apos;t open yet</h2><p className="mt-3">Payments haven&apos;t been connected to this store. Your cart is saved on this device.</p><Link href="/contact" className="btn btn-line mt-5">Contact us</Link></div>
      : <CheckoutForm mode={mode} canRemind={emailReady()} email={a.customer?.email ?? c.cart?.email ?? ""} name={a.customer?.name ?? ""} signedIn={!!a.customer} priced={c.priced} rates={c.rates.map((r) => ({ id: r.id, name: r.name, detail: r.detail, cents: r.priceCents, freeOver: r.freeOverCents }))}
        items={c.lines.map((l, i) => ({ id: l.id, name: l.snapshot.productName, vehicle: `${l.snapshot.vehicle}${l.snapshot.trim ? `, ${l.snapshot.trim}` : ""}`, detail: [l.snapshot.designName, l.snapshot.variantName, l.snapshot.kitName].filter(Boolean).join(", "), qty: l.qty, cents: c.priced.lines[i].lineCents }))} />}
  </div>;
}
