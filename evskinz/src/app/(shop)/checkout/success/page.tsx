import type { Metadata } from "next";
import Link from "next/link";
import { PurchaseEvent } from "@/components/shop/PurchaseEvent";
import { getViewer } from "@/server/auth/session";
import { fulfillCheckout } from "@/server/checkout";
import { getDb } from "@/server/db/client";
import { getPayments } from "@/server/stripe";
import { payMode } from "@/server/env";

export const metadata: Metadata = { title: "Order received", robots: { index: false } };
export default async function Success({ searchParams }: { searchParams: Promise<{ session_id?: string | string[] }> }) {
  const id = String((await searchParams).session_id ?? ""), db = await getDb();
  const o = id && payMode() !== "off" ? await fulfillCheckout(db, getPayments(db), id).catch((e) => { console.error("[success]", e); return null; }) : null;
  const viewer = await getViewer();
  if (!o) return <div className="wrap band"><h1>Confirming your payment</h1><p className="mt-4 max-w-xl text-lg">We haven&apos;t heard back from the payment service yet. If you paid, your order confirmation will arrive by email. Please don&apos;t pay twice.</p><Link href="/contact" className="btn btn-line mt-6">Contact us</Link></div>;
  return <div className="wrap band"><PurchaseEvent id={o.number} value={o.totalCents / 100} /><h1>You&apos;re charged up</h1><p className="mt-5 text-xl">Order <strong className="text-volt">{o.number}</strong> is in.{o.mode !== "live" && " This is a test order, so nothing will be made or shipped."}</p><p className="mt-2 max-w-xl text-[#d6d6d6]">Updates go to {o.email}. If your order includes a custom design, your proof will appear in your account.</p>
    <div className="mt-8 flex flex-wrap gap-3">{viewer?.id === o.customerId ? <Link href={`/account/orders/${o.number}`} className="btn btn-volt">View your order</Link> : <><Link href={`/login?next=/account/orders/${o.number}`} className="btn btn-volt">Sign in to follow your order</Link><Link href={`/track?order=${o.number}`} className="btn btn-line">Track as a guest</Link></>}</div></div>;
}
