import type { MetadataRoute } from "next";
import { siteUrl } from "@/server/env";
export default function robots(): MetadataRoute.Robots { return { rules: { userAgent: "*", allow: ["/", "/api/art/"], disallow: ["/admin", "/account", "/cart", "/checkout", "/studio", "/login", "/api/"] }, sitemap: `${siteUrl()}/sitemap.xml` }; }
