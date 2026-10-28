import { useEffect, useState } from "react";
import { authoredSheets } from "./authoredSheetSet";
import { issueHistory } from "./issueHistory";
import type { ArchitectProject } from "./model";
import { addReference, readSheetReferences, referenceStatus, saveSheetReferences, type SheetReferenceSession } from "./sheetReferenceRules";

const store = (): Storage | null => { try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; } };

/** Drawing sheets > Cross-sheet references: explicit references from the active sheet to another sheet or to one of its issued revisions. */
export function SheetReferences({ project, onOpen }: { project: ArchitectProject; onOpen: (toSheetId: string, toIssueId: string | null) => void }) {
  const set = authoredSheets(project), active = set.sheets.find(s => s.id === set.activeId)!;
  const issues = issueHistory(project);
  const [session, setSession] = useState<SheetReferenceSession | null>(null);
  const [label, setLabel] = useState(""), [target, setTarget] = useState(""), [revision, setRevision] = useState("live"), [message, setMessage] = useState("");
  useEffect(() => { const s = store(); setSession(s ? readSheetReferences(s, project.id) : null); setMessage(""); }, [project.id]);
  const targets = set.sheets.filter(s => s.id !== active.id || issues.some(i => i.sheets.some(x => x.sheetId === s.id)));
  const chosen = target || (targets[0]?.id ?? "");
  const revisions = issues.filter(i => i.sheets.some(x => x.sheetId === chosen));
  const mine = (session?.value ?? []).filter(r => r.fromSheetId === active.id);
  /** True when the references were written. A refused save leaves the form as it is, so what was typed is not lost. */
  function mutate(next: ReturnType<typeof addReference>): boolean {
    const s = store();
    if (!s || !session) return false;
    const saved = saveSheetReferences(s, session, next);
    setSession(saved);
    setMessage(saved.error ?? "Saved.");
    return saved.error === null;
  }
  /** After another window changed the references: read the saved copy again so the form comes back. */
  function reload() { const s = store(); setSession(s ? readSheetReferences(s, project.id) : null); setMessage(""); }
  function add() {
    if (!session) return;
    try {
      if (mutate(addReference(session.value, { label, fromSheetId: active.id, toSheetId: chosen, toIssueId: revision === "live" ? null : revision }))) setLabel("");
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
  }
  return (
    <section className="arch-sheet-references" aria-label="Cross-sheet references">
      <h3>Cross-sheet references</h3>
      <p>References from <strong>{active.name}</strong> to another sheet or to one of its issued revisions. Opening one shows that sheet at that revision. Place a reference on the sheet (Callouts on this sheet) to print it as a callout. In an issued PDF set, a callout to another sheet of that issue is a link.</p>
      {session?.blocked && <p role="alert">{session.error} <button onClick={reload}>Reload saved references</button></p>}
      {mine.length === 0 && !session?.blocked && <p>No references from this sheet yet.</p>}
      {mine.length > 0 && <ul>{mine.map(ref => {
        const status = referenceStatus(project, ref);
        const to = set.sheets.find(s => s.id === ref.toSheetId);
        return <li key={ref.id} data-reference-state={status.state}>
          <strong>{ref.label}</strong> to {to?.name ?? "a sheet that is gone"}{ref.toIssueId ? " (issued revision)" : " (live sheet)"}
          <br /><span className={`arch-reference-status arch-reference-${status.state}`}>{status.state === "ok" ? "" : status.state === "superseded" ? "Superseded target: " : "Cannot open: "}{status.text}</span>
          <span className="arch-sheet-actions">
            <button disabled={status.state === "missing" || status.state === "archived"} onClick={() => onOpen(ref.toSheetId, ref.toIssueId)}>Open {ref.label}</button>
            <button disabled={!session || session.blocked} onClick={() => mutate(session!.value.filter(r => r.id !== ref.id))}>Remove {ref.label}</button>
          </span>
        </li>;
      })}</ul>}
      {session && !session.blocked && <div className="arch-sheet-actions">
        <label>Label<input aria-label="Reference label" value={label} maxLength={60} placeholder="e.g. Detail 3" onChange={e => setLabel(e.target.value)} /></label>
        <label>Points to<select aria-label="Reference target sheet" value={chosen} onChange={e => { setTarget(e.target.value); setRevision("live"); }}>{targets.map(s => <option key={s.id} value={s.id}>{s.name}{s.archived ? " (archived)" : ""}</option>)}</select></label>
        <label>Revision<select aria-label="Reference target revision" value={revision} onChange={e => setRevision(e.target.value)}><option value="live">Live sheet</option>{revisions.map(i => <option key={i.id} value={i.id}>Rev {i.designRevision} - {i.purpose}{i.sheets.find(x => x.sheetId === chosen)?.status === "superseded" ? " (superseded)" : ""}</option>)}</select></label>
        <button disabled={!targets.length} onClick={add}>Add reference</button>
      </div>}
      {message && (session?.error && !session.blocked ? <p role="alert">{message}</p> : <p role="status">{message}</p>)}
    </section>
  );
}
