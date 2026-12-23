"use client";
import { useEffect, useId, useRef, useState } from "react";
import { uploadFile, type Uploaded } from "./upload";

/** Uploads as soon as a file is picked and puts the file id(s) in a hidden field. */
export function FilePicker({ name, purpose, label, accept, hint, multiple, max = 1, onChange }: { name: string; purpose: string; label: string; accept: string; hint?: string; multiple?: boolean; max?: number; onChange?: (f: Uploaded[]) => void }) {
  const id = useId(), input = useRef<HTMLInputElement>(null);
  const [done, setDone] = useState<Uploaded[]>([]), [busy, setBusy] = useState<string | null>(null), [error, setError] = useState<string | null>(null);
  // The browser refuses to send the form until the upload is done
  useEffect(() => { input.current?.setCustomValidity(busy ? "Wait for the upload to finish." : ""); }, [busy]);
  const update = (f: Uploaded[]) => { setDone(f); onChange?.(f); };
  async function pick(list: FileList | null) {
    if (!list?.length || busy) return;
    setError(null);
    let have = multiple ? done : [];
    for (const f of Array.from(list).slice(0, multiple ? max - have.length : 1)) {
      try { setBusy(`Uploading ${f.name}…`); have = [...have, await uploadFile(f, purpose, (p) => setBusy(p < 100 ? `Uploading ${f.name}, ${p}%` : `Checking ${f.name}…`))]; update(have); }
      catch (e) { setError(`${f.name}: ${(e as Error).message}`); }
    }
    setBusy(null);
  }
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <input ref={input} id={id} type="file" accept={accept} multiple={multiple} disabled={multiple && done.length >= max} onChange={(e) => { void pick(e.target.files); e.target.value = ""; }} className="field file:mr-3 file:border-0 file:bg-edge file:text-white file:px-3 file:py-1.5 file:font-semibold" />
      {hint && <p className="hint mt-1">{hint}</p>}
      <div aria-live="polite">
        {busy && <p className="mt-2 text-volt">{busy}</p>}
        {error && <p className="mt-2 text-red-300">{error}</p>}
        {done.map((f) => <p key={f.id} className="mt-2 flex items-center justify-between gap-3 bg-pit px-3 py-2"><span className="truncate">{f.name}{f.w ? <span className="hint"> · {f.w} × {f.h} px</span> : null}</span><button type="button" className="link text-sm" onClick={() => update(done.filter((x) => x.id !== f.id))}>Remove</button></p>)}
      </div>
      {done.map((f) => <input key={f.id} type="hidden" name={name} value={f.id} />)}
    </div>
  );
}
