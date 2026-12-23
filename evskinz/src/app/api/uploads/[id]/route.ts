import { eq } from "drizzle-orm";
import { isUuid } from "@/lib/art/doc";
import { getActor } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import { files } from "@/server/db/schema";
import { isDev } from "@/server/env";
import { friendly } from "@/server/errors";
import { finishUpload, owns, RULES } from "@/server/files";
import { getStorage, supabaseAdmin } from "@/server/storage";

type C = { params: Promise<{ id: string }> };

/** Step 3: the bytes are in storage; check them. */
export async function POST(_req: Request, { params }: C) {
  try {
    const { id } = await params;
    if (!isUuid(id)) return Response.json({ error: "Upload not found." }, { status: 404 });
    const f = await finishUpload(await getDb(), getStorage(), await getActor(), id);
    return Response.json({ id: f.id, name: f.name, w: f.widthPx, h: f.heightPx });
  } catch (e) { return Response.json({ error: friendly(e) }, { status: 400 }); }
}

/** Step 2 on a developer's computer only. In production the browser sends files straight to Supabase Storage. */
export async function PUT(req: Request, { params }: C) {
  if (!isDev() || supabaseAdmin()) return new Response("Not found", { status: 404 });
  const { id } = await params, db = await getDb();
  const [f] = isUuid(id) ? await db.select().from(files).where(eq(files.id, id)) : [];
  if (!f || f.status !== "pending" || !owns(f, await getActor())) return new Response("Not found", { status: 404 });
  const b = new Uint8Array(await req.arrayBuffer());
  if (b.length > RULES[f.purpose].max) return new Response("Too big", { status: 413 });
  await getStorage().write(f.path, b, f.mime);
  return new Response(null, { status: 204 });
}
