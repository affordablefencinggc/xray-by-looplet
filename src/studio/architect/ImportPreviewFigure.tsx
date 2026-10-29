import { DrawingPrimitives } from "./DrawingPrimitives";
import type { ImportPreview } from "./importPreview";
import "./importPreview.css";

/** I-13: the drawing a CAD import would bring, with what it holds and what was skipped, shown in the confirmation before anything is replaced. */
export function ImportPreviewFigure({ preview }: { preview: ImportPreview }) {
  const e = preview.extent, pad = e ? Math.max(e.widthMm, e.heightMm, 1000) * 0.05 : 0;
  return (
    <figure className="import-preview" data-import-preview={preview.kind} aria-label={`What this ${preview.source} would import`}>
      {e ? (
        <svg viewBox={`${e.min[0] - pad} ${e.min[1] - pad} ${e.widthMm + 2 * pad} ${e.heightMm + 2 * pad}`} role="img" aria-label={`${preview.source} drawing, ${e.widthMm} by ${e.heightMm} mm`} preserveAspectRatio="xMidYMid meet">
          <DrawingPrimitives items={preview.items} />
        </svg>
      ) : <p>Nothing drawable.</p>}
      <figcaption>
        <p data-import-kind={preview.kind}>{preview.kind === "design" ? `This ${preview.source} restores an X-Ray design.` : `This ${preview.source} becomes reference geometry, not walls or rooms.`}{e ? ` Extent ${e.widthMm.toLocaleString("en-AU")} x ${e.heightMm.toLocaleString("en-AU")} mm.` : ""}</p>
        <ul className="import-preview-holds">{preview.holds.map((h) => <li key={h.label} data-holds={h.label}><strong>{h.count}</strong> {h.label}</li>)}</ul>
        {preview.skipped.length > 0 && <>
          <p className="import-preview-heading">Not imported</p>
          <ul data-import-skipped="">{preview.skipped.map((s) => <li key={s}>{s}</li>)}</ul>
        </>}
        <p className="import-preview-replaces">{preview.replaces}</p>
      </figcaption>
    </figure>
  );
}
