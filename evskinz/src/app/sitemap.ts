import type { MetadataRoute } from "next";
import { activeLocations, listCollections, listDesigns, listProducts } from "@/server/catalog";
import { getDb } from "@/server/db/client";
import { siteUrl } from "@/server/env";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const db = await getDb(), [p, l, c, d] = await Promise.all([listProducts(db), activeLocations(db), listCollections(db), listDesigns(db)]);
  const paths = ["", "/shop", "/locations", "/designs", "/create", "/custom", "/gallery", "/installation", "/about", "/faq", "/contact", "/shipping-returns", ...l.filter((x) => x.status === "active").map((x) => `/locations/${x.slug}`), ...c.map((x) => `/collections/${x.slug}`), ...d.map((x) => `/designs/${x.slug}`), ...p.flatMap((x) => [`/shop/${x.model.makeSlug}/${x.model.slug}`, `/shop/${x.model.makeSlug}/${x.model.slug}/${x.location.slug}`]), ...p.filter((x) => !x.isDemo).map((x) => `/products/${x.slug}`)];
  return [...new Set(paths)].map((u) => ({ url: siteUrl() + u }));
}
