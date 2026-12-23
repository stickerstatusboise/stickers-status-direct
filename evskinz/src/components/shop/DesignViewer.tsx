"use client";
import Link from "next/link";
import { useState } from "react";
import { priceTag } from "@/lib/format";
import { Scene, type SceneKind } from "../ui/Scene";

export function DesignViewer({ variants, scenes, products }: { variants: { id: string; name: string }[]; scenes: { kind: SceneKind; name: string }[]; products: { slug: string; name: string; cents: number; years: string }[] }) {
  const [v, setV] = useState(variants[0]), [k, setK] = useState(0);
  return <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr]">
    <div><Scene kind={scenes[k]?.kind ?? "frunk"} art={`/api/art/${v.id}`} title={`${v.name}, shown on ${scenes[k]?.name} (illustration)`} className="aspect-[8/5] w-full bg-coal" />
      <div className="mt-3 flex flex-wrap gap-2">{scenes.map((s, i) => <button key={s.kind} type="button" aria-pressed={i === k} onClick={() => setK(i)} className="border border-edge px-3 py-2 hover:border-volt aria-pressed:bg-volt aria-pressed:text-jet">{s.name}</button>)}</div></div>
    <div>
      <fieldset><legend className="label">Color: {v.name}</legend><div className="flex flex-wrap gap-2">{variants.map((x) => <button key={x.id} type="button" aria-pressed={x.id === v.id} aria-label={x.name} onClick={() => setV(x)} className="size-20 border-2 border-transparent bg-cover aria-pressed:border-volt" style={{ backgroundImage: `url(/api/art/${x.id})` }} />)}</div></fieldset>
      <h2 className="mt-8 !text-2xl">Put it on</h2>
      <ul className="mt-2">{products.map((p) => <li key={p.slug} className="border-b border-edge"><Link href={`/products/${p.slug}?design=${v.id}`} className="flex items-center justify-between gap-4 py-3 hover:text-volt"><span><span className="font-semibold">{p.name}</span><span className="hint block">Fits {p.years}</span></span><span className="shrink-0">from {priceTag(p.cents)}</span></Link></li>)}</ul>
      {!products.length && <p className="hint">No confirmed fit for your vehicle yet.</p>}
    </div>
  </div>;
}
