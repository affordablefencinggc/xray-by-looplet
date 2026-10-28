import { useEffect, useRef, useState } from "react";
import { Download, FileSearch } from "lucide-react";
import { useStudio } from "./store";
import { activePlanForCurrentProject } from "./activePlanScope";
import { inspectPlanBytes } from "./documents";
import { createDefaultJob, fencingJobSchema } from "./domain.ts";
import { saveFencingJob } from "./persistence.ts";
import { switchProject } from "./assistant/projectSwitch.ts";
import { isProjectActivityBusy } from "./projectActivity.ts";
import { CONNECTION_SOURCE, CONNECTION_SCOPE, CONNECTION_EXCLUSIONS, CONNECTION_UNKNOWN, CONNECTION_EVIDENCE, TRIAL_CONNECTIONS,
  restoreTrial, saveTrial, trialExport, type TrialSession } from "./construction/connectionTrial";

export function OpenConnectionTrial() {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function open() {
    const before = useStudio.getState();
    let trialProjectCreated = false;
    setBusy(true); setError("");
    try {
      if (!before.persistenceHydrated || before.persistenceRecoveryBlocked || before.hydrationStatus !== "ready") {
        throw Error("Finish project recovery before opening the isolated trial.");
      }
      const response = await fetch(CONNECTION_SOURCE.localUrl);
      if (!response.ok) throw Error("The reference drawing could not be loaded.");
      const imported = await inspectPlanBytes({ name: "Thornton Fire Station 8 structural.pdf", bytes: new Uint8Array(await response.arrayBuffer()), source: "web" });
      if (imported.binary.sha256 !== CONNECTION_SOURCE.sha256) throw Error("Reference drawing identity does not match. Nothing was imported.");
      const current = useStudio.getState();
      if (current.job.id !== before.job.id || current.activePlanBinary !== before.activePlanBinary) throw Error("The active project or drawing changed while loading. Please try again.");
      const trialJobText = JSON.stringify(fencingJobSchema.parse({
        ...createDefaultJob(),
        name: "Structural connection trial — Thornton Fire Station 8",
      }));
      const switched = await switchProject(null, {
        store: { getState: () => useStudio.getState(), setState: (patch) => useStudio.setState(patch) },
        storage: localStorage,
        saveJob: (job, options) => saveFencingJob(job, undefined, options),
        busy: isProjectActivityBusy(),
        createJobText: () => trialJobText,
      });
      if (!switched.ok) throw Error(switched.error);
      trialProjectCreated = true;
      const isolated = useStudio.getState();
      if (isolated.job.id !== switched.target.id || isolated.job.id === before.job.id) {
        throw Error("The separate trial project could not be confirmed. Your original project was saved.");
      }
      await isolated.importPlan(imported);
      const completed = useStudio.getState();
      if (
        completed.job.id !== switched.target.id ||
        completed.activePlanProjectId !== switched.target.id ||
        completed.activePlanBinary?.sha256 !== CONNECTION_SOURCE.sha256
      ) {
        throw Error("The drawing did not finish importing into the separate trial project.");
      }
      completed.setPane("components");
    } catch (e) {
      const detail = e instanceof Error ? e.message : String(e);
      setError(trialProjectCreated
        ? `The separate trial project was created, but the reference drawing could not be imported: ${detail}`
        : detail);
    }
    finally { setBusy(false); }
  }
  return <div className="connection-trial-entry"><button className="pill" onClick={open} disabled={busy}><FileSearch size={16} />{busy ? "Creating separate trial project…" : "Open bolt-count trial in a separate project"}</button><span>Public reference drawing · your current project stays separate</span>{error && <p role="alert">{error}</p>}</div>;
}

