"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { priceTag } from "@/lib/format";
import { Scene, type SceneKind } from "../ui/Scene";

export function QuickView({ d, products }: { d: { id: string; slug: string; name: string; description: string; variants: { id: string; name: string }[] }; products: { slug: string; name: string; cents: number; scene: SceneKind }[] }) {
  const ref = useRef<HTMLDialogElement>(null), [open, setOpen] = useState(false), [v, setV] = useState(d.variants[0]), [p, setP] = useState(0), prod = products[p];
  return <>
    <button type="button" className="link text-sm" onClick={() => { setOpen(true); ref.current?.showModal(); }}>Quick view<span className="sr-only"> of {d.name}</span></button>
    <dialog ref={ref} onClose={() => setOpen(false)} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }} aria-label={d.name} className="w-[min(56rem,calc(100vw-1.5rem))] bg-coal p-0">
      {open && <div className="grid md:grid-cols-[1.4fr_1fr]">
        <Scene kind={prod?.scene ?? "frunk"} art={`/api/art/${v.id}`} title={`${d.name} in ${v.name}, illustration`} className="aspect-[8/5] h-full w-full" />
        <div className="p-6">
          <div className="flex justify-between gap-4"><h2 className="!text-3xl">{d.name}</h2><button type="button" className="link self-start" onClick={() => ref.current?.close()}>Close</button></div>
          <p className="mt-2 text-[#d6d6d6]">{d.description}</p>
          <fieldset className="mt-4"><legend className="label">Color: {v.name}</legend><div className="flex flex-wrap gap-2">{d.variants.map((x) => <button key={x.id} type="button" aria-pressed={x.id === v.id} aria-label={x.name} onClick={() => setV(x)} className="size-12 border-2 border-transparent bg-cover aria-pressed:border-volt" style={{ backgroundImage: `url(/api/art/${x.id})` }} />)}</div></fieldset>
          {products.length > 1 && <div className="mt-4"><label className="label" htmlFor={`qv-${d.id}`}>Skin</label><select id={`qv-${d.id}`} className="field" value={p} onChange={(e) => setP(Number(e.target.value))}>{products.map((x, i) => <option key={x.slug} value={i}>{x.name}</option>)}</select></div>}
          {prod ? <><p className="mt-5 text-xl font-semibold">From {priceTag(prod.cents)}</p><Link href={`/products/${prod.slug}?design=${v.id}`} className="btn btn-volt mt-3 w-full">Choose options</Link></> : <Link href={`/designs/${d.slug}`} className="btn btn-volt mt-5 w-full">See compatible skins</Link>}
        </div>
      </div>}
    </dialog>
  </>;
}
