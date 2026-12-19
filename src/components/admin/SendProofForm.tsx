"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { sendProofAction } from "@/app/(staff)/admin/actions";
import { uploadProof } from "@/components/configurator/upload-client";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { fmtSize } from "@/lib/format";

/** Upload a proof file (PDF, PNG or JPG) and send it to the customer as the next version. */
export function SendProofForm({ number, version, revising }: { number: string; version: number; revising: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{
    name: string;
    size: number;
    preview: string | null;
    fileId: string | null;
    progress: number;
  } | null>(null);
  const [message, setMessage] = useState(revising ? "Updated with your changes. Take a look!" : "");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();

  async function pick(f: File | undefined) {
    if (!f) return;
    setErr("");
    const preview = f.type.startsWith("image/") ? URL.createObjectURL(f) : null;
    setFile({ name: f.name, size: f.size, preview, fileId: null, progress: 0 });
    const r = await uploadProof(f, number, (progress) => setFile((cur) => (cur ? { ...cur, progress } : cur)));
    if (!r.ok) {
      setErr(r.error);
      setFile(null);
      return;
    }
    setFile((cur) => (cur ? { ...cur, fileId: r.fileId, progress: 100 } : cur));
  }

  const send = () =>
    start(async () => {
      if (!file?.fileId) return setErr("Upload the proof file first.");
      const r = await sendProofAction(number, file.fileId, message);
      if (!r.ok) return setErr(r.error ?? "Couldn't send.");
      toast(`Proof v${version} sent`, "The customer gets an email and a notification.", "ok");
      setFile(null);
      router.refresh();
    });

  const uploading = !!file && !file.fileId;
  return (
    <div className="stack">
      <span className="lbl-s">
        Send {revising ? "revised" : "first"} proof (v{version})
      </span>
      <div className="row">
        <button type="button" className="btn btn-line btn-sm" onClick={() => input.current?.click()} disabled={uploading || pending}>
          <Icon name="upload" size={16} /> {file ? "Choose a different file" : "Upload proof file"}
        </button>
        <input
          ref={input}
          className="sr-only"
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
          aria-label="Proof file"
          onChange={(e) => {
            pick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <span className="small muted">PDF, PNG or JPG. Show the cut line and finished size on it.</span>
      </div>
      {file ? (
        <div className="pending-proof">
          <span className="pp-art">
            {/* eslint-disable-next-line @next/next/no-img-element -- local preview of the chosen file */}
            {file.preview ? <img src={file.preview} alt="" /> : <Icon name="file" size={26} />}
          </span>
          <div style={{ minWidth: 0 }}>
            <b style={{ wordBreak: "break-all" }}>{file.name}</b>
            <br />
            <span className="small muted">
              {fmtSize(file.size)} · {file.fileId ? `Ready to send as v${version}` : `Uploading… ${file.progress}%`}
            </span>
          </div>
        </div>
      ) : null}
      <div className="field">
        <label htmlFor="proof-msg">Message to customer</label>
        <textarea
          id="proof-msg"
          style={{ minHeight: 80 }}
          maxLength={2000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Here is your proof. Check spelling, colors and size."
        />
      </div>
      {err ? (
        <div className="form-err" role="alert">
          {err}
        </div>
      ) : null}
      <div>
        <button type="button" className="btn btn-red" onClick={send} disabled={!file?.fileId || pending}>
          {pending ? "Sending…" : "Send proof to customer"}
        </button>
      </div>
    </div>
  );
}
