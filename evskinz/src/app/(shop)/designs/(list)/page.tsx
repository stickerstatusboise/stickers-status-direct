import type { Metadata } from "next";
import { DesignBrowser } from "@/components/shop/DesignBrowser";
export const metadata: Metadata = { title: "Design collections", description: "Browse original EVSkinz graphics: camo, topographic, lightning, mountains, motorsport, retro and more. Every design fits every location we cut.", alternates: { canonical: "/designs" } };
export default async function Designs({ searchParams }: { searchParams: Promise<{ q?: string | string[]; sort?: string | string[] }> }) {
  const p = await searchParams;
  return <div className="wrap py-12"><h1>Design collections</h1><p className="mt-3 max-w-2xl text-lg text-[#d6d6d6]">Original artwork, drawn as vectors and scaled to your template.</p><DesignBrowser q={String(p.q ?? "").slice(0, 80)} sort={String(p.sort ?? "")} /></div>;
}
