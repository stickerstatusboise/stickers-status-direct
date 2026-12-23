"use client";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { quote, startCheckout } from "@/app/actions";
import { money } from "@/lib/format";
import type { Priced } from "@/lib/pricing";
import { track } from "../site/Analytics";
import { ActionForm, Check, Field, Submit } from "../ui/Form";

interface Props { mode: "live" | "test" | "simulated"; canRemind: boolean; email: string; name: string; signedIn: boolean; priced: Priced; rates: { id: string; name: string; detail: string; cents: number; freeOver: number | null }[]; items: { id: string; name: string; vehicle: string; detail: string; qty: number; cents: number }[] }
export function CheckoutForm(p: Props) {
  const [priced, setPriced] = useState(p.priced), [rate, setRate] = useState(p.rates[0]?.id ?? ""), [typed, setTyped] = useState(""), [code, setCode] = useState(""), [err, setErr] = useState(""), [busy, start] = useTransition();
  const refresh = (r: string, c: string) => start(async () => { const q = await quote(r, c); if (q.error) { setErr(q.error); setCode(""); const b = await quote(r, ""); if (b.priced) setPriced(b.priced); } else if (q.priced) { setErr(""); setCode(c); setPriced(q.priced); } });
  useEffect(() => { track("begin_checkout", { value: p.priced.totalCents / 100 }); }, [p.priced.totalCents]);
  const row = (l: string, v: string, hot = false) => <div className={`flex justify-between ${hot ? "text-volt" : ""}`}><dt>{l}</dt><dd>{v}</dd></div>;
  return <ActionForm action={startCheckout} className="mt-8 grid gap-10 lg:grid-cols-[1.5fr_1fr]">
    <div className="grid gap-10">
      <section><h2 className="!text-2xl">Contact</h2>{!p.signedIn && <p className="hint mt-1">Checking out as a guest. <Link href="/login?next=/checkout" className="link">Sign in</Link> to keep your designs and proofs in one place.</p>}<div className="mt-4 grid gap-4 sm:grid-cols-2"><Field label="Full name" name="name" defaultValue={p.name} autoComplete="name" required /><Field label="Email" name="email" type="email" defaultValue={p.email} autoComplete="email" required hint="Order updates and proofs go here." /></div></section>
      <fieldset><legend className="font-display text-2xl font-extrabold uppercase">Shipping</legend><div className="mt-4 grid gap-2">{p.rates.map((r) => <label key={r.id} className="flex cursor-pointer items-center gap-3 border border-edge p-3.5 has-checked:border-volt"><input type="radio" name="rate" value={r.id} checked={rate === r.id} onChange={() => { setRate(r.id); refresh(r.id, code); }} /><span className="flex-1"><strong>{r.name}</strong><span className="hint block">{r.detail}{r.freeOver ? `. Free over ${money(r.freeOver)}.` : ""}</span></span><span>{money(r.cents)}</span></label>)}</div><p className="hint mt-2">You&apos;ll enter your address on the payment page. We ship within the United States.</p></fieldset>
      <section className="border-2 border-volt p-5"><h2 className="!text-2xl">Check the fit</h2><ul className="mt-3 grid gap-2">{p.items.map((i) => <li key={i.id}><strong>{i.vehicle}</strong><span className="hint block">{i.name}</span></li>)}</ul><div className="mt-4"><Check name="fitment" required label="This is my vehicle, and I've checked the year. Skins are cut to order." /></div></section>
    </div>
    <aside className="panel self-start lg:sticky lg:top-24"><h2 className="!text-2xl">Your order</h2>
      <ul className="mt-4">{p.items.map((i) => <li key={i.id} className="flex justify-between gap-4 border-b border-edge py-3"><span>{i.name}{i.qty > 1 ? ` × ${i.qty}` : ""}<span className="hint block">{i.detail}</span></span><span>{money(i.cents)}</span></li>)}</ul>
      <div className="mt-5"><label className="label" htmlFor="code">Discount code</label><div className="flex gap-2"><input id="code" value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); refresh(rate, typed); } }} className="field uppercase" /><button type="button" className="btn btn-line" disabled={busy} onClick={() => refresh(rate, typed)}>Apply</button></div><input type="hidden" name="code" value={code} /><p aria-live="polite" className={err ? "mt-1 text-red-300" : "mt-1 text-volt"}>{err || (code ? `${code.toUpperCase()} applied.` : "")}</p></div>
      <dl className="mt-4 grid gap-2" aria-busy={busy}>{row("Subtotal", money(priced.subtotalCents))}{priced.bundles.map((b) => <div key={b.name}>{row(b.name, `−${money(b.cents)}`, true)}</div>)}{priced.codeDiscountCents > 0 && row("Discount", `−${money(priced.codeDiscountCents)}`, true)}{row("Shipping", priced.shippingCents ? money(priced.shippingCents) : "Free")}{row("Sales tax", p.mode === "simulated" ? "Not calculated" : "On the next page, if it applies")}<div className="mt-2 flex justify-between border-t border-edge pt-3 text-xl font-semibold"><dt>Total before tax</dt><dd aria-live="polite">{money(priced.totalCents)}</dd></div></dl>
      {p.canRemind && <div className="mt-4"><Check name="remind" label="Email me once if I forget to finish" /></div>}
      <Submit className="btn btn-volt mt-5 w-full" disabled={busy}>{p.mode === "simulated" ? "Place simulated order" : "Continue to payment"}</Submit>
      <p className="hint mt-3">{p.mode === "simulated" ? "Local development: no payment service is connected, so this creates a test order without charging anyone." : p.mode === "test" ? "Test mode: use a Stripe test card. Real cards won't be charged." : "Payment is handled by Stripe. Apple Pay and Google Pay appear on supported devices. We never see your card number."}</p>
    </aside>
  </ActionForm>;
}
