"use client";
/**
 * The design studio. The canvas is a live SVG measured in millimetres and drawn by the same code that makes the print
 * file (src/lib/art/doc.ts), so there's no separate "screen version" to drift from what's printed.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Font } from "opentype.js";
import { memo, useCallback, useEffect, useId, useMemo, useReducer, useRef, useState } from "react";
import { addItem, saveStudio } from "@/app/actions";
import { checkDoc, designLayer, FONTS, layerBox, MAX_LAYERS, renderDoc, renderLayerInner, type ArtDoc, type FontId, type FontMap, type ImageLayer, type Layer, type TextLayer } from "@/lib/art/doc";
import { cutArea, roomiest, type TemplateGeometry } from "@/lib/art/geometry";
import { priceTag } from "@/lib/format";
import { unitPrice } from "@/lib/pricing";
import { track } from "../site/Analytics";
import { Logo } from "../site/Logo";
import { Scene, type SceneKind } from "../ui/Scene";
import { uploadFile } from "../ui/upload";

interface LibItem { id: string; name: string; colors: string[]; pattern: string | null; file: { id: string; w: number; h: number } | null }
export interface StudioProps {
  product: { id: string; slug: string; name: string; scene: SceneKind; base: number }; vehicle: { id: string; trimId: string | null; label: string }; geometry: TemplateGeometry; isDemo: boolean;
  initial: ArtDoc; saved: { id: string; name: string } | null; moved: boolean; uploads: boolean; fee: number; library: LibItem[]; kits: { id: string; name: string; delta: number }[]; materials: { id: string; name: string; delta: number }[];
}
interface Hist { past: ArtDoc[]; now: ArtDoc; next: ArtDoc[]; live: boolean }
type Act = { t: "set"; d: ArtDoc } | { t: "live"; d: ArtDoc } | { t: "end" } | { t: "undo" } | { t: "redo" };
/** "live" changes (dragging, sliders) share one undo step until "end" */
function hist(s: Hist, a: Act): Hist {
  if (a.t === "set") return { past: [...s.past.slice(-79), s.now], now: a.d, next: [], live: false };
  if (a.t === "live") return s.live ? { ...s, now: a.d } : { past: [...s.past.slice(-79), s.now], now: a.d, next: [], live: true };
  if (a.t === "end") return s.live ? { ...s, live: false } : s;
  if (a.t === "undo") return s.past.length ? { past: s.past.slice(0, -1), now: s.past.at(-1)!, next: [s.now, ...s.next], live: false } : s;
  return s.next.length ? { past: [...s.past, s.now], now: s.next[0], next: s.next.slice(1), live: false } : s;
}
const href = (l: ImageLayer) => `/api/files/${l.fileId}`;
let n = 0;
const newId = () => `n${Date.now().toString(36)}${n++}`;
const label = (l: Layer) => (l.type === "text" ? l.text.split("\n")[0] || "Text" : l.name || (l.type === "image" ? "Image" : "Pattern"));

/** Heavy patterns are only redrawn when they really change, so dragging stays smooth */
const Art = memo(function Art({ l, fonts, uid }: { l: Layer; fonts: FontMap; uid: string }) { return <g dangerouslySetInnerHTML={{ __html: renderLayerInner(l, { fonts, imageHref: href, uid }) }} />; }, (a, b) => a.fonts === b.fonts && a.uid === b.uid && JSON.stringify({ ...a.l, x: 0, y: 0, rotation: 0, opacity: 0 }) === JSON.stringify({ ...b.l, x: 0, y: 0, rotation: 0, opacity: 0 }));

