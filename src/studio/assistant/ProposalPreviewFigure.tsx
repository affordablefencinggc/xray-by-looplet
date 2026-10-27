import { DrawingPrimitives } from '../architect/DrawingPrimitives';
import { drawingBounds } from '../architect/sheets';
import type { ProposalPreview } from './proposalPreview';

/**
 * X-12: the picture and the words under it in the permission prompt. Nothing is clickable: it is only there to be read
 * before Allow once, Allow for this chat or Deny.
 */
export function ProposalPreviewFigure({ preview }: { preview: ProposalPreview }) {
  if (preview.status === 'refused')
    return <p className="assistant-proposal-refusal" data-preview-status="refused">If you allow this, the app will refuse it: {preview.reason} Nothing would change.</p>;
  const bounds = drawingBounds(preview.items);
  const viewBox = `${bounds.min[0] - 500} ${bounds.min[1] - 500} ${bounds.max[0] - bounds.min[0] + 1000} ${bounds.max[1] - bounds.min[1] + 1000}`;
  const level = preview.levelCount > 1 ? ` on ${preview.levelName}` : '';
  return <figure className="assistant-proposal-preview" data-preview-status="ready" data-preview-added={preview.added} data-preview-changed={preview.changed} data-preview-removed={preview.removed}>
    <svg role="img" aria-label={`Plan${level} after the proposed change: ${preview.headline}`} viewBox={viewBox} preserveAspectRatio="xMidYMid meet">
      <DrawingPrimitives items={preview.items} />
    </svg>
    <figcaption><strong>If allowed: {preview.headline}{level}.</strong> Green is new or changed, red dashed is removed, grey is as it is now. Nothing changes until you choose.</figcaption>
  </figure>;
}
