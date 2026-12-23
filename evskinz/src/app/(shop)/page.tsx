import Link from "next/link";
import { BeforeAfter } from "@/components/shop/BeforeAfter";
import { DesignCard, Shot } from "@/components/shop/cards";
import { Bolt } from "@/components/site/Logo";
import { VehicleSelector } from "@/components/site/VehicleSelector";
import { ActionForm, Submit } from "@/components/ui/Form";
import { Scene } from "@/components/ui/Scene";
import { FAQ } from "@/lib/content";
import { subscribe } from "@/app/actions";
import { activeLocations, listDesigns, listProducts, selectorData } from "@/server/catalog";
import { getDb } from "@/server/db/client";
import { favoriteIds, publicGallery, publicReviews } from "@/server/content";
import { myVehicle } from "@/server/vehicle";

export default async function Home() {
  const db = await getDb(), vehicle = await myVehicle();
  const [data, locations, designs, products, gallery, reviews, favs] = await Promise.all([selectorData(db), activeLocations(db), listDesigns(db, { featured: true }), listProducts(db, { vehicle }), publicGallery(db, 6), publicReviews(db, 3), favoriteIds()]);
  const art = (slug: string, v = 0) => { const d = designs.find((x) => x.slug === slug) ?? designs[0]; const q = d?.variants[v] ?? d?.variants[0]; return q ? `/api/art/${q.id}` : undefined; };
  const wear: Record<string, string | undefined> = { frunk: art("contour"), "b-pillar": art("deep-field"), "door-jamb": art("alpenglow") };
  const quick = vehicle ? products : products.slice(0, 3);
  return <>
    <section className="relative isolate overflow-hidden">
      <Scene kind="frunk" art={art("live-wire")} glow title="Open front trunk of an electric car wearing a lightning graphic (illustration)" className="absolute inset-x-0 top-0 -z-10 aspect-[6/5] w-full sm:aspect-[8/5] lg:inset-y-0 lg:left-[24%] lg:aspect-auto lg:h-full lg:w-[84%]" />
      <div className="absolute inset-0 -z-10 lg:bg-gradient-to-r lg:from-jet lg:from-25% lg:via-jet/60 lg:via-45% lg:to-transparent lg:to-65%" />
      <div className="wrap flex flex-col pb-12 pt-[80vw] sm:pt-[58vw] lg:min-h-[min(44rem,calc(100svh-6rem))] lg:justify-center lg:py-14">
        <Bolt className="flicker mb-5 hidden h-14 self-start text-volt lg:block" />
        <h1 className="rise !text-[clamp(4rem,11vw,8.5rem)] !leading-[0.84]">Your EV.<br /><span className="text-volt">Your style.</span></h1>
        <p className="rise mt-6 max-w-lg text-xl leading-snug">Precision-cut custom skins designed to make your electric vehicle one of a kind.</p>
        <div className="rise mt-8 flex flex-wrap gap-3"><Link href="#vehicle" className="btn btn-volt">Shop Your Vehicle</Link><Link href="/create" className="btn btn-line">Create Your Own</Link></div>
        <p className="mt-8 text-sm text-steel">Concept illustration. Product photography coming soon.</p>
      </div>
    </section>

    <section id="vehicle" className="scroll-mt-20 bg-volt text-jet">
      <div className="wrap py-8 [&_.field]:border-jet [&_.field]:text-white [&_.btn-volt]:bg-jet [&_.btn-volt]:text-white [&_.btn-volt:hover]:bg-coal [&_:focus-visible]:outline-jet">
        <h2 className="mb-4 !text-3xl">{vehicle ? `Your vehicle: ${vehicle.year} ${vehicle.model}` : "What do you drive?"}</h2>
        <VehicleSelector key={vehicle?.id} data={data} current={vehicle} then="/shop" />
      </div>
    </section>

    <section className="wrap band">
      <h2>Where it goes</h2>
      <p className="mt-3 max-w-2xl text-lg text-[#d6d6d6]">We don&apos;t wrap whole cars. We cut skins for the small, plain parts that every other car like yours has too.</p>
      <div className="mt-10 grid gap-4 md:grid-cols-6">
        {locations.map((l, i) => {
          const soon = l.status !== "active", span = i === 0 ? "md:col-span-6" : i < 3 ? "md:col-span-3" : "md:col-span-3";
          const body = <><Shot photo={l.photoFileId} scene={l.scene} art={soon ? undefined : wear[l.scene] ?? art("carbon")} alt={l.name} className={`w-full ${i === 0 ? "aspect-[8/5] md:aspect-[21/9]" : "aspect-[8/5]"} ${soon ? "opacity-50" : ""}`} />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-jet via-jet/85 to-transparent p-5 pt-16"><h3 className={i === 0 ? "!text-4xl md:!text-5xl" : "!text-3xl"}>{l.name}</h3><p className="mt-1 text-[#dedede]">{l.tagline}</p>{soon && <span className="tag mt-2">Coming soon</span>}</div></>;
          return soon ? <div key={l.id} className={`relative overflow-hidden bg-coal ${span}`}>{body}</div> : <Link key={l.id} href={`/locations/${l.slug}`} className={`cutline relative overflow-hidden bg-coal ${span}`}>{body}</Link>;
        })}
      </div>
    </section>

    <section className="border-y border-edge bg-pit"><div className="wrap band">
      <h2>How it works</h2>
      <ol className="mt-10 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
        {[["Select your vehicle", "Make, model and year. Every template is matched to the exact year."], ["Choose your location", "Frunk, B-pillars, door jambs, or all three in one design."], ["Pick or create your design", "Use the library, hire our designers, or build it yourself in the studio."], ["Install your custom skin", "It arrives pre-cut with tools and a guide. No blades near your paint."]].map(([h, b], i) => (
          <li key={h}><span className="font-display text-7xl font-extrabold leading-none text-volt" aria-hidden="true">{i + 1}</span><h3 className="mt-3">{h}</h3><p className="mt-2 text-[#cfcfcf]">{b}</p></li>))}
      </ol>
    </div></section>

    <section className="wrap band">
      <div className="flex flex-wrap items-end justify-between gap-4"><h2>Featured designs</h2><Link href="/designs" className="link">See every design</Link></div>
      <div className="mt-8 grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">{designs.slice(0, 8).map((d) => <DesignCard key={d.id} d={d} fav={favs.has(d.id)} products={quick} />)}</div>
    </section>

    <section className="wrap grid items-center gap-10 pb-24 lg:grid-cols-2">
      <BeforeAfter kind="frunk" art={art("back-alley") ?? ""} />
      <div>
        <h2>Stock is boring</h2>
        <p className="mt-4 text-lg text-[#d6d6d6]">Skins are printed on automotive-grade vinyl, sealed under a gloss or matte laminate, then cut on a plotter from a template made for your vehicle. All of it happens in our own shop in the USA.</p>
        <dl className="mt-6 grid gap-4 sm:grid-cols-2">
          {[["Cut to a template", "Latches, cameras and fasteners get their own openings."], ["Laminated", "A clear layer sits over the print, in gloss or matte."], ["Made to be removed", "Warm it, lift a corner and pull slowly."], ["Installs at home", "Most kits need a squeegee, a hair dryer and an hour."]].map(([a, b]) => <div key={a} className="border-l-2 border-volt pl-4"><dt className="font-semibold">{a}</dt><dd className="text-[#cfcfcf]">{b}</dd></div>)}
        </dl>
        <Link href="/installation" className="link mt-7 inline-block">Read the installation guides</Link>
      </div>
    </section>

    <section className="border-y border-edge bg-pit"><div className="wrap band grid gap-14 lg:grid-cols-2">
      <div><h2>Customer vehicles</h2>
        {gallery.length ? <div className="mt-6 grid grid-cols-2 gap-3">{gallery.map((g) => <figure key={g.id}>{ }<img src={`/api/files/${g.fileId}`} alt={g.caption || g.vehicle} loading="lazy" className="aspect-square w-full object-cover" /></figure>)}</div>
          : <p className="mt-5 border border-dashed border-[#555] p-6 text-[#cfcfcf]">Placeholder: photos of real customer installs will go here. None have been added yet.</p>}
        <Link href="/gallery" className="link mt-5 inline-block">Open the gallery</Link></div>
      <div><h2>Reviews</h2>
        {reviews.length ? <ul className="mt-6 grid gap-5">{reviews.map((r) => <li key={r.id} className="border-l-2 border-volt pl-4"><p aria-label={`${r.rating} out of 5`}>{"★".repeat(r.rating)}<span className="text-[#555]">{"★".repeat(5 - r.rating)}</span></p><p className="mt-1">{r.body}</p><p className="hint mt-1">{r.displayName}, verified purchase</p></li>)}</ul>
          : <p className="mt-5 border border-dashed border-[#555] p-6 text-[#cfcfcf]">Placeholder: verified reviews will appear here after the first orders are delivered. We don&apos;t write our own.</p>}</div>
    </div></section>

    <section className="wrap band grid gap-12 lg:grid-cols-[1fr_1.6fr]">
      <div><h2>Good questions</h2><Link href="/faq" className="link mt-5 inline-block">All questions</Link></div>
      <div>{FAQ.slice(0, 5).map((f) => <details key={f.q} className="group border-b border-edge"><summary className="flex items-center justify-between gap-4 py-4 text-lg font-semibold hover:text-volt">{f.q}<span aria-hidden="true" className="text-2xl text-volt group-open:rotate-45">+</span></summary><p className="pb-5 text-[#d0d0d0]">{f.a}</p></details>)}</div>
    </section>

    <section className="bg-coal"><div className="wrap flex flex-wrap items-center justify-between gap-8 py-14">
      <div><h2>Charge up your style</h2><p className="mt-2 text-[#cfcfcf]">New designs and newly measured vehicles, a couple of emails a month.</p></div>
      <ActionForm action={subscribe} className="w-full max-w-md" clear hideOnOk><input type="hidden" name="source" value="home" /><label className="label" htmlFor="home-news">Email</label><div className="flex gap-2"><input id="home-news" name="email" type="email" required autoComplete="email" className="field" /><Submit>Sign up</Submit></div></ActionForm>
    </div></section>
  </>;
}