export function Studio(p: StudioProps) {
  const g = p.geometry, router = useRouter(), uid = useId().replace(/\W/g, "");
  const [h, act] = useReducer(hist, { past: [], now: p.initial, next: [], live: false }), doc = h.now;
  const [sel, setSel] = useState<string | null>(null), [fonts, setFonts] = useState<FontMap>({}), [guides, setGuides] = useState(true), [flat, setFlat] = useState(true), [tab, setTab] = useState<"add" | "edit">("add");
  const [view, setView] = useState({ z: 1, x: 0, y: 0 }), [msg, setMsg] = useState<{ bad?: boolean; text: string } | null>(p.moved ? { text: "This design was made for another template. Check the layout before you save it." } : null), [busy, setBusy] = useState("");
  const [id, setId] = useState(p.saved?.id ?? null), [name, setName] = useState(p.saved?.name ?? "My design"), [clean, setClean] = useState(p.initial), [q, setQ] = useState("");
  const svg = useRef<SVGSVGElement>(null), dlg = useRef<HTMLDialogElement>(null), drag = useRef<null | { kind: "move" | "size" | "spin" | "pan"; l?: Layer; sx: number; sy: number; v: typeof view; d0: number; a0: number }>(null), pts = useRef(new Map<number, { x: number; y: number }>()), pinch = useRef<null | { d: number; z: number }>(null);
  const cur = doc.layers.find((l) => l.id === sel) ?? null, dirty = doc !== clean;

  useEffect(() => { const need = [...new Set(doc.layers.flatMap((l) => (l.type === "text" && !fonts[l.font] ? [l.font] : [])))]; if (!need.length) return; let live = true;
    void Promise.all([import("opentype.js"), ...need.map((f) => fetch(`/fonts/${f}.woff`).then((r) => r.arrayBuffer()))]).then(([o, ...b]) => { if (live) setFonts((x) => ({ ...x, ...Object.fromEntries(need.map((f, i): [string, Font] => [f, o.parse(b[i])])) })); }).catch(() => setMsg({ bad: true, text: "A font didn't load. Check your connection." })); return () => { live = false; }; }, [doc, fonts]);
  useEffect(() => { if (!dirty) return; const f = (e: BeforeUnloadEvent) => e.preventDefault(); addEventListener("beforeunload", f); return () => removeEventListener("beforeunload", f); }, [dirty]);

  const M = 26, vw = (g.widthMm + M * 2) / view.z, vh = (g.heightMm + M * 2) / view.z, box = `${g.widthMm / 2 + view.x - vw / 2} ${g.heightMm / 2 + view.y - vh / 2} ${vw} ${vh}`;
  const mm = (e: { clientX: number; clientY: number }) => { const m = svg.current!.getScreenCTM()!.inverse(); return { x: e.clientX * m.a + m.e, y: e.clientY * m.d + m.f }; };
  const [px, setPx] = useState(2); // mm per screen pixel, so handles stay finger-sized at any zoom
  useEffect(() => { const f = () => { const m = svg.current?.getScreenCTM(); if (m) setPx(1 / m.a); }; f(); addEventListener("resize", f); return () => removeEventListener("resize", f); }, [view.z, flat]);

  const warnings = useMemo(() => checkDoc(doc, g, fonts), [doc, g, fonts]);
  const cutD = useMemo(() => g.pieces.map(cutArea).join(""), [g]), bleedD = useMemo(() => g.pieces.map((x) => x.bleed).join(""), [g]);
  const patch = useCallback((lid: string, c: object, t: "set" | "live" = "set") => act({ t, d: { ...doc, layers: doc.layers.map((l) => (l.id === lid ? ({ ...l, ...c } as Layer) : l)) } }), [doc]);
  const add = (l: Layer, bottom = false) => { if (doc.layers.length >= MAX_LAYERS) return setMsg({ bad: true, text: `You can have up to ${MAX_LAYERS} layers.` }); act({ t: "set", d: { ...doc, layers: bottom ? [l, ...doc.layers] : [...doc.layers, l] } }); setSel(l.id); setTab("edit"); };
  const textSpot = useMemo(() => roomiest(g, 4.6), [g]);

  const remove = useCallback((lid: string) => { act({ t: "set", d: { ...doc, layers: doc.layers.filter((l) => l.id !== lid) } }); setSel(null); }, [doc]);
  const copy = useCallback((l: Layer) => { if (doc.layers.length >= MAX_LAYERS) return; const c = { ...l, id: newId(), x: l.x + 20, y: l.y + 20 }; act({ t: "set", d: { ...doc, layers: [...doc.layers, c] } }); setSel(c.id); }, [doc]);
  const order = (lid: string, by: 1 | -1) => { const i = doc.layers.findIndex((l) => l.id === lid), j = i + by; if (j < 0 || j >= doc.layers.length) return; const ls = [...doc.layers]; [ls[i], ls[j]] = [ls[j], ls[i]]; act({ t: "set", d: { ...doc, layers: ls } }); };
  const resized = (l: Layer, k: number): object => (l.type === "text" ? { size: Math.min(2000, Math.max(3, l.size * k)) } : l.type === "pattern" ? { w: l.w * k, h: l.h * k, scale: Math.min(10, Math.max(0.1, l.scale * k)) } : { w: Math.max(4, l.w * k), h: Math.max(4, l.h * k) });

  function down(e: React.PointerEvent, kind: "move" | "size" | "spin" | "pan", l?: Layer) {
    if (e.button > 1) return;
    e.stopPropagation(); svg.current!.setPointerCapture(e.pointerId); pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 2) { const [a, b] = [...pts.current.values()]; pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), z: view.z }; drag.current = null; return; }
    const m = mm(e); setSel(l?.id ?? null); if (l) setTab("edit");
    drag.current = { kind, l, sx: m.x, sy: m.y, v: view, d0: l ? Math.hypot(m.x - l.x, m.y - l.y) : 0, a0: l ? Math.atan2(m.y - l.y, m.x - l.x) : 0 };
  }
  function move(e: React.PointerEvent) {
    if (pts.current.has(e.pointerId)) pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pts.current.size === 2) { const [a, b] = [...pts.current.values()], z = Math.min(12, Math.max(0.5, (pinch.current.z * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.current.d)); return setView((v) => ({ ...v, z })); }
    const d = drag.current; if (!d) return;
    const m = mm(e), l = d.l;
    if (d.kind === "pan") return setView((v) => ({ ...v, x: v.x - (m.x - d.sx), y: v.y - (m.y - d.sy) }));
    if (!l) return;
    if (d.kind === "move") { if (Math.hypot(m.x - d.sx, m.y - d.sy) > px * 2 || h.live) patch(l.id, { x: l.x + m.x - d.sx, y: l.y + m.y - d.sy }, "live"); }
    else if (d.kind === "size") patch(l.id, resized(l, Math.max(0.02, Math.hypot(m.x - l.x, m.y - l.y) / (d.d0 || 1))), "live");
    else { let r = l.rotation + ((Math.atan2(m.y - l.y, m.x - l.x) - d.a0) * 180) / Math.PI; r = ((((r + 180) % 360) + 360) % 360) - 180; const s = Math.round(r / 45) * 45; patch(l.id, { rotation: Math.abs(r - s) < 3 ? s : r }, "live"); }
  }
  const up = (e: React.PointerEvent) => { pts.current.delete(e.pointerId); if (pts.current.size < 2) pinch.current = null; drag.current = null; act({ t: "end" }); };

  useEffect(() => { const f = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement; if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || dlg.current?.open) return;
    const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (c && k === "z") { e.preventDefault(); act({ t: e.shiftKey ? "redo" : "undo" }); } else if (c && k === "y") { e.preventDefault(); act({ t: "redo" }); }
    else if (cur && c && k === "d") { e.preventDefault(); copy(cur); } else if (cur && (k === "delete" || k === "backspace")) { e.preventDefault(); remove(cur.id); } else if (k === "escape") setSel(null);
    else if (cur && k.startsWith("arrow") && t.closest("[data-stage]")) { e.preventDefault(); const s = e.shiftKey ? 10 : 1; patch(cur.id, { x: cur.x + (k === "arrowright" ? s : k === "arrowleft" ? -s : 0), y: cur.y + (k === "arrowdown" ? s : k === "arrowup" ? -s : 0) }); }
  }; addEventListener("keydown", f); return () => removeEventListener("keydown", f); }, [cur, copy, remove, patch]);

  async function addPhoto(f?: File) {
    if (!f) return;
    try { setMsg(null); setBusy("Uploading…"); const u = await uploadFile(f, "customer_art", (x) => setBusy(x < 100 ? `Uploading, ${x}%` : "Checking your image…")); const w = u.w ?? 1, hh = u.h ?? 1, spot = roomiest(g, w / hh, [0]), k = (spot.w * 0.95) / w; add({ id: newId(), type: "image", x: spot.x, y: spot.y, w: w * k, h: hh * k, rotation: 0, opacity: 1, fileId: u.id, pxW: w, pxH: hh, name: u.name }); }
    catch (e) { setMsg({ bad: true, text: (e as Error).message }); }
    setBusy("");
  }
  async function save(): Promise<string | null> {
    setBusy("Saving…"); const sent = doc, r = await saveStudio({ id, productId: p.product.id, vehicleId: p.vehicle.id, trimId: p.vehicle.trimId, name, doc: sent }).catch(() => ({ error: "We couldn't reach the server. Your design is still here." }) as { id?: string; error?: string }); setBusy("");
    if (!r.id) { setMsg({ bad: true, text: r.error ?? "Couldn't save." }); return null; }
    setId(r.id); setClean(sent); setMsg({ text: "Saved. Find it under Account, Designs." }); window.history.replaceState(null, "", `?saved=${r.id}`); return r.id;
  }

  const lb = cur && layerBox(cur, fonts), HS = 9 * px;
  const num = (l: string, v: number, set: (v: number, live: boolean) => void, o: { min: number; max: number; step?: number; unit?: string; range?: boolean }) => <div><label className="label" htmlFor={`${uid}${l}`}>{l}{o.unit ? ` (${o.unit})` : ""}</label><div className="flex items-center gap-3">{o.range && <input type="range" aria-label={`${l} slider`} min={o.min} max={o.max} step={o.step ?? 1} value={v} onChange={(e) => set(Number(e.target.value), true)} onPointerUp={() => act({ t: "end" })} onBlur={() => act({ t: "end" })} className="min-w-0 flex-1" />}<input id={`${uid}${l}`} type="number" min={o.min} max={o.max} step={o.step ?? 1} value={Math.round(v * 10) / 10} onChange={(e) => { const x = Number(e.target.value); if (e.target.value !== "" && Number.isFinite(x)) set(Math.min(o.max, Math.max(o.min, x)), true); }} onBlur={() => act({ t: "end" })} className={`field ${o.range ? "!w-24" : ""}`} /></div></div>;
  const color = (l: string, v: string, set: (c: string) => void) => <label className="flex items-center gap-3"><input type="color" value={v} onChange={(e) => set(e.target.value)} onBlur={() => act({ t: "end" })} className="h-11 w-14 cursor-pointer bg-pit" /><span>{l}</span></label>;
  const lib = p.library.filter((l) => l.name.toLowerCase().includes(q.toLowerCase()));

  return <div className="flex min-h-dvh flex-col lg:h-dvh">
    <header className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-edge px-4 py-2.5"><Link href={`/products/${p.product.slug}`} aria-label="Leave the studio"><Logo className="text-2xl" /></Link><div className="min-w-0 flex-1 leading-tight"><h1 className="truncate !text-xl">{p.product.name}</h1><p className="hint truncate">{p.vehicle.label}{p.isDemo ? ". Demo template, not a real measurement." : ""}</p></div>
      <input aria-label="Design name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} className="field !min-h-10 !w-40 !py-1" /><button className="btn btn-line btn-sm" onClick={() => void save()} disabled={!!busy}>Save{dirty ? " *" : ""}</button><button className="btn btn-volt btn-sm" disabled={!!busy} onClick={() => dlg.current?.showModal()}>Review and order</button></header>
    <div className="grid flex-1 lg:min-h-0 lg:grid-cols-[1fr_23rem]">
      <div className="flex min-h-[58dvh] flex-col lg:min-h-0">
        <div className="flex flex-wrap items-center gap-2 border-b border-edge px-3 py-2 text-[0.95rem]" role="toolbar" aria-label="Canvas">
          {([["Undo", () => act({ t: "undo" }), !h.past.length], ["Redo", () => act({ t: "redo" }), !h.next.length]] as const).map(([l, f, off]) => <button key={l} onClick={f} disabled={off} className="min-h-10 px-3 font-semibold hover:text-volt disabled:text-[#666]">{l}</button>)}
          <button onClick={() => { if (window.confirm("Clear the whole design? You can still undo this.")) { act({ t: "set", d: { v: 1, background: "#181818", layers: [] } }); setSel(null); } }} className="min-h-10 px-3 font-semibold hover:text-volt">Reset</button><span className="flex-1" />
          <button aria-pressed={guides} onClick={() => setGuides(!guides)} className="min-h-10 border border-edge px-3 aria-pressed:border-volt">Guides</button><button aria-pressed={!flat} onClick={() => { setFlat(!flat); setSel(null); }} className="min-h-10 border border-edge px-3 aria-pressed:border-volt">{flat ? "Preview on car" : "Back to template"}</button>
          <span className="flex items-center"><button aria-label="Zoom out" className="size-10 hover:text-volt" onClick={() => setView((v) => ({ ...v, z: Math.max(0.5, v.z / 1.3) }))}>−</button><button className="min-w-14 hover:text-volt" aria-label="Fit to screen" onClick={() => setView({ z: 1, x: 0, y: 0 })}>{Math.round(view.z * 100)}%</button><button aria-label="Zoom in" className="size-10 hover:text-volt" onClick={() => setView((v) => ({ ...v, z: Math.min(12, v.z * 1.3) }))}>+</button></span>
        </div>
        {flat ? <div data-stage tabIndex={0} aria-label="Template. Arrow keys move the selected layer." className="relative min-h-0 flex-1 bg-[radial-gradient(#262626_1px,transparent_1px)] bg-[length:22px_22px]">
          <svg ref={svg} viewBox={box} className="absolute inset-0 size-full touch-none select-none" onPointerDown={(e) => down(e, "pan")} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={(e) => setView((v) => ({ ...v, z: Math.min(12, Math.max(0.5, v.z * (e.deltaY < 0 ? 1.1 : 1 / 1.1))) }))}>
            <defs><clipPath id={`${uid}c`}><path d={guides ? bleedD : cutD} clipRule="evenodd" /></clipPath></defs>
            {cur && <g opacity="0.16" pointerEvents="none" transform={`translate(${cur.x} ${cur.y}) rotate(${cur.rotation})`}><Art l={cur} fonts={fonts} uid={`${uid}g`} /></g>}
            <g clipPath={`url(#${uid}c)`}><rect x={-60} y={-60} width={g.widthMm + 120} height={g.heightMm + 120} fill={doc.background} />{doc.layers.map((l) => <g key={l.id} transform={`translate(${l.x} ${l.y}) rotate(${l.rotation})`} opacity={l.opacity} onPointerDown={(e) => down(e, "move", l)} style={{ cursor: "move" }}><Art l={l} fonts={fonts} uid={uid} />{(() => { const b = layerBox(l, fonts); return <rect x={-b.w / 2} y={-b.h / 2} width={b.w} height={b.h} fill="transparent" />; })()}</g>)}</g>
            {guides && <g fill="none" pointerEvents="none">{g.pieces.map((x) => <g key={x.key}><path d={x.bleed} stroke="#35b6ff" strokeWidth={px} /><path d={x.safe} stroke="#5ee08a" strokeWidth={px} strokeDasharray={`${5 * px} ${4 * px}`} /><path d={x.cut} stroke="#ff4fd8" strokeWidth={1.8 * px} />{x.openings.map((o, i) => <path key={i} d={o.d} stroke="#ff4fd8" strokeWidth={1.8 * px} fill="#ff4fd8" fillOpacity="0.18"><title>{o.label}</title></path>)}</g>)}</g>}
            {cur && lb && <g transform={`translate(${cur.x} ${cur.y}) rotate(${cur.rotation})`}><rect x={-lb.w / 2} y={-lb.h / 2} width={lb.w} height={lb.h} fill="none" stroke="#FFE500" strokeWidth={1.6 * px} pointerEvents="none" /><path d={`M0 ${-lb.h / 2}v${-28 * px}`} stroke="#FFE500" strokeWidth={1.6 * px} />
              {[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => <g key={`${a}${b}`} onPointerDown={(e) => down(e, "size", cur)} style={{ cursor: "nwse-resize" }}><circle cx={(a * lb.w) / 2} cy={(b * lb.h) / 2} r={HS * 2.2} fill="transparent" /><rect x={(a * lb.w) / 2 - HS * 0.75} y={(b * lb.h) / 2 - HS * 0.75} width={HS * 1.5} height={HS * 1.5} fill="#FFE500" stroke="#080808" strokeWidth={px} /></g>)}
              <g onPointerDown={(e) => down(e, "spin", cur)} style={{ cursor: "grab" }}><circle cy={-lb.h / 2 - 28 * px} r={HS * 2.2} fill="transparent" /><circle cy={-lb.h / 2 - 28 * px} r={HS} fill="#FFE500" stroke="#080808" strokeWidth={px} /></g></g>}
          </svg></div> : <Finished {...{ p, doc, fonts, uid }} />}
        {flat && guides && <ul className="flex flex-wrap gap-x-5 gap-y-1 border-t border-edge px-4 py-2 text-sm">{[["#ff4fd8", "Cut line and openings"], ["#35b6ff", "Bleed, trimmed off"], ["#5ee08a", "Safe zone for text and logos"]].map(([c, l]) => <li key={l} className="flex items-center gap-2"><span className="h-0.5 w-5" style={{ background: c }} />{l}</li>)}</ul>}
      </div>
      <aside className="flex flex-col border-t border-edge bg-coal lg:min-h-0 lg:border-l lg:border-t-0">
        <div className="grid grid-cols-2">{(["add", "edit"] as const).map((t) => <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)} className="min-h-12 border-b-2 border-edge font-semibold aria-pressed:border-volt">{t === "add" ? "Add" : `Layers (${doc.layers.length})`}</button>)}</div>
        <div className="flex-1 overflow-y-auto p-5">
          <div aria-live="polite">{busy && <p className="mb-4 text-volt">{busy}</p>}{msg && <p className={`mb-4 border-l-4 pl-3 ${msg.bad ? "border-red-500 text-red-200" : "border-volt"}`}>{msg.text}</p>}</div>
          {tab === "add" ? <div className="grid gap-6">
            {p.uploads ? <div><label className="btn btn-volt w-full focus-within:outline-2 focus-within:outline-white">Upload a photo or logo<input type="file" accept=".png,.jpg,.jpeg,.webp" className="sr-only" disabled={!!busy} onChange={(e) => { void addPhoto(e.target.files?.[0]); e.target.value = ""; }} /></label><p className="hint mt-2">PNG, JPG or WebP up to 40 MB. PNGs can be transparent. Only use artwork you have the right to print.</p></div> : <p className="hint">Photo uploads aren&apos;t switched on yet.</p>}
            <button className="btn btn-line w-full" onClick={() => add({ id: newId(), type: "text", text: "YOUR TEXT", font: "saira", size: Math.max(8, Math.min(textSpot.w / 5, 90)), color: "#FFE500", x: textSpot.x, y: textSpot.y, rotation: textSpot.rotation, opacity: 1 })}>Add text</button>
            {color("Background color", doc.background, (c) => act({ t: "live", d: { ...doc, background: c } }))}
            <div><label className="label" htmlFor={`${uid}q`}>Patterns and designs</label><input id={`${uid}q`} type="search" className="field" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} /><div className="mt-3 grid grid-cols-4 gap-2">{lib.map((l) => <button key={l.id} title={l.name} aria-label={`Add ${l.name}`} onClick={() => add({ ...designLayer({ variantId: l.id, name: l.name, pattern: l.pattern, colors: l.colors, file: l.file }, g), id: newId() }, true)} className="border-2 border-transparent hover:border-volt">{ }<img src={`/api/art/${l.id}`} alt="" loading="lazy" className="aspect-square w-full object-cover" /></button>)}</div></div>
          </div> : <div className="grid gap-6">
            {doc.layers.length ? <ul className="grid gap-1" aria-label="Layers, front to back">{[...doc.layers].reverse().map((l) => <li key={l.id} className={`flex items-center border ${sel === l.id ? "border-volt" : "border-edge"}`}><button className="min-h-11 min-w-0 flex-1 truncate px-3 text-left" aria-pressed={sel === l.id} onClick={() => setSel(l.id)}>{label(l)}{warnings.some((w) => w.layerId === l.id) && <span className="text-volt"> ⚠</span>}</button><button aria-label={`Bring ${label(l)} forward`} className="size-11 hover:text-volt" onClick={() => order(l.id, 1)}>↑</button><button aria-label={`Send ${label(l)} back`} className="size-11 hover:text-volt" onClick={() => order(l.id, -1)}>↓</button></li>)}</ul> : <p>No layers yet. Add a photo, text or pattern.</p>}
            {cur && <div className="grid gap-5 border-t border-edge pt-5">
              {cur.type === "text" && <><div><label className="label" htmlFor={`${uid}t`}>Text</label><textarea id={`${uid}t`} rows={2} maxLength={200} className="field !min-h-16" value={cur.text} onChange={(e) => patch(cur.id, { text: e.target.value }, "live")} onBlur={() => act({ t: "end" })} /></div><div><label className="label" htmlFor={`${uid}f`}>Font</label><select id={`${uid}f`} className="field" value={cur.font} onChange={(e) => patch(cur.id, { font: e.target.value as FontId })}>{Object.entries(FONTS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>{color("Text color", cur.color, (c) => patch(cur.id, { color: c }, "live"))}</>}
              {cur.type === "pattern" && <><fieldset><legend className="label">Pattern colors</legend><div className="flex flex-wrap gap-2">{cur.colors.map((c, i) => <input key={i} type="color" aria-label={`Color ${i + 1}`} value={c} onChange={(e) => patch(cur.id, { colors: cur.colors.map((x, j) => (j === i ? e.target.value : x)) }, "live")} onBlur={() => act({ t: "end" })} className="h-11 w-12 cursor-pointer bg-pit" />)}</div></fieldset>{num("Pattern scale", cur.scale * 100, (v, live) => patch(cur.id, { scale: v / 100 }, live ? "live" : "set"), { min: 25, max: 400, unit: "%", range: true })}</>}
              {num(cur.type === "text" ? "Size" : "Width", cur.type === "text" ? cur.size : cur.w, (v, live) => patch(cur.id, resized(cur, v / (cur.type === "text" ? (cur as TextLayer).size : cur.w)), live ? "live" : "set"), { min: 3, max: 4000, unit: "mm" })}
              {num("Rotation", cur.rotation, (v) => patch(cur.id, { rotation: v }, "live"), { min: -180, max: 180, unit: "degrees", range: true })}{num("Opacity", cur.opacity * 100, (v) => patch(cur.id, { opacity: v / 100 }, "live"), { min: 0, max: 100, unit: "%", range: true })}
              <div className="grid grid-cols-2 gap-3">{num("Across", cur.x, (v) => patch(cur.id, { x: v }, "live"), { min: -5000, max: 10000, unit: "mm" })}{num("Down", cur.y, (v) => patch(cur.id, { y: v }, "live"), { min: -5000, max: 10000, unit: "mm" })}</div>
              <div className="flex gap-3"><button className="btn btn-line btn-sm flex-1" onClick={() => copy(cur)}>Duplicate</button><button className="btn btn-line btn-sm flex-1" onClick={() => remove(cur.id)}>Delete</button></div></div>}
          </div>}
          {warnings.length > 0 && <div className="mt-6 border-t border-edge pt-5"><h2 className="!text-lg">Check these</h2><ul className="mt-2 grid gap-2 text-[0.95rem]">{warnings.map((w, i) => <li key={i} className={`border-l-4 pl-3 ${w.level === "error" ? "border-red-500" : "border-volt"}`}><button className="text-left hover:text-volt" onClick={() => { setSel(w.layerId); setTab("edit"); }}>{w.message}</button></li>)}</ul></div>}
        </div>
      </aside>
    </div>
    <dialog ref={dlg} aria-label="Review your design" className="max-h-[92dvh] w-[min(64rem,calc(100vw-1.5rem))] bg-coal p-0"><Review {...{ p, doc, fonts, uid, warnings: warnings.map((w) => w.message), close: () => dlg.current?.close(), save, done: (cents: number) => { track("add_to_cart", { value: cents / 100 }); router.push("/cart"); } }} /></dialog>
  </div>;
}

