"use client";
import { useState } from "react";
import { Scene, type SceneKind } from "../ui/Scene";

export function BeforeAfter({ kind, art, before, after }: { kind: SceneKind; art: string; before?: string | null; after?: string | null }) {
  const [x, setX] = useState(50), photos = before && after;
  /* eslint-disable @next/next/no-img-element */
  return (
    <div>
      <div className="relative aspect-[8/5] overflow-hidden bg-coal">
        {photos ? <img src={`/api/files/${after}`} alt="After: skin installed" className="absolute inset-0 size-full object-cover" /> : <Scene kind={kind} art={art} title="After: skin installed (illustration)" className="absolute inset-0 size-full" />}
        <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - x}% 0 0)` }}>{photos ? <img src={`/api/files/${before}`} alt="Before: factory plastic" className="size-full object-cover" /> : <Scene kind={kind} title="Before: factory plastic (illustration)" className="size-full" />}</div>
        <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-volt" style={{ left: `${x}%` }} aria-hidden="true"><span className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 bg-volt px-2 py-1 font-bold text-jet">⇔</span></div>
        <span className="tag absolute left-3 top-3">Before</span><span className="tag tag-volt absolute right-3 top-3">After</span>
        <input type="range" min={0} max={100} value={x} onChange={(e) => setX(Number(e.target.value))} aria-label="Slide between before and after" className="absolute inset-0 size-full cursor-ew-resize opacity-0" />
      </div>
      <p className="hint mt-2">{photos ? "Drag to compare." : "Drag to compare. Illustration shown until product photos are ready."}</p>
    </div>
  );
}
