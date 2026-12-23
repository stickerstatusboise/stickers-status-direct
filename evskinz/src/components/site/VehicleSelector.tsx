"use client";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { saveVehicle, setVehicle } from "@/app/actions";
import type { SelectorData } from "@/server/catalog";

type Current = { id: string; trimId: string | null; modelId: string } | null;

/** Manufacturer → model → year → trim. `then`: where to go after picking (omit to stay on the page). */
export function VehicleSelector({ data, current, then, stacked, button = "Show my skins", garage, onDone }: { data: SelectorData; current: Current; then?: string; stacked?: boolean; button?: string; garage?: boolean; onDone?: () => void }) {
  const id = useId(), router = useRouter(), [pending, start] = useTransition(), [error, setError] = useState<string | null>(null);
  const first = data.makes.find((m) => m.models.some((x) => x.id === current?.modelId)) ?? (data.makes.length === 1 ? data.makes[0] : undefined);
  const [make, setMake] = useState(first?.id ?? ""), [model, setModel] = useState(current?.modelId ?? ""), [vehicle, setVeh] = useState(current?.id ?? ""), [trim, setTrim] = useState(current?.trimId ?? "");
  const models = data.makes.find((m) => m.id === make)?.models ?? [], mo = models.find((m) => m.id === model);
  const sel = (n: string, label: string, value: string, set: (v: string) => void, opts: { id: string; label: string }[], empty: string, off: boolean) => (
    <div className="min-w-0 flex-1"><label className="label" htmlFor={id + n}>{label}</label>
      <select id={id + n} className="field" value={value} disabled={off} onChange={(e) => set(e.target.value)}><option value="">{empty}</option>{opts.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select></div>
  );
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!vehicle) return setError("Pick a model and year first."); setError(null); start(async () => {
      if (garage) await saveVehicle(vehicle, trim || null);
      else { const r = await setVehicle(vehicle, trim || null); if (r.error) return setError(r.error); }
      onDone?.(); if (then) router.push(then); else router.refresh();
    }); }}>
      <div className={`flex gap-4 ${stacked ? "flex-col" : "flex-col md:flex-row md:items-end"}`}>
        {sel("mk", "Manufacturer", make, (v) => { setMake(v); setModel(""); setVeh(""); setTrim(""); }, data.makes.map((m) => ({ id: m.id, label: m.name })), "Select make", false)}
        {sel("mo", "Model", model, (v) => { setModel(v); setVeh(""); setTrim(""); }, models.map((m) => ({ id: m.id, label: m.name })), "Select model", !make)}
        {sel("yr", "Year", vehicle, setVeh, (mo?.vehicles ?? []).map((v) => ({ id: v.id, label: `${v.year}${v.generation ? ` · ${v.generation}` : ""}` })), "Select year", !model)}
        {!!mo?.trims.length && sel("tr", "Trim (optional)", trim, setTrim, mo.trims.map((x) => ({ id: x.id, label: x.name })), "Any trim", !vehicle)}
        <button className="btn btn-volt md:shrink-0" disabled={pending}>{pending ? "One moment…" : button}</button>
      </div>
      {error && <p role="alert" className="mt-3 text-red-300">{error}</p>}
    </form>
  );
}
