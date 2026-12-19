import "server-only";
import type { FileRow } from "./queries";
import { storageConfigured, supabaseStorage } from "./storage";

export interface ProofFileView {
  url: string;
  ext: string;
  name: string;
  downloadHref: string;
}

/** A one-hour private link to show an uploaded proof on the page. Null for sample proofs or when storage is off. */
export async function proofFileView(file: FileRow | null | undefined): Promise<ProofFileView | null> {
  if (!file || file.sampleArt || file.status !== "ready" || !storageConfigured()) return null;
  try {
    const url = await supabaseStorage().viewUrl(file.bucket, file.path, 3600);
    return {
      url,
      ext: file.ext,
      name: file.originalName,
      downloadHref: `/api/files/${file.id}/download`,
    };
  } catch (e) {
    console.error("proof view link failed", e);
    return null;
  }
}
