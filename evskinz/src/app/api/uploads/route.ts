import { ensureActor, clientIp } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import { friendly } from "@/server/errors";
import { startUpload } from "@/server/files";
import { rateLimit } from "@/server/limits";
import { getStorage, storageReady } from "@/server/storage";

export async function POST(req: Request) {
  try {
    if (!storageReady()) return Response.json({ error: "Uploads aren't switched on yet." }, { status: 503 });
    const db = await getDb(), actor = await ensureActor();
    if (!actor.customer) await rateLimit(db, `upload:${await clientIp()}`, 60, 60);
    return Response.json(await startUpload(db, getStorage(), actor, await req.json().catch(() => ({}))));
  } catch (e) { return Response.json({ error: friendly(e) }, { status: 400 }); }
}
