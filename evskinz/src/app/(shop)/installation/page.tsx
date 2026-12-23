import type { Metadata } from "next";
import { Shot } from "@/components/shop/cards";
import { DIFFICULTY } from "@/lib/content";
import { activeLocations, getProduct, listProducts } from "@/server/catalog";
import { getDb } from "@/server/db/client";
export const metadata: Metadata = { title: "Installation guides", description: "Step-by-step guides for installing frunk, B-pillar and door jamb skins at home.", alternates: { canonical: "/installation" } };
export default async function Installation() {
  const db = await getDb(), ls = (await activeLocations(db)).filter((l) => l.status === "active");
  const guides = await Promise.all(ls.map(async (l) => { const [c] = await listProducts(db, { locationId: l.id }); return { l, p: c ? await getProduct(db, c.slug) : null }; }));
  return <div className="wrap py-12"><h1>Installation guides</h1><div className="prose-x mt-5"><p className="text-lg">Work somewhere clean, out of direct sun, with the car and the vinyl both at room temperature. Have a hair dryer, a lint-free cloth and good light ready.</p></div>{guides.filter((g) => g.p).map(({ l, p }) => <section key={l.id} id={l.id} className="mt-14 grid scroll-mt-20 gap-8 border-t border-edge pt-10 lg:grid-cols-[1fr_1.5fr]"><div><h2>{l.name}</h2><p className="mt-2">{DIFFICULTY[p!.difficulty]}. {p!.installMinutes}.</p><Shot photo={l.photoFileId} scene={l.scene} alt={l.name} className="mt-5 aspect-[8/5] w-full bg-coal" /></div><ol className="grid gap-5">{p!.installSteps.map((s, i) => <li key={i} className="flex gap-5 text-lg"><span className="font-display text-4xl font-extrabold leading-none text-volt">{i + 1}</span><span>{s}</span></li>)}</ol></section>)}
    <section className="prose-x mt-14 border-t border-edge pt-10"><h2 className="!mt-0">If something goes wrong</h2><ul><li>Bubble: pierce it at the edge with a pin and press the air toward the hole.</li><li>Crooked: lift it straight away and lay it again. The adhesive grips harder with time.</li><li>Edge lifting: clean under it with a prep wipe, warm it and press for 20 seconds.</li><li>Covering a camera, sensor, latch or safety label: stop and peel it back. Openings must be completely clear.</li></ul></section></div>;
}