export function ConnectionTrialPanel() {
  const s = useStudio(), projectId = s.job.id;
  const [session, setSession] = useState<TrialSession | null>(null);
  const [selected, setSelected] = useState(TRIAL_CONNECTIONS[0].id);
  const [note, setNote] = useState(""), [reviewed, setReviewed] = useState(false);
  const [view, setView] = useState(0), [message, setMessage] = useState("");
  useEffect(() => {
    // A project change must not leave A's review controls usable while B restores.
    setSession(null);
    setSelected(TRIAL_CONNECTIONS[0].id);
    setNote("");
    setReviewed(false);
    setView(0);
    setMessage("");
    setSession(restoreTrial(localStorage, projectId));
  }, [projectId]);
  const sessionIsCurrent = connectionTrialSessionIsCurrent(session, projectId);
  const saved = sessionIsCurrent && session ? session.value.reviews.find(r => r.id === selected) : undefined;
  // What the form held and what it was compared against at the last render: when the saved review is replaced (Retry restore after a failed save, or a newer
  // copy from another window) the person's unsaved text must not vanish. An unchanged saved review keeps the form as it is; a different one loads into the form
  // and the unsaved text is kept in view with a button to put it back.
  const formRef = useRef({ note, reviewed, savedNote: "", savedReviewed: false, savedId: "", savedRevision: -1, projectId: "" });
  formRef.current.note = note; formRef.current.reviewed = reviewed;
  const [unsaved, setUnsaved] = useState<{ note: string; reviewed: boolean } | null>(null);
  useEffect(() => {
    if (!sessionIsCurrent) return;
    const before = formRef.current;
    const sameReview = before.projectId === projectId && before.savedId === saved?.id;
    const wasDirty = sameReview && (before.note !== before.savedNote || before.reviewed !== before.savedReviewed);
    if (sameReview && saved && saved.revision === before.savedRevision && wasDirty) { /* the saved review is the same: keep what is being typed */ }
    else {
      if (wasDirty && saved && saved.revision !== before.savedRevision) setUnsaved({ note: before.note, reviewed: before.reviewed });
      else if (!sameReview) setUnsaved(null);
      setNote(saved?.note ?? "");
      setReviewed(saved?.reviewed ?? false);
    }
    formRef.current = { ...formRef.current, savedNote: saved?.note ?? "", savedReviewed: saved?.reviewed ?? false, savedId: saved?.id ?? "", savedRevision: saved?.revision ?? -1, projectId };
  }, [projectId, saved?.id, saved?.revision, sessionIsCurrent]);
  if (!sessionIsCurrent || !session || !saved) return <p role="status">Restoring connection review…</p>;
  const active = s.job.documents.find(d => d.id === s.job.activeDocumentId);
  const source = activePlanForCurrentProject(s);
  const sourceReady = active?.sha256 === CONNECTION_SOURCE.sha256 && source?.sha256 === CONNECTION_SOURCE.sha256 && source.documentId === active.id;
  function sourceStillCurrent() {
    const current = activePlanForCurrentProject(useStudio.getState());
    return Boolean(
      source && current && useStudio.getState().job.id === projectId &&
      current.documentId === source.documentId && current.sha256 === source.sha256,
    );
  }
  const dirty = note !== saved.note || reviewed !== saved.reviewed;
  const connection = TRIAL_CONNECTIONS.find(c => c.id === selected)!;
  const evidence = CONNECTION_EVIDENCE[view];
  function save() {
    if (!sessionIsCurrent || !session || !saved || !sourceReady || !sourceStillCurrent()) {
      setMessage("The project or original source changed. This review was not saved.");
      return;
    }
    const next = { ...session.value, reviews: session.value.reviews.map(r => r.id === selected ? { ...r, note, reviewed, revision: r.revision + 1 } : r) };
    const result = saveTrial(localStorage, session, next);
    setSession(result); setMessage(result.error ? "" : "Review saved to this project. It will survive reload.");
  }
  function exportCount() {
    if (!sessionIsCurrent || !session || session.blocked || dirty || !sourceReady || !sourceStillCurrent()) {
      if (!sourceStillCurrent()) setMessage("The project or original source changed. This count was not exported.");
      return;
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(trialExport(session.value), null, 2)], { type: "application/json" }));
    const link = document.createElement("a"); link.href = url; link.download = "thornton-roof-connection-count.json"; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <section className="source-takeoff connection-trial" aria-label="Structural connection counting trial">
    <header className="takeoff-heading"><div><span className="kicker">Source takeoff / connection trial</span><h1>Follow every bolt to the drawing</h1><p>Thornton Fire Station 8 · structural bid set · 27 September 2024 · low-rise test project</p></div>
      <button className="pill" disabled={session.blocked || dirty || !sourceReady} onClick={exportCount}><Download size={16} />Export connection count</button></header>
    <div className="takeoff-summary"><div><span>Interior beams traced</span><strong>8</strong><small>One selected roof span</small></div><div><span>Unique beam ends</span><strong>16</strong><small>Two ends per physical beam</small></div><div><span>Scheduled bolts</span><strong>32</strong><small>7/8″ diameter · ASTM A325N</small></div><div><span>Connections reviewed</span><strong>{session.value.reviews.filter(r => r.reviewed).length} / 16</strong><small>Preliminary until reviewed</small></div></div>
    <p className="takeoff-boundary"><b>Bounded count.</b> {CONNECTION_SCOPE}</p>
    {session.error && <div className="takeoff-notice" role="alert">{session.error}<button className="pill" onClick={() => { setSession(restoreTrial(localStorage, projectId)); setMessage(""); }}>Retry restore</button></div>}
    {!sourceReady && <p role="alert">Open the verified original drawing to review or export this count.</p>}
    <div className="connection-review-layout"><div className="connection-evidence-column">
      <figure className="connection-evidence"><div className="connection-image"><img src={`/sources/thornton-connection-trial/${evidence.id}.png`} alt={`${evidence.sheet}: ${evidence.title}`} />
        {view === 0 && TRIAL_CONNECTIONS.map(c => <button key={c.id} disabled={dirty} className="connection-marker" aria-label={`Inspect beam ${c.beam} ${c.end === "N" ? "north" : "south"} connection`} aria-pressed={selected === c.id} style={{ left: `${(c.point.x - .385) / .16 * 100}%`, top: `${(c.point.y - .452) / .091 * 100}%` }} onClick={() => { setSelected(c.id); setMessage(""); }}>{c.beam.slice(1)}{c.end}</button>)}
      </div><figcaption>{evidence.sheet} · PDF page {evidence.page} · {evidence.title}</figcaption></figure>
      <nav className="takeoff-filters" aria-label="Connection evidence">{CONNECTION_EVIDENCE.map((e, i) => <button className="pill" key={e.id} aria-pressed={view === i} onClick={() => setView(i)}>{e.title}</button>)}<button className="pill" disabled={!sourceReady || dirty} onClick={() => { s.setSheet(evidence.page - 1); s.setPane("sheets"); }}>Open full source sheet</button></nav>
      <div className="connection-beam-grid" aria-label="Physical beam ends">{TRIAL_CONNECTIONS.map(c => <button key={c.id} className="pill" disabled={dirty} aria-pressed={selected === c.id} onClick={() => { setSelected(c.id); setMessage(""); }}>Beam {c.beam} · {c.end}{session.value.reviews.find(r => r.id === c.id)?.reviewed ? " ✓" : ""}</button>)}</div>
      <div className="takeoff-boundary"><b>How the count is derived</b><p>8 beams × 2 ends × 2 bolts = 32 bolts. Detail 1/S5.1 uses the lesser nominal depth: W10 meeting W24 gives D = 10″. The 8–11″ row on S0.6 specifies two bolts. Repeated detail views are supporting evidence for the same connection.</p><p>{CONNECTION_EXCLUSIONS}</p></div>
    </div><aside className="takeoff-inspector" aria-label="Connection inspector"><span className="kicker">Physical connection</span><h2>Beam {connection.beam} · {connection.end === "N" ? "north" : "south"} end</h2><code className="takeoff-hash">{connection.id}</code><p>W10×22 to W24×94 · single shear plate<br /><b>2 × 7/8″ ASTM A325N bolts</b></p><p>Revision {saved.revision} · {saved.reviewed ? "Count reviewed" : "Needs review"}</p>
      <div className="takeoff-editor"><label>Review note<textarea aria-label="Review note" value={note} maxLength={2000} disabled={session.blocked || !sourceReady} onChange={e => { setNote(e.target.value); setReviewed(false); }} placeholder="Record the sheet and detail checked, and any exception." /></label><label className="takeoff-check"><input type="checkbox" checked={reviewed} disabled={session.blocked || !sourceReady || !note.trim()} onChange={e => setReviewed(e.target.checked)} />I checked this connection count against the source</label><div className="takeoff-actions"><button className="pill" disabled={session.blocked || !sourceReady || !dirty} onClick={save}>Save connection review</button>{dirty && <button className="pill" onClick={() => { setNote(saved.note); setReviewed(saved.reviewed); }}>Cancel edit</button>}</div></div>
      {unsaved && <div role="status" className="takeoff-notice" data-testid="connection-unsaved-text">The saved review changed while you were typing. Your unsaved text is kept here: <q>{unsaved.note}</q>{" "}<button className="pill" onClick={() => { setNote(unsaved.note); setReviewed(unsaved.reviewed); setUnsaved(null); }}>Put my text back in the form</button><button className="pill" onClick={() => setUnsaved(null)}>Discard it</button></div>}
      {session.error && <p role="alert" className="takeoff-warning" data-testid="connection-save-failure">{session.error}</p>}
      <p role="status" className="takeoff-save-status">{dirty ? "Unsaved review — save or cancel before selecting another connection or exporting." : message || (session.raw ? "Saved review restored." : "Prepared source count; review pending.")}</p>
      <details open><summary>Unresolved material information</summary><ul>{CONNECTION_UNKNOWN.map(item => <li key={item}>{item}: <b>unknown</b></li>)}</ul><p>These quantities are not established by this trial’s references. Unknown values are exported as null, never zero. No purchasing total is released.</p></details>
      <details><summary>Document identity & scope</summary><a href={CONNECTION_SOURCE.url} target="_blank" rel="noreferrer">Official City of Thornton drawing set</a><p>{CONNECTION_SOURCE.pages} pages · issue {CONNECTION_SOURCE.issue}</p><p className="takeoff-hash">SHA-256 {CONNECTION_SOURCE.sha256}</p><p>Source coordinates are evidence markers, not scaled measurements. No high-rise reconstruction is inferred from this test.</p></details>
    </aside></div>
  </section>;
}

/** A panel instance may briefly hold the outgoing project while its effect restores the incoming one. */
export function connectionTrialSessionIsCurrent(session: TrialSession | null, projectId: string): boolean {
  return session?.value.projectId === projectId;
}
