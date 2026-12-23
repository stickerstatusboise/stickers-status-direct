/** File storage: one private Supabase bucket, or a folder on disk for local development. */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

export const BUCKET = "evskinz";
export interface Storage {
  /** Where the browser sends the file. Big files go straight to storage, not through our server. */
  uploadUrl(p: string, fileId: string): Promise<string>;
  read(p: string): Promise<Uint8Array | null>;
  write(p: string, data: Uint8Array, mime: string): Promise<void>;
}

export function supabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
}
export const storageReady = () => !!supabaseAdmin() || process.env.NODE_ENV === "development";

export function getStorage(): Storage {
  const sb = supabaseAdmin();
  if (sb) {
    const b = sb.storage.from(BUCKET);
    return {
      async uploadUrl(p) { const { data, error } = await b.createSignedUploadUrl(p); if (error || !data) throw new Error(`Couldn't start upload: ${error?.message}`); return data.signedUrl; },
      async read(p) { const { data } = await b.download(p); return data ? new Uint8Array(await data.arrayBuffer()) : null; },
      async write(p, bytes, contentType) { const { error } = await b.upload(p, bytes, { contentType, upsert: true }); if (error) throw new Error(error.message); },
    };
  }
  // Built-in designs need no files, so only actual reads and writes fail when storage isn't connected
  if (process.env.NODE_ENV !== "development") { const off = async (): Promise<never> => { throw new Error("File storage isn't set up: add SUPABASE_SERVICE_ROLE_KEY."); }; return { uploadUrl: off, read: off, write: off }; }
  return diskStorage(path.join(process.cwd(), ".data", "storage"));
}
export function diskStorage(root: string): Storage {
  const at = (p: string) => { const f = path.join(/*turbopackIgnore: true*/ root, p); if (!f.startsWith(root + path.sep)) throw new Error("Bad path"); return f; };
  return {
    uploadUrl: async (_p, id) => `/api/uploads/${id}`,
    read: async (p) => new Uint8Array(await readFile(at(p)).catch(() => Buffer.alloc(0))).slice() || null,
    write: async (p, data) => { await mkdir(path.dirname(at(p)), { recursive: true }); await writeFile(at(p), data); },
  };
}
export async function ensureBucket() {
  const sb = supabaseAdmin();
  if (!sb) return false;
  const { data } = await sb.storage.getBucket(BUCKET);
  if (!data) { const { error } = await sb.storage.createBucket(BUCKET, { public: false }); if (error && !/exists/i.test(error.message)) throw new Error(error.message); }
  return true;
}
/** Sends bytes in chunks. Hosts such as Vercel cap how big an unstreamed response can be. */
export const streamBody = (b: Uint8Array) => { let at = 0; return new ReadableStream<Uint8Array>({ pull(c) { if (at >= b.length) return c.close(); c.enqueue(b.subarray(at, (at += 1 << 20))); } }); };