function flatMarkup(p: StudioProps, doc: ArtDoc, fonts: FontMap, uid: string) { return renderDoc(doc, p.geometry, { fonts, imageHref: href, uid }); }
function Finished({ p, doc, fonts, uid }: { p: StudioProps; doc: ArtDoc; fonts: FontMap; uid: string }) {
  const g = p.geometry, b = g.pieces[0].box, one = p.product.scene !== "frunk"; // one-sided scenes show the first piece
  const html = useMemo(() => flatMarkup(p, doc, fonts, `${uid}s`), [p, doc, fonts, uid]);
  return <div className="flex flex-1 flex-col"><Scene kind={p.product.scene} className="min-h-0 w-full flex-1" fit="meet" title="Your design on the car (illustration)" art={<svg viewBox={one ? `${b.x} ${b.y} ${b.w} ${b.h}` : `0 0 ${g.widthMm} ${g.heightMm}`} preserveAspectRatio="xMidYMid slice" width="100%" height="100%" dangerouslySetInnerHTML={{ __html: html }} />} /><p className="hint px-4 py-2">Illustration. The template view shows the exact cut shape and placement.</p></div>;
}
function Review({ p, doc, fonts, uid, warnings, close, save, done }: { p: StudioProps; doc: ArtDoc; fonts: FontMap; uid: string; warnings: string[]; close: () => void; save: () => Promise<string | null>; done: (cents: number) => void }) {
  const [kit, setKit] = useState(p.kits[0]?.id ?? ""), [mat, setMat] = useState(p.materials[0]?.id ?? ""), [qty, setQty] = useState(1), [ok, setOk] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const g = p.geometry, k = p.kits.find((x) => x.id === kit), html = useMemo(() => flatMarkup(p, doc, fonts, `${uid}r`), [p, doc, fonts, uid]), d = g.pieces.map(cutArea).join("");
  const cents = unitPrice({ basePriceCents: p.product.base, kitDeltaCents: k?.delta ?? 0, materialDeltaCents: p.materials.find((x) => x.id === mat)?.delta ?? 0, designDeltaCents: p.fee }) * qty;
  return <div className="grid md:grid-cols-[1.4fr_1fr]"><div className="bg-jet p-5"><svg viewBox={`-4 -4 ${g.widthMm + 8} ${g.heightMm + 8}`} role="img" aria-label="Your finished skin, trimmed to the cut line" className="max-h-[60dvh] w-full"><clipPath id={`${uid}rc`}><path d={d} clipRule="evenodd" /></clipPath><g clipPath={`url(#${uid}rc)`} dangerouslySetInnerHTML={{ __html: html }} /></svg></div>
    <div className="p-6"><div className="flex justify-between gap-4"><h2 className="!text-3xl">Review</h2><button className="link" onClick={close}>Keep editing</button></div><p className="mt-2">{p.product.name}<span className="hint block">{p.vehicle.label}</span></p>
      {warnings.length > 0 && <div className="mt-4 border-l-4 border-volt pl-3"><p className="font-semibold">Still worth a look</p><ul className="mt-1 grid gap-1 text-[0.95rem]">{warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></div>}
      <div className="mt-4 grid gap-4">{p.kits.length > 1 && <div><label className="label" htmlFor={`${uid}k`}>What&apos;s covered</label><select id={`${uid}k`} className="field" value={kit} onChange={(e) => setKit(e.target.value)}>{p.kits.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>}
        <div className="grid grid-cols-2 gap-4"><div><label className="label" htmlFor={`${uid}m`}>Finish</label><select id={`${uid}m`} className="field" value={mat} onChange={(e) => setMat(e.target.value)}>{p.materials.map((x) => <option key={x.id} value={x.id}>{x.name}{x.delta ? ` (+${priceTag(x.delta)})` : ""}</option>)}</select></div><div><label className="label" htmlFor={`${uid}n`}>Quantity</label><input id={`${uid}n`} type="number" min={1} max={50} value={qty} onChange={(e) => setQty(Math.max(1, Math.min(50, Math.floor(Number(e.target.value)) || 1)))} className="field" /></div></div>
        <label className="flex cursor-pointer gap-3"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} className="mt-1" /><span>I&apos;ve checked the spelling, placement and image quality{warnings.length ? ", including the warnings above" : ""}. Print it like this.</span></label></div>
      <p className="mt-5 font-display text-5xl font-extrabold">{priceTag(cents)}</p>{err && <p role="alert" className="mt-2 border-l-4 border-red-500 pl-3">{err}</p>}
      <button className="btn btn-volt mt-4 w-full" disabled={!ok || busy} onClick={async () => { setBusy(true); setErr(""); const id = await save(); if (!id) { setErr("We couldn't save the design. Close this window to see why."); setBusy(false); return; } const r = await addItem({ kind: "studio", productId: p.product.id, kitId: kit, vehicleId: p.vehicle.id, trimId: p.vehicle.trimId, materialId: mat, qty, studioDesignId: id }); if (r.error) { setErr(r.error); setBusy(false); } else done(cents); }}>{busy ? "Adding…" : "Confirm and add to cart"}</button></div></div>;
}
