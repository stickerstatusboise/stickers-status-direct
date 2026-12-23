import type { TemplateGeometry } from "@/lib/art/geometry";
/** A template drawn with its cut line, openings, bleed and safe zone */
export function TemplateView({ g, className = "max-h-96 w-full" }: { g: TemplateGeometry; className?: string }) {
  const m = g.bleedMm + 8, sw = Math.max(g.widthMm, g.heightMm) / 500;
  return <svg viewBox={`${-m} ${-m} ${g.widthMm + m * 2} ${g.heightMm + m * 2}`} className={className} role="img" aria-label={`Template with ${g.pieces.length} pieces`} fill="none" strokeWidth={sw}>
    {g.pieces.map((p) => <g key={p.key}><path d={p.bleed} fill="#1f2a33" stroke="#4aa8ff" fillRule="evenodd" /><path d={p.safe} stroke="#4cc38a" strokeDasharray={`${sw * 4} ${sw * 3}`} /><path d={p.cut} stroke="#ff4fd8" />{p.openings.map((o, i) => <path key={i} d={o.d} stroke="#ff4fd8" fill="#080808" />)}<text x={p.box.x + p.box.w / 2} y={p.box.y + p.box.h / 2} fill="#fff" stroke="none" fontSize={sw * 13} textAnchor="middle">{p.label}</text></g>)}
  </svg>;
}
export const TemplateKey = () => <p className="hint flex flex-wrap gap-x-5"><span><b className="text-[#ff4fd8]">—</b> cut line and openings</span><span><b className="text-[#4aa8ff]">—</b> bleed</span><span><b className="text-[#4cc38a]">- -</b> safe zone</span></p>;
