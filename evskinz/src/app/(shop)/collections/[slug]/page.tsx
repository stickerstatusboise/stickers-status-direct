import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DesignBrowser } from "@/components/shop/DesignBrowser";
import { listCollections } from "@/server/catalog";
import { getDb } from "@/server/db/client";

type P = { params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string | string[]; sort?: string | string[] }> };
const find = async (slug: string) => (await listCollections(await getDb())).find((c) => c.slug === slug);
export async function generateMetadata({ params }: P): Promise<Metadata> { const c = await find((await params).slug); return c ? { title: `${c.name} EV skins`, description: `${c.description} Original designs for frunk, B-pillar and door jamb skins.`, alternates: { canonical: `/collections/${c.slug}` } } : {}; }
export default async function Collection({ params, searchParams }: P) {
  const c = await find((await params).slug), p = await searchParams;
  if (!c) notFound();
  return <div className="wrap py-12"><h1>{c.name}</h1><p className="mt-3 text-lg text-[#d6d6d6]">{c.description}</p><DesignBrowser collection={c.slug} q={String(p.q ?? "").slice(0, 80)} sort={String(p.sort ?? "")} /></div>;
}
