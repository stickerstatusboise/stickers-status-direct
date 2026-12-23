import { eq } from "drizzle-orm";
import { isUuid } from "@/lib/art/doc";
import { getActor } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import { files } from "@/server/db/schema";
import { canOpen } from "@/server/files";
import { getStorage, streamBody } from "@/server/storage";

/** Shows a file's web preview, or with ?original=1 downloads the real file if this person is allowed to. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, db = await getDb();
  const [f] = isUuid(id) ? await db.select().from(files).where(eq(files.id, id)) : [];
  const original = new URL(req.url).searchParams.has("original") || !f?.previewPath;
  if (!f || !(await canOpen(db, f, await getActor(), original))) return new Response("Not found", { status: 404 });
  const b = await getStorage().read(original ? f.path : f.previewPath!);
  if (!b?.length) return new Response("Not found", { status: 404 });
  const inline = !original || f.mime === "application/pdf";
  return new Response(streamBody(b), { headers: {
    "Content-Type": original ? f.mime : "image/webp", "Cache-Control": f.isPublic && !original ? "public, max-age=31536000, immutable" : "private, max-age=300", "Content-Security-Policy": "default-src 'none'; sandbox",
    "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(f.name)}`,
  } });
}
