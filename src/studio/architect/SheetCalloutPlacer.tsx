import { useState } from "react";
import type { ArchitectProject } from "./model";
import { clampCalloutPlacements, removeCalloutPlacement } from "./sheetCalloutPlacements";
import { paperSize } from "./sheets";
import { shiftNote } from "./sheetCalloutSpacing";
import { activeSheetCallouts, type SheetCalloutData } from "./useSheetCallouts";
import "./sheetCallouts.css";

/**
 * Drawing sheets > Callouts on this sheet (D-12): each cross-sheet reference made on the active sheet can be placed on the paper, where it prints as a
 * detail callout (a bubble naming the reference and the sheet it points to) in the exported PDF. In an issue-set PDF a callout to another sheet of the
 * same issue opens that sheet's page. Where a callout is placed is part of the design: it is saved, backed up and undone with it.
 */
export function SheetCalloutPlacer({
  project,
  sheetId,
  data,
  placing,
  onPlacing,
  onChange,
  disabled = false,
}: {
  project: ArchitectProject;
  sheetId: string;
  data: SheetCalloutData;
  placing: string | null;
  onPlacing: (referenceId: string | null) => void;
  onChange: (p: ArchitectProject) => boolean;
  disabled?: boolean;
}) {
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const mine = data.references.filter((r) => r.fromSheetId === sheetId);
  // Where each callout prints: a callout that would print on top of another prints at the nearest clear place (sheetCalloutSpacing.ts), and the person is told.
  const printed = new Map(activeSheetCallouts(project, data).map((c) => [c.referenceId, c]));
  // Where the callout is on the sheet: a saved place beyond this paper (a design saved before the paper was made smaller) prints at the nearest place inside its frame, and that is the place shown.
  const placeOf = (referenceId: string) => {
    const saved = data.placements.find((p) => p.referenceId === referenceId);
    return saved ? clampCalloutPlacements([saved], new Set([referenceId]), paperSize(project)).list[0] : undefined;
  };

  function remove(referenceId: string, label: string) {
    const next = structuredClone(project), left = removeCalloutPlacement(project.calloutPlacements ?? [], referenceId);
    if (left.length) next.calloutPlacements = left;
    else delete next.calloutPlacements;
    if (onChange(next)) {
      if (placing === referenceId) onPlacing(null);
      setMessage({ kind: "ok", text: `${label} is no longer printed on this sheet.` });
    } else setMessage({ kind: "error", text: "The callout was not removed. Resolve the design storage error, then retry." });
  }

  return (
    <section className="arch-sheet-callouts" aria-label="Callouts on this sheet" data-testid="sheet-callouts">
      <h3>Callouts on this sheet</h3>
      <p>
        Place a reference on the paper and it prints as a detail callout: a bubble with its tag, the sheet it points to and, if it is pinned, the issued
        revision. In an issued PDF set, a callout to another sheet of that issue opens its page.
      </p>
      {data.problem && <p role="alert">{data.problem}</p>}
      {mine.length === 0 && !data.problem && <p>This sheet has no references to place yet. Add one above.</p>}
      {mine.length > 0 && (
        <ul>
          {mine.map((ref) => {
            const at = placeOf(ref.id), armed = placing === ref.id, shown = printed.get(ref.id);
            return (
              <li key={ref.id} data-callout-reference={ref.id} data-placed={at ? "yes" : "no"}>
                <span className="arch-callout-name">
                  <strong>{ref.label}</strong>
                  <small>{at ? `Placed ${Math.round(at.x)} mm across, ${Math.round(at.y)} mm down` : "Not placed: it is not printed on the sheet"}</small>
                  {shown?.placedAt && <small data-callout-spacing="moved">{shiftNote(shown.placedAt, shown)}</small>}
                  {shown?.crowded && <small role="alert" data-callout-spacing="crowded">There is no clear place left on this paper, so it prints on top of another callout. Remove one, or use a larger paper.</small>}
                </span>
                <span className="arch-sheet-actions">
                  <button type="button" disabled={disabled || Boolean(data.problem)} aria-pressed={armed} onClick={() => { onPlacing(armed ? null : ref.id); setMessage(null); }}>
                    {armed ? `Cancel placing ${ref.label}` : at ? `Move ${ref.label}` : `Place ${ref.label} on the sheet`}
                  </button>
                  <button type="button" disabled={disabled || !at || Boolean(data.problem)} aria-label={`Remove ${ref.label} from the sheet`} onClick={() => remove(ref.id, ref.label)}>
                    Remove from sheet
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {placing && <p role="status" className="arch-callout-armed">Click on the paper below where this callout goes. Keep it inside the frame, above the title block.</p>}
      {message && <p role={message.kind === "error" ? "alert" : "status"} className={`arch-callout-message is-${message.kind}`}>{message.text}</p>}
    </section>
  );
}
