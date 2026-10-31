import { useState } from "react";
import { authoredSheets } from "./authoredSheetSet";
import type { ArchitectProject } from "./model";
import { targetViewports } from "./sheetDetailTargets";
import { defaultFromSheet, fromSheetOptions, nextDetailLabel } from "./sheetViewReference";
import "./sheetViewPicker.css";

export type ViewPick = { fromSheetId: string; label: string };

/**
 * Drawing sheets > Reference a view (D-12): a reference made by clicking a view on the paper. Choose the sheet the reference is made from (where its callout is placed) and its label, press Pick a view on the paper, and
 * click the view: the reference points at that view of the sheet being shown. It is made the same way as one from the form (a live reference, saved with the design, one Undo), and is not placed yet: the panel says so
 * and offers to open the sheet it is made from, where Callouts on this sheet places it.
 */
export function SheetViewPicker({ project, shownSheetId, picking, onPicking, madeId, onOpenSheet, disabled = false }: { project: ArchitectProject; shownSheetId: string; picking: ViewPick | null; onPicking: (pick: ViewPick | null) => void; madeId: string | null; onOpenSheet: (sheetId: string) => void; disabled?: boolean }) {
  const options = fromSheetOptions(project), shown = authoredSheets(project).sheets.find((sheet) => sheet.id === shownSheetId);
  const [from, setFrom] = useState(""), [label, setLabel] = useState("");
  const fromId = options.some((sheet) => sheet.id === from) ? from : (defaultFromSheet(project, shownSheetId) ?? "");
  const suggested = fromId ? nextDetailLabel(project, fromId) : "Detail 1";
  const made = madeId ? (project.sheetReferences ?? []).find((ref) => ref.id === madeId) : undefined;
  const madeFrom = made ? options.find((sheet) => sheet.id === made.fromSheetId) : undefined;
  const madeView = made?.toViewportId ? targetViewports(project, made.toSheetId, null).find((view) => view.id === made.toViewportId)?.label : undefined;
  return (
    <section className="arch-sheet-view-picker" aria-label="Reference a view" data-testid="sheet-view-picker">
      <h3>Reference a view</h3>
      <p>
        Click a view on this paper to make a reference to it. Choose the sheet the reference is made from, where its callout will go, and a label. The reference is made now; place its callout on the paper of that sheet.
      </p>
      <div className="arch-sheet-actions">
        <label>
          Reference made from
          <select aria-label="Reference made from sheet" value={fromId} disabled={disabled || options.length === 0} onChange={(event) => { setFrom(event.target.value); if (picking) onPicking({ ...picking, fromSheetId: event.target.value }); }}>
            {options.map((sheet) => <option key={sheet.id} value={sheet.id}>{sheet.name}{sheet.id === shownSheetId ? " (this sheet)" : ""}</option>)}
          </select>
        </label>
        <label>
          Label
          <input aria-label="View reference label" value={label} maxLength={60} placeholder={suggested} disabled={disabled} onChange={(event) => { setLabel(event.target.value); if (picking) onPicking({ ...picking, label: event.target.value.trim() || suggested }); }} />
        </label>
        <button type="button" aria-pressed={Boolean(picking)} disabled={disabled || !fromId} onClick={() => onPicking(picking ? null : { fromSheetId: fromId, label: label.trim() || suggested })}>
          {picking ? "Cancel picking" : "Pick a view on the paper"}
        </button>
      </div>
      {picking && <p role="status" className="arch-view-picking">Click a view on the paper to make {picking.label} from {options.find((sheet) => sheet.id === picking.fromSheetId)?.name ?? "that sheet"} to it.</p>}
      {made && madeFrom && shown && !picking && (
        <p role="status" className="arch-view-made" data-view-reference={made.id}>
          {made.label} now points from {madeFrom.name} to {madeView ?? "a view"} on {shown.name}. It is not placed on any paper yet.{" "}
          {madeFrom.id !== shownSheetId && <button type="button" onClick={() => onOpenSheet(madeFrom.id)}>Open {madeFrom.name} to place it</button>}
        </p>
      )}
    </section>
  );
}
