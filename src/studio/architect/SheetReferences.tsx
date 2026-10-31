import { useState } from "react";
import { authoredSheets } from "./authoredSheetSet";
import { issueHistory } from "./issueHistory";
import type { ArchitectProject } from "./model";
import { addReference, referenceStatus } from "./sheetReferenceRules";
import { targetViewports } from "./sheetDetailTargets";
import "./sheetSectionTarget.css";

/** Drawing sheets > Cross-sheet references: explicit references from the active sheet to another sheet or to one of its issued revisions. They are part of the design, so Undo, Redo and a backup cover them. */
export function SheetReferences({ project, onOpen, onChange, notice }: { project: ArchitectProject; onOpen: (toSheetId: string, toIssueId: string | null, toViewportId?: string | null) => void; onChange: (next: ArchitectProject) => boolean; notice?: string }) {
  const set = authoredSheets(project), active = set.sheets.find(s => s.id === set.activeId)!;
  const issues = issueHistory(project);
  const [label, setLabel] = useState(""), [target, setTarget] = useState(""), [revision, setRevision] = useState("live"), [detail, setDetail] = useState(""), [message, setMessage] = useState(""), [asSection, setAsSection] = useState(false);
  const references = project.sheetReferences ?? [];
  /** The design has one section line: when a reference is already its target the form does not offer to make another. */
  const hasSection = references.some(r => r.section);
  const targets = set.sheets.filter(s => s.id !== active.id || issues.some(i => i.sheets.some(x => x.sheetId === s.id)));
  const chosen = target || (targets[0]?.id ?? "");
  const revisions = issues.filter(i => i.sheets.some(x => x.sheetId === chosen));
  const details = targetViewports(project, chosen, revision === "live" ? null : revision);
  const mine = references.filter(r => r.fromSheetId === active.id);
  /** True when the design was saved with the references. A refused save leaves the form as it is, so what was typed is not lost. */
  function mutate(next: ReturnType<typeof addReference>): boolean {
    const saved = onChange({ ...structuredClone(project), sheetReferences: next });
    setMessage(saved ? "Saved." : "The references were not saved. Resolve the design storage error, then retry.");
    return saved;
  }
  function add() {
    try {
      if (mutate(addReference(references, { label, fromSheetId: active.id, toSheetId: chosen, toIssueId: revision === "live" ? null : revision, toViewportId: details.some(d => d.id === detail) ? detail : null, section: asSection ? true : undefined }))) { setLabel(""); setDetail(""); setAsSection(false); }
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
  }
  return (
    <section className="arch-sheet-references" aria-label="Cross-sheet references">
      <h3>Cross-sheet references</h3>
      <p>References from <strong>{active.name}</strong> to another sheet or to one of its issued revisions. Opening one shows that sheet at that revision. Place a reference on the sheet (Callouts on this sheet) to print it as a callout. In an issued PDF set, a callout to another sheet of that issue is a link.</p>
      {notice && <p role="status">{notice}</p>}
      {mine.length === 0 && <p>No references from this sheet yet.</p>}
      {mine.length > 0 && <ul>{mine.map(ref => {
        const status = referenceStatus(project, ref);
        const to = set.sheets.find(s => s.id === ref.toSheetId);
        return <li key={ref.id} data-reference-state={status.state}>
          <strong>{ref.label}</strong>{ref.section ? " (target of the section line A-A)" : ""} to {to?.name ?? "a sheet that is gone"}{ref.toViewportId ? `, ${targetViewports(project, ref.toSheetId, ref.toIssueId).find(d => d.id === ref.toViewportId)?.label ?? "a detail that is gone"}` : ""}{ref.toIssueId ? " (issued revision)" : " (live sheet)"}
          <br /><span className={`arch-reference-status arch-reference-${status.state}`}>{status.state === "ok" ? "" : status.state === "superseded" ? "Superseded target: " : "Cannot open: "}{status.text}</span>
          <span className="arch-sheet-actions">
            <button disabled={status.state === "missing" || status.state === "archived"} onClick={() => onOpen(ref.toSheetId, ref.toIssueId, ref.toViewportId ?? null)}>Open {ref.label}</button>
            <button onClick={() => mutate(references.filter(r => r.id !== ref.id))}>Remove {ref.label}</button>
          </span>
        </li>;
      })}</ul>}
      <div className="arch-sheet-actions">
        <label className="arch-reference-section"><input type="checkbox" aria-label="Reference is the section line's target" checked={asSection} disabled={hasSection} title={hasSection ? "The design has one section line and its target is already set." : undefined} onChange={e => { setAsSection(e.target.checked); if (e.target.checked && !label.trim()) setLabel("Section A-A"); }} /> Target of the section line A-A</label>
        <label>Label<input aria-label="Reference label" value={label} maxLength={60} placeholder="e.g. Detail 3" onChange={e => setLabel(e.target.value)} /></label>
        <label>Points to<select aria-label="Reference target sheet" value={chosen} onChange={e => { setTarget(e.target.value); setRevision("live"); setDetail(""); }}>{targets.map(s => <option key={s.id} value={s.id}>{s.name}{s.archived ? " (archived)" : ""}</option>)}</select></label>
        <label>Revision<select aria-label="Reference target revision" value={revision} onChange={e => { setRevision(e.target.value); setDetail(""); }}><option value="live">Live sheet</option>{revisions.map(i => <option key={i.id} value={i.id}>Rev {i.designRevision} - {i.purpose}{i.sheets.find(x => x.sheetId === chosen)?.status === "superseded" ? " (superseded)" : ""}</option>)}</select></label>
        <label>Detail<select aria-label="Reference target detail" value={details.some(d => d.id === detail) ? detail : ""} onChange={e => setDetail(e.target.value)}><option value="">Whole sheet</option>{details.map(d => <option key={d.id} value={d.id}>{d.label}</option>)}</select></label>
        <button disabled={!targets.length} onClick={add}>Add reference</button>
      </div>
      {message && (message === "Saved." ? <p role="status">{message}</p> : <p role="alert">{message}</p>)}
    </section>
  );
}
