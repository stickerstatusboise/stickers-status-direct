import { StickerPreview } from "@/components/sticker/StickerPreview";
import { getMaterial, getShape, type ArtKey, type MaterialId, type ShapeId } from "@/lib/catalog";
import { clamp } from "@/lib/config";
import { fmtDT, fmtQty } from "@/lib/format";
import type { ProofFileView } from "@/server/proof-view";

/** Size of the drawn sticker inside the preview's 200px box (matches stickerSvg). */
function drawnSize(w: number, h: number, shape: string) {
  let r = clamp(h / w, 0.4, 2.5);
  if (shape === "circle" || shape === "square" || shape === "diecut") r = 1;
  let SW = 200;
  let SH = Math.round(200 * r);
  if (SH > 200) {
    SW = Math.round(200 / r);
    SH = 200;
  }
  return { SW, SH };
}

/** An uploaded proof file (image or PDF) inside the proof sheet frame. */
function UploadedProof({ file, version }: { file: ProofFileView; version: number }) {
  if (file.ext === "pdf")
    return (
      <>
        <iframe className="proof-pdf" src={`${file.url}#view=FitH`} title={`Proof version ${version} (PDF)`} />
        <p className="small" style={{ textAlign: "center", marginTop: 8 }}>
          <a className="link" href={file.url} target="_blank" rel="noopener noreferrer">
            Open the proof full screen
          </a>
        </p>
      </>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element -- private, short-lived link; next/image can't optimize it
    <img className="proof-file" src={file.url} alt={`Proof version ${version}`} />
  );
}

/**
 * Proof sheet: the proof on a grid with the cut line and dimensions, like a printed proof.
 * With an uploaded proof file, the file itself is shown (staff draw the cut line and sizes on it).
 */
export function ProofSheet({
  orderNumber,
  version,
  sentAt,
  art,
  item,
  file,
}: {
  file?: ProofFileView | null;
  orderNumber: string;
  version: number;
  sentAt: Date;
  art: ArtKey | null;
  item: { shape: string; material: string; widthIn: number; heightIn: number; qty: number };
}) {
  const { SW, SH } = drawnSize(item.widthIn, item.heightIn, item.shape);
  const vw = SW + 36;
  const vh = SH + 36;
  const px = (18 / vw) * 100;
  const py = (18 / vh) * 100;
  const rad = item.shape === "circle" || item.shape === "oval" ? "50%" : item.shape === "diecut" ? "18%" : "8%";
  return (
    <figure className="proof-sheet" style={{ margin: 0 }}>
      <div className="ps-head">
        <span>
          <b>PROOF v{version}</b> · {orderNumber}
        </span>
        <span>{fmtDT(sentAt)}</span>
      </div>
      {file ? (
        <div className="ps-stage">
          <UploadedProof file={file} version={version} />
        </div>
      ) : (
          <div className="ps-stage">
            <div className="ps-fig">
              <StickerPreview
                art={art ?? undefined}
                shape={item.shape as ShapeId}
                material={item.material as MaterialId}
                w={item.widthIn}
                h={item.heightIn}
                label={`Proof version ${version}`}
              />
              <span className="ps-cut" style={{ left: `${px}%`, right: `${px}%`, top: `${py}%`, bottom: `${py}%`, borderRadius: rad }} />
              <span className="ps-dw" style={{ left: `${px}%`, right: `${px}%` }}>
                <span>{item.widthIn.toFixed(2)} in</span>
              </span>
              <span className="ps-dh" style={{ top: `${py}%`, bottom: `${py}%` }}>
                <span>{item.heightIn.toFixed(2)} in</span>
              </span>
            </div>
          </div>
      )}
      <figcaption className="ps-foot">
        <span>
          {getShape(item.shape).name} · {getMaterial(item.material).name} · {fmtQty(item.qty)} pcs
        </span>
        <span>
          <i>- - -</i> cut line{item.shape === "diecut" ? " (follows outline)" : ""}
        </span>
      </figcaption>
    </figure>
  );
}
