"use client";
import { useState } from "react";
import { money, priceTag } from "@/lib/format";

export interface Bar { label: string; cents: number }
/** Round axis steps: 1, 2 or 5 times a power of ten */
const niceTop = (v: number) => { const raw = Math.max(v, 100) / 4, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 5, 10].find((m) => m * p >= raw)! * p; return Math.ceil(Math.max(v, 100) / s) * s; };

export function SalesChart({ bars, unit }: { bars: Bar[]; unit: string }) {
  const [at, setAt] = useState<number | null>(null);
  const max = Math.max(...bars.map((b) => b.cents)), top = niceTop(max), every = Math.ceil(bars.length / 6), b = at === null ? null : bars[at];
  return <figure>
    <div className="relative ml-16 h-56" onPointerLeave={() => setAt(null)}>
      {[0, 0.5, 1].map((f) => <div key={f} className="absolute inset-x-0 border-t border-edge" style={{ bottom: `${f * 100}%` }}><span className="absolute -left-16 w-14 -translate-y-1/2 text-right text-sm tabular-nums text-steel">{priceTag(top * f)}</span></div>)}
      <div className="absolute inset-0 flex items-stretch" role="list" aria-label={`Sales by ${unit}`}>
        {bars.map((x, i) => <div key={x.label} role="listitem" tabIndex={0} aria-label={`${x.label}: ${money(x.cents)}`} onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} className="flex min-w-0 flex-1 items-end justify-center px-px">
          <div className={`w-full max-w-6 rounded-t-[4px] ${at === i ? "bg-white" : "bg-volt"}`} style={{ height: `${(x.cents / top) * 100}%` }} />
        </div>)}
      </div>
      {b && at !== null && <div className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap bg-edge px-3 py-1.5" style={{ left: `clamp(3.5rem, ${((at + 0.5) / bars.length) * 100}%, calc(100% - 3.5rem))` }}><strong className="block">{money(b.cents)}</strong><span className="text-sm text-steel">{b.label}</span></div>}
    </div>
    <div className="ml-16 mt-2 flex text-sm text-steel" aria-hidden="true">{bars.map((x, i) => <span key={x.label} className="min-w-0 flex-1 overflow-visible whitespace-nowrap">{i % every === 0 && bars.length - i >= every / 2 ? x.label : ""}</span>)}</div>
    <details className="mt-4"><summary className="link w-fit text-sm">Show as a table</summary><div className="mt-3 max-h-72 overflow-auto"><table className="tbl"><thead><tr><th scope="col">{unit[0].toUpperCase() + unit.slice(1)}</th><th scope="col">Sales</th></tr></thead><tbody>{bars.map((x) => <tr key={x.label}><td>{x.label}</td><td className="tabular-nums">{money(x.cents)}</td></tr>)}</tbody></table></div></details>
  </figure>;
}
