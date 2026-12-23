"use client";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { addItem } from "@/app/actions";
import { unitPrice } from "@/lib/pricing";
import { priceTag } from "@/lib/format";
import type { SelectorData } from "@/server/catalog";
import { track } from "../site/Analytics";
import { VehicleSelector } from "../site/VehicleSelector";
import { Scene, type SceneKind } from "../ui/Scene";
import { BeforeAfter } from "./BeforeAfter";

export interface BuyerProps {
  product: { id: string; slug: string; name: string; base: number; scene: SceneKind; allowPremade: boolean; allowCustom: boolean; allowStudio: boolean };
  kits: { id: string; name: string; delta: number }[];
  materials: { id: string; name: string; finish: string; description: string; delta: number }[];
  designs: { id: string; name: string; collection: string; text: string; delta: number; variants: { id: string; name: string }[] }[];
  /** null: no vehicle picked. fit null: picked, but not confirmed for this product. */
  vehicle: { id: string; trimId: string | null; modelId: string; label: string } | null;
  fit: { templateVersionId: string } | null;
  selector: SelectorData;
  photos: { id: string; kind: string; alt: string }[];
  startVariant?: string;
  fees: { custom: number; studio: number; revisions: number };
}

export function ProductBuyer(p: BuyerProps) {
  const all = useMemo(() => p.designs.flatMap((d) => d.variants.map((v) => ({ d, v }))), [p.designs]);
  const [variant, setVariant] = useState(p.startVariant && all.some((x) => x.v.id === p.startVariant) ? p.startVariant : (all[0]?.v.id ?? ""));
  const [mode, setMode] = useState<"premade" | "custom" | "studio">(p.product.allowPremade && all.length ? "premade" : p.product.allowCustom ? "custom" : "studio");
  const [kit, setKit] = useState(p.kits[0]?.id ?? ""), [mat, setMat] = useState(p.materials[0]?.id ?? ""), [qty, setQty] = useState(1), [q, setQ] = useState("");
  const [view, setView] = useState("installed"), [msg, setMsg] = useState<{ ok?: string; error?: string }>({}), [pending, start] = useTransition();
  const cur = all.find((x) => x.v.id === variant), k = p.kits.find((x) => x.id === kit), m = p.materials.find((x) => x.id === mat);
  const cents = unitPrice({ basePriceCents: p.product.base, kitDeltaCents: k?.delta ?? 0, materialDeltaCents: m?.delta ?? 0, designDeltaCents: mode === "premade" ? (cur?.d.delta ?? 0) : mode === "studio" ? p.fees.studio : 0 });
  const total = cents * qty + (mode === "custom" ? p.fees.custom : 0);
  const shown = p.designs.filter((d) => q.toLowerCase().split(/\s+/).every((w) => d.text.includes(w)));
  const before = p.photos.find((x) => x.kind === "before"), after = p.photos.find((x) => x.kind === "after"), others = p.photos.filter((x) => x.kind !== "before" && x.kind !== "after");
  const tabs = [["installed", "Installed"], ...(p.fit ? [["flat", "Cut shape"]] : []), ["compare", "Before and after"], ...others.map((x, i) => [x.id, `Photo ${i + 1}`])];
  const art = `/api/art/${variant}`;
  /* eslint-disable @next/next/no-img-element */
  return (
    <div className="grid gap-10 lg:grid-cols-[1.35fr_1fr]">
      <div className="lg:sticky lg:top-24 lg:self-start">
        {view === "compare" ? <BeforeAfter kind={p.product.scene} art={art} before={before?.id} after={after?.id} />
          : <div className="aspect-[8/5] bg-coal">{view === "flat" && p.fit ? <img src={`/api/preview/variant/${variant}?t=${p.fit.templateVersionId}`} alt={`${cur?.d.name} trimmed to your vehicle's template`} className="size-full object-contain p-4" />
            : view === "installed" ? <Scene kind={p.product.scene} art={variant ? art : undefined} title={`${p.product.name} in ${cur?.d.name ?? "plain"} (illustration)`} className="size-full" />
            : <img src={`/api/files/${view}`} alt={others.find((x) => x.id === view)?.alt ?? ""} className="size-full object-cover" />}</div>}
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Views">{tabs.map(([id, l]) => <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)} className="border border-edge px-3 py-2 text-[0.95rem] hover:border-volt aria-pressed:bg-volt aria-pressed:text-jet">{l}</button>)}</div>
        {view === "installed" && <p className="hint mt-2">Illustration. The exact cut shape depends on your vehicle.</p>}
      </div>

      <div className="grid gap-8 self-start">
        <section aria-label="Fit" className={`border-l-4 p-4 ${p.fit ? "border-volt bg-coal" : "border-[#777] bg-coal"}`}>
          {p.fit && p.vehicle ? <p><strong>Confirmed fit:</strong> {p.vehicle.label}. <a className="link" href="#fits">Not yours?</a></p>
            : <><p className="mb-4 font-semibold">{p.vehicle ? `We haven't confirmed this skin for the ${p.vehicle.label}. Pick a different vehicle, or your exact trim.` : "Pick your vehicle to check the fit."}</p><VehicleSelector data={p.selector} current={p.vehicle} stacked button="Check fit" /></>}
        </section>

        <fieldset><legend className="label !text-lg">Choose how you want your design</legend>
          <div className="grid gap-2">{([["premade", "Pick from the library", "Included", p.product.allowPremade], ["custom", "Have our team design it", `+${priceTag(p.fees.custom)} once`, p.product.allowCustom], ["studio", "Build it yourself", p.fees.studio ? `+${priceTag(p.fees.studio)}` : "Included", p.product.allowStudio]] as const).filter((x) => x[3]).map(([id, l, c]) => (
            <label key={id} className="flex cursor-pointer items-center gap-3 border border-edge p-3.5 hover:border-steel has-checked:border-volt has-checked:bg-coal"><input type="radio" name="mode" checked={mode === id} onChange={() => setMode(id)} /><span className="flex-1 font-semibold">{l}</span><span className="hint">{c}</span></label>))}</div>
        </fieldset>

        {mode === "premade" && <section aria-label="Library">
          <label htmlFor="dq" className="label">Design: {cur ? `${cur.d.name}, ${cur.v.name}` : "none"}</label>
          <input id="dq" type="search" className="field" placeholder="Search designs" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="mt-3 grid max-h-80 grid-cols-4 gap-2 overflow-y-auto sm:grid-cols-5">{shown.map((d) => { const v = d.variants.find((x) => x.id === variant) ?? d.variants[0]; return <button key={d.id} type="button" aria-pressed={d === cur?.d} title={d.name} aria-label={d.name} onClick={() => { setVariant(v.id); if (view === "compare") setView("installed"); }} className="border-2 border-transparent aria-pressed:border-volt"><img src={`/api/art/${v.id}`} alt="" loading="lazy" className="aspect-square w-full object-cover" /></button>; })}</div>
          {!shown.length && <p className="hint mt-2">No designs match that search.</p>}
          {cur && cur.d.variants.length > 1 && <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Color"><span className="hint">Color</span>{cur.d.variants.map((v) => <button key={v.id} type="button" aria-pressed={v.id === variant} onClick={() => setVariant(v.id)} className="flex items-center gap-2 border border-edge py-1 pl-1 pr-3 hover:border-steel aria-pressed:border-volt"><img src={`/api/art/${v.id}`} alt="" className="size-8 object-cover" />{v.name}</button>)}</div>}
        </section>}
        {mode === "custom" && <p className="text-[#d6d6d6]">Tell us your idea and upload any references. A designer makes the artwork, you review a proof in your account, and {p.fees.revisions} rounds of changes are included. Nothing prints until you approve it.</p>}
        {mode === "studio" && <p className="text-[#d6d6d6]">Open your vehicle&apos;s real template in the browser. Add photos, logos, text and patterns, then see the finished skin before you order.</p>}

        {mode !== "studio" && <>
          {p.kits.length > 1 && <fieldset><legend className="label">What&apos;s covered</legend><div className="grid gap-2">{p.kits.map((x) => <label key={x.id} className="flex cursor-pointer items-center gap-3 border border-edge p-3 has-checked:border-volt"><input type="radio" name="kit" checked={kit === x.id} onChange={() => setKit(x.id)} /><span className="flex-1">{x.name}</span><span>{priceTag(p.product.base + x.delta)}</span></label>)}</div></fieldset>}
          <fieldset><legend className="label">Finish</legend><div className="grid gap-2 sm:grid-cols-2">{p.materials.map((x) => <label key={x.id} className="flex cursor-pointer gap-3 border border-edge p-3 has-checked:border-volt"><input type="radio" name="mat" checked={mat === x.id} onChange={() => setMat(x.id)} className="mt-1" /><span><span className="font-semibold">{x.name}{x.delta ? ` (+${priceTag(x.delta)})` : ""}</span><span className="hint block">{x.description}</span></span></label>)}</div></fieldset>
        </>}

        <div className="border-t border-edge pt-6">
          {mode === "premade" ? <>
            <div className="flex items-end gap-4"><div><label className="label" htmlFor="qty">Quantity</label><input id="qty" type="number" min={1} max={50} value={qty} onChange={(e) => setQty(Math.max(1, Math.min(50, Math.floor(Number(e.target.value)) || 1)))} className="field !w-24" /></div><p className="ml-auto text-right font-display text-5xl font-extrabold leading-none" aria-live="polite">{priceTag(total)}</p></div>
            <button type="button" className="btn btn-volt mt-5 w-full" disabled={!p.fit || !variant || pending} onClick={() => start(async () => { const r = await addItem({ kind: "premade", productId: p.product.id, kitId: kit, vehicleId: p.vehicle!.id, trimId: p.vehicle!.trimId, materialId: mat, qty, variantId: variant }); setMsg(r); if (r.ok) track("add_to_cart", { value: total / 100 }); })}>{pending ? "Adding…" : p.fit ? "Add to cart" : "Pick your vehicle first"}</button>
          </> : <>
            <p className="font-display text-5xl font-extrabold leading-none">{mode === "custom" ? priceTag(cents + p.fees.custom) : `From ${priceTag(Math.min(...p.kits.map((x) => x.delta)) + p.product.base + p.fees.studio)}`}</p>
            {p.fit ? <Link className="btn btn-volt mt-5 w-full" href={mode === "custom" ? `/custom?product=${p.product.slug}&kit=${kit}&material=${mat}` : `/studio/${p.product.slug}`}>{mode === "custom" ? "Describe your design" : "Open the studio"}</Link> : <button className="btn btn-volt mt-5 w-full" disabled>Pick your vehicle first</button>}
          </>}
          <div aria-live="polite">{msg.error && <p className="mt-3 border-l-4 border-red-500 pl-3 text-red-200">{msg.error}</p>}{msg.ok && <p className="mt-3 border-l-4 border-volt pl-3">{msg.ok} <Link href="/cart" className="link">View cart</Link></p>}</div>
        </div>
      </div>
    </div>
  );
}
