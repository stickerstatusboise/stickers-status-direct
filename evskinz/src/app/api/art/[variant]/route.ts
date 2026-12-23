import { isUuid } from "@/lib/art/doc";
import { patternSvg } from "@/lib/art/patterns";
import { getVariantArt } from "@/server/catalog";
import { getDb } from "@/server/db/client";
import { svgResponse } from "@/server/render";

/** The artwork of one design color, for thumbnails and scene previews */
export async function GET(req: Request, { params }: { params: Promise<{ variant: string }> }) {
  const { variant } = await params;
  const v = isUuid(variant) ? await getVariantArt(await getDb(), variant) : null;
  if (!v) return new Response("Not found", { status: 404 });
  if (v.art.file) return Response.redirect(new URL(`/api/files/${v.art.file.id}`, req.url), 307);
  return svgResponse(patternSvg(v.art.pattern!, v.art.colors), "public, max-age=300, stale-while-revalidate=86400");
}
