export interface Uploaded { id: string; name: string; w: number | null; h: number | null }

/** Ask the server for a place to put the file, send it there directly, then have the server check it. */
export async function uploadFile(file: File, purpose: string, onProgress?: (pct: number) => void): Promise<Uploaded> {
  const json = async (r: Response) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error ?? "The upload didn't work. Please try again."); return d; };
  const start = await json(await fetch("/api/uploads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ purpose, name: file.name, size: file.size }) }));
  await new Promise<void>((res, rej) => {
    const x = new XMLHttpRequest();
    x.open("PUT", start.url);
    x.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    x.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
    x.onload = () => (x.status < 300 ? res() : rej(new Error("The upload didn't work. Please try again.")));
    x.onerror = () => rej(new Error("The connection dropped. Please try again."));
    x.send(file);
  });
  return json(await fetch(`/api/uploads/${start.id}`, { method: "POST" }));
}
