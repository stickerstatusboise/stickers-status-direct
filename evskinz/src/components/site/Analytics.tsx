"use client";
import Script from "next/script";
import { useSyncExternalStore } from "react";

type W = Window & { gtag?: (...a: unknown[]) => void; fbq?: (...a: unknown[]) => void };
const KEY = "evs_consent", subs = new Set<() => void>();
const read = () => localStorage.getItem(KEY) ?? "ask";

/** Loads Google Analytics and Meta Pixel only when their IDs are set AND the visitor agrees. */
export function Analytics({ ga, pixel }: { ga?: string; pixel?: string }) {
  const c = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, read, () => "server");
  const set = (v: string) => { localStorage.setItem(KEY, v); subs.forEach((f) => f()); };
  const g = ga && /^G-[A-Z0-9]+$/.test(ga) ? ga : null, p = pixel && /^\d+$/.test(pixel) ? pixel : null;
  if (!g && !p) return null;
  if (c === "ask") return (
    <div role="region" aria-label="Cookies" className="fixed inset-x-0 bottom-0 z-50 border-t border-edge bg-coal"><div className="wrap flex flex-wrap items-center justify-between gap-4 py-4"><p className="max-w-2xl">We&apos;d like to use analytics cookies to see which designs people like and measure our ads.</p><div className="flex gap-3"><button className="btn btn-line btn-sm" onClick={() => set("no")}>No thanks</button><button className="btn btn-volt btn-sm" onClick={() => set("yes")}>Allow</button></div></div></div>
  );
  if (c !== "yes") return null;
  return <>
    {g && <><Script src={`https://www.googletagmanager.com/gtag/js?id=${g}`} /><Script id="ga">{`window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments)};gtag('js',new Date());gtag('config','${g}');`}</Script></>}
    {p && <Script id="fb">{`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${p}');fbq('track','PageView');`}</Script>}
  </>;
}
const FB: Record<string, string> = { add_to_cart: "AddToCart", begin_checkout: "InitiateCheckout", purchase: "Purchase" };
export function track(event: "add_to_cart" | "begin_checkout" | "purchase", data: { value: number; transaction_id?: string }) {
  const w = window as W;
  w.gtag?.("event", event, { currency: "USD", ...data });
  w.fbq?.("track", FB[event], { currency: "USD", value: data.value });
}
