import Link from "next/link";
import type { DesignCard as D, ProductCard as P } from "@/server/catalog";
import type { Location } from "@/server/db/schema";
import { priceTag } from "@/lib/format";
import { Scene } from "../ui/Scene";
import { FavoriteButton } from "./FavoriteButton";
import { QuickView } from "./QuickView";

/** A real photo if there is one, otherwise the labeled illustration */
export function Shot({ photo, scene, art, alt, className = "" }: { photo?: string | null; scene: Location["scene"]; art?: string; alt: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return photo ? <img src={`/api/files/${photo}`} alt={alt} loading="lazy" className={`object-cover ${className}`} /> : <Scene kind={scene} art={art} title={`${alt} (illustration)`} className={className} />;
}
export function ProductCard({ p, art }: { p: P; art?: string }) {
  return (
    <Link href={`/products/${p.slug}${art ? `?design=${art}` : ""}`} className="cutline group flex flex-col bg-coal">
      <Shot photo={p.photoId} scene={p.location.scene} art={art ? `/api/art/${art}` : undefined} alt={p.name} className="aspect-[8/5] w-full" />
      <div className="flex flex-1 flex-col p-5">
        <h3 className="group-hover:text-volt">{p.name}</h3>
        <p className="hint mt-1">Fits {p.years}</p>
        <p className="mt-auto flex items-center justify-between pt-4"><span className="text-lg font-semibold">From {priceTag(p.fromCents)}</span>{p.isDemo && <span className="tag">Demo product</span>}</p>
      </div>
    </Link>
  );
}
export function DesignCard({ d, fav, products }: { d: D; fav?: boolean; products?: P[] }) {
  return (
    <article className="group flex flex-col bg-coal">
      <div className="relative">
        <Link href={`/designs/${d.slug}`} className="cutline block" aria-label={d.name}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/art/${d.variants[0].id}`} alt="" loading="lazy" className="aspect-square w-full object-cover" />
        </Link>
        <FavoriteButton id={d.id} name={d.name} on={!!fav} />
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="!text-xl"><Link href={`/designs/${d.slug}`} className="hover:text-volt">{d.name}</Link></h3>
        <p className="hint">{d.collections[0]?.name}{d.priceDeltaCents ? ` · +${priceTag(d.priceDeltaCents)}` : ""}</p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-3">
          <span className="flex gap-1.5" aria-label={`${d.variants.length} colors`}>{d.variants.slice(0, 5).map((v) => <span key={v.id} title={v.name} className="size-4 border border-white/30" style={{ background: swatch(v.colors) }} />)}</span>
          {products && <QuickView d={{ id: d.id, slug: d.slug, name: d.name, description: d.description, variants: d.variants }} products={products.map((p) => ({ slug: p.slug, name: p.name, cents: p.fromCents + d.priceDeltaCents, scene: p.location.scene }))} />}
        </div>
      </div>
    </article>
  );
}
export const swatch = (c: string[]) => (c.length ? `linear-gradient(135deg, ${c[0]} 50%, ${c.find((x, i) => i > 0 && x !== c[0] && x.toUpperCase() !== "#FFFFFF") ?? c[1] ?? c[0]} 50%)` : "#555");
