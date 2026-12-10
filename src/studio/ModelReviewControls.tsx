import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  createModelIssue, filterModelIssues, modelIssueArchive, modelIssuesCsv,
  readModelIssues, savedViewForIssue,
  type ModelIssue, type ModelIssueStatus,
} from "./modelIssues.ts";
import { latestModelView, requestViewRestore, subscribeModelViews } from "./modelViewSnapshot.ts";
import {
  createModelRevision, diffModelRevisions, readModelRevisions,
  type ModelComparisonObjectInput, type ModelRevision, type ModelRevisionDiff,
} from "./modelComparison.ts";
import {
  addPresentationComment, createModelPresentation, readModelPresentation, recordPresentationDecision,
  type ModelPresentation,
} from "./modelPresentation.ts";
import {
  ISSUES_KEPT_OTHERS, PRESENTATION_NEWER_COPY, REVISIONS_KEPT_OTHERS,
  addModelRevision, applyModelIssueChange, saveModelPresentationChecked, type ModelIssueChange,
} from "./modelReviewConcurrency.ts";

export type ModelReviewIdentity = Readonly<{
  projectId: string; documentId: string; sourceSha256: string; sceneId: string; sceneSha256: string;
}>;
type Props = {
  projectId: string;
  identity: ModelReviewIdentity | null;
  objectIds: readonly string[];
  modelObjects: readonly ModelComparisonObjectInput[];
  selectedObjectId: string | null;
  onSelectObject?: (id: string) => void;
};

const deviceStorage = (): Storage | null => {
  try { return typeof localStorage === "undefined" ? null : localStorage; }
  catch { return null; }
};
function downloadText(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = name; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
function sameModel(a: ModelReviewIdentity | null, b: ModelReviewIdentity | null): boolean {
  return Boolean(a && b && a.projectId === b.projectId && a.documentId === b.documentId && a.sourceSha256 === b.sourceSha256 &&
    a.sceneId === b.sceneId && a.sceneSha256 === b.sceneSha256);
}

export function ModelReviewControls({ projectId, identity, objectIds, modelObjects, selectedObjectId, onSelectObject }: Props) {
  const liveView = useSyncExternalStore(subscribeModelViews, latestModelView, () => null);
  const currentView = useMemo(() => {
    if (!identity || !liveView || liveView.projectId !== identity.projectId || liveView.documentId !== identity.documentId ||
      liveView.sourceSha256 !== identity.sourceSha256 || liveView.sceneId !== identity.sceneId || liveView.sceneSha256 !== identity.sceneSha256) return null;
    return liveView;
  }, [identity, liveView]);
  const [issues, setIssues] = useState<ModelIssue[]>([]);
  const [storageProblem, setStorageProblem] = useState<string | null>(null);
  const [issuesNote, setIssuesNote] = useState<string | null>(null);
  const [revisionsNote, setRevisionsNote] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [references, setReferences] = useState("");
  const [filter, setFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<ModelIssueStatus | "all">("all");
  const [sort, setSort] = useState<"recent-first" | "oldest-first" | "due-ascending">("recent-first");
  const [commentDrafts, setCommentDrafts] = useState<Record<string, { author: string; text: string }>>({});
  const [revisions, setRevisions] = useState<ModelRevision[]>([]);
  const [revisionLabel, setRevisionLabel] = useState("");
  const [baselineRevisionId, setBaselineRevisionId] = useState("");
  const [revisionDiff, setRevisionDiff] = useState<{ baselineId: string; diff: ModelRevisionDiff } | null>(null);
  const [revisionError, setRevisionError] = useState<string | null>(null);
  const [presentation, setPresentation] = useState<ModelPresentation | null>(null);
  const [presentationError, setPresentationError] = useState<string | null>(null);
  const [presentationCommentAuthor, setPresentationCommentAuthor] = useState("");
  const [presentationCommentText, setPresentationCommentText] = useState("");
  const [decisionName, setDecisionName] = useState("");
  const [decisionDate, setDecisionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [decisionKind, setDecisionKind] = useState<"approved" | "changes-requested">("approved");

  useEffect(() => {
    try { setIssues(readModelIssues(deviceStorage(), projectId)); setStorageProblem(null); }
    catch (error) { setIssues([]); setStorageProblem(error instanceof Error ? error.message : "Saved issues could not be read."); }
  }, [projectId]);
  useEffect(() => {
    if (!identity) { setRevisions([]); setRevisionError(null); return; }
    try {
      const stored = readModelRevisions(deviceStorage(), projectId, identity.sceneId);
      setRevisions(stored); setRevisionError(null);
      setBaselineRevisionId(current => stored.some(revision => revision.id === current) ? current : stored[0]?.id ?? "");
    } catch (error) { setRevisions([]); setRevisionError(error instanceof Error ? error.message : "Saved model revisions could not be read."); }
  }, [projectId, identity?.sceneId]);
  useEffect(() => {
    setRevisionDiff(null);
  }, [identity?.sceneSha256]);
  useEffect(() => {
    if (!identity) { setPresentation(null); setPresentationError(null); return; }
    try { setPresentation(readModelPresentation(deviceStorage(), identity)); setPresentationError(null); }
    catch (error) { setPresentation(null); setPresentationError(error instanceof Error ? error.message : "This revision's presentation could not be read."); }
  }, [identity?.projectId, identity?.documentId, identity?.sourceSha256, identity?.sceneId, identity?.sceneSha256]);
  useEffect(() => { setReferences(selectedObjectId ?? ""); }, [selectedObjectId]);

  const visibleIssues = useMemo(() => filterModelIssues(issues, { query: filter, status: statusFilter, sort }), [issues, filter, statusFilter, sort]);
  const objectSet = useMemo(() => new Set(objectIds), [objectIds]);
  const activeIdentity = currentView ? {
    projectId: currentView.projectId, documentId: currentView.documentId, sourceSha256: currentView.sourceSha256,
    sceneId: currentView.sceneId, sceneSha256: currentView.sceneSha256,
  } : null;
  const canCreate = Boolean(currentView && sameModel(identity, activeIdentity) && !storageProblem);

  // B-12: a change is applied to the list as it is stored now, so another window's saved work is kept, not replaced.
  function applyIssueChange(change: ModelIssueChange) {
    const result = applyModelIssueChange(deviceStorage(), projectId, issues, change);
    if (!result.saved) { setStorageProblem(result.message); return false; }
    setIssues(result.issues); setStorageProblem(null); setIssuesNote(result.keptOthers ? ISSUES_KEPT_OTHERS : null); return true;
  }
  function submitIssue(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canCreate || !currentView) return;
    const refs = references.split(/[\s,;]+/).map(value => value.trim()).filter(Boolean);
    if (!refs.length) { setStorageProblem("Select at least one model object to link to this issue."); return; }
    const unknown = refs.filter(value => !objectSet.has(value));
    if (unknown.length) { setStorageProblem(`Unknown model reference${unknown.length === 1 ? "" : "s"}: ${unknown.slice(0, 4).join(", ")}. Choose IDs in this model.`); return; }
    try {
      const issue = createModelIssue({ projectId, title, author, dueDate: dueDate || null, references: refs, modelView: currentView },
        { id: crypto.randomUUID(), now: new Date().toISOString() });
      if (applyIssueChange({ kind: "create", issue })) { setTitle(""); setDueDate(""); setStorageProblem(null); }
    } catch (error) { setStorageProblem(error instanceof Error ? error.message : "The issue could not be saved."); }
  }
  function addComment(issue: ModelIssue) {
    const draft = commentDrafts[issue.id] ?? { author: "", text: "" };
    try {
      if (applyIssueChange({ kind: "comment", issueId: issue.id, comment: draft, id: crypto.randomUUID(), now: new Date().toISOString() }))
        setCommentDrafts(value => ({ ...value, [issue.id]: { ...draft, text: "" } }));
    } catch (error) { setStorageProblem(error instanceof Error ? error.message : "The comment could not be saved."); }
  }
  function changeIssue(issue: ModelIssue, change: { status?: ModelIssueStatus; dueDate?: string | null }) {
    try { applyIssueChange({ kind: "update", issueId: issue.id, change, now: new Date().toISOString() }); }
    catch (error) { setStorageProblem(error instanceof Error ? error.message : "The issue could not be updated."); }
  }
  function openView(issue: ModelIssue) {
    try { requestViewRestore(savedViewForIssue(issue)); }
    catch (error) { setStorageProblem(error instanceof Error ? error.message : "The saved issue view could not be opened."); }
  }
  function saveRevision() {
    if (!identity) return;
    try {
      const revision = createModelRevision({ identity, label: revisionLabel.trim() || `Revision ${revisions.length + 1}`, objects: modelObjects },
        { id: crypto.randomUUID(), now: new Date().toISOString() });
      const saved = addModelRevision(deviceStorage(), projectId, identity.sceneId, revisions, revision);
      if (!saved.saved) throw Error(saved.message);
      setRevisions(saved.revisions); setBaselineRevisionId(current => current || revision.id); setRevisionLabel(""); setRevisionError(null); setRevisionDiff(null);
      setRevisionsNote(saved.keptOthers ? REVISIONS_KEPT_OTHERS : null);
    } catch (error) { setRevisionError(error instanceof Error ? error.message : "The model revision could not be saved."); }
  }
  function compareWithCurrent() {
    if (!identity) return;
    const baseline = revisions.find(revision => revision.id === baselineRevisionId);
    if (!baseline) { setRevisionError("Choose a saved baseline revision first."); return; }
    try {
      const current = createModelRevision({ identity, label: "Current model", objects: modelObjects },
        { id: `current-${identity.sceneSha256.slice(0, 16)}`, now: new Date().toISOString() });
      setRevisionDiff({ baselineId: baseline.id, diff: diffModelRevisions(baseline, current) }); setRevisionError(null);
    } catch (error) { setRevisionError(error instanceof Error ? error.message : "These revisions could not be compared."); setRevisionDiff(null); }
  }
  // B-12: saved only when the stored record is the one this change was built on; otherwise the newer record is kept and shown.
  function savePresentation(next: ModelPresentation) {
    const result = saveModelPresentationChecked(deviceStorage(), next, presentation);
    if (result.saved) { setPresentation(next); setPresentationError(null); return true; }
    if (result.current) { setPresentation(result.current); setPresentationError(PRESENTATION_NEWER_COPY); return false; }
    setPresentationError("This browser could not save the presentation record."); return false;
  }
  function startPresentation() {
    if (!identity || !currentView) { setPresentationError("Wait for the current model camera and revision to load before starting a presentation."); return; }
    try { savePresentation(createModelPresentation(identity, currentView, { id: crypto.randomUUID(), now: new Date().toISOString() })); }
    catch (error) { setPresentationError(error instanceof Error ? error.message : "The presentation view could not be saved."); }
  }
  function addPresentationNote() {
    if (!presentation) return;
    try {
      const next = addPresentationComment(presentation, { author: presentationCommentAuthor, text: presentationCommentText }, { id: crypto.randomUUID(), now: new Date().toISOString() });
      if (savePresentation(next)) setPresentationCommentText("");
    } catch (error) { setPresentationError(error instanceof Error ? error.message : "The presentation comment could not be saved."); }
  }
  function saveDecision() {
    if (!presentation) return;
    try { savePresentation(recordPresentationDecision(presentation, { decision: decisionKind, name: decisionName, date: decisionDate }, new Date().toISOString())); }
    catch (error) { setPresentationError(error instanceof Error ? error.message : "The review decision could not be recorded."); }
  }
  const filename = `model-issues-${projectId.replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 60) || "project"}`;

  return <section className="sm:col-span-2 rounded-panel border border-line bg-card/60 p-3" data-testid="model-review-issues" data-issue-count={issues.length}>
    <details data-testid="model-revision-comparison">
      <summary className="cursor-pointer font-semibold">Model revision comparison · {revisions.length} saved</summary>
      <div className="mt-3 grid gap-3">
        <p className="text-xs text-muted">Save a baseline, change or rebuild the model, then compare the current model by stable object ID. Revision snapshots keep object labels and compact geometry signatures on this device; removed objects are listed, while added and changed current objects can be highlighted.</p>
        {!identity && <p role="status">A model identity is not available for comparison.</p>}
        <label className="grid gap-1 text-sm">Revision label<input className="rounded-panel border border-line bg-field px-2 py-2 text-field-ink" maxLength={80} value={revisionLabel} onChange={event => setRevisionLabel(event.target.value)} placeholder={`Revision ${revisions.length + 1}`} data-testid="model-revision-label" /></label>
        <button className="pill w-fit" type="button" disabled={!identity || !modelObjects.length} onClick={saveRevision} data-testid="model-revision-save">Save current revision</button>
        {revisions.length > 0 && <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <label className="grid min-w-0 gap-1 text-sm">Baseline revision<select className="w-full min-w-0 rounded-panel border border-line bg-field px-2 py-2 text-field-ink" value={baselineRevisionId} onChange={event => setBaselineRevisionId(event.target.value)} data-testid="model-revision-baseline">
            {revisions.map(revision => <option key={revision.id} value={revision.id}>{revision.label} · {revision.identity.sceneSha256.slice(0, 12)} · {revision.capturedAt}</option>)}
          </select></label>
          <button className="pill self-end" type="button" disabled={!identity || !baselineRevisionId} onClick={compareWithCurrent} data-testid="model-revision-compare">Compare with current</button>
        </div>}
        {revisionError && <p role="alert" data-testid="model-revision-error">{revisionError}</p>}
        {revisionsNote && <p role="status" data-testid="model-revision-kept-others">{revisionsNote}</p>}
        {revisionDiff && (() => {
          const baseline = revisions.find(revision => revision.id === revisionDiff.baselineId);
          return <div className="grid gap-2 rounded border border-line p-2" data-testid="model-revision-diff" data-added-count={revisionDiff.diff.added.length} data-removed-count={revisionDiff.diff.removed.length} data-changed-count={revisionDiff.diff.changed.length}>
            <p className="text-sm font-semibold">Compared with {baseline?.label ?? "saved baseline"}: {revisionDiff.diff.added.length} added · {revisionDiff.diff.removed.length} removed · {revisionDiff.diff.changed.length} changed · {revisionDiff.diff.unchangedCount} unchanged</p>
            <ul className="grid gap-1 text-sm" aria-label="Added model objects">
              {revisionDiff.diff.added.map(object => <li key={`added:${object.id}`} data-change-kind="added" className="rounded border border-green-700/30 p-2"><b>Added</b> · {object.label} · {object.id} {onSelectObject && <button className="pill ml-2" type="button" onClick={() => onSelectObject(object.id)}>Highlight in model</button>}</li>)}
            </ul>
            <ul className="grid gap-1 text-sm" aria-label="Removed model objects">
              {revisionDiff.diff.removed.map(object => <li key={`removed:${object.id}`} data-change-kind="removed" className="rounded border border-red-700/30 p-2"><b>Removed</b> · {object.label} · {object.id} <span className="text-xs text-muted">This object is not in the current model to highlight.</span></li>)}
            </ul>
            <ul className="grid gap-1 text-sm" aria-label="Changed model objects">
              {revisionDiff.diff.changed.map(change => <li key={`changed:${change.id}`} data-change-kind="changed" className="rounded border border-amber-700/30 p-2"><b>Changed</b> · {change.current.label} · {change.id} {onSelectObject && <button className="pill ml-2" type="button" onClick={() => onSelectObject(change.id)}>Highlight in model</button>}</li>)}
            </ul>
            {!revisionDiff.diff.added.length && !revisionDiff.diff.removed.length && !revisionDiff.diff.changed.length && <p role="status">No object changes were found by identity.</p>}
          </div>;
        })()}
        <p className="text-xs text-muted">Revision history is local to this browser, limited to 20 records and 4 MB. Signatures are comparison hints; they are not a cryptographic model-integrity guarantee.</p>
      </div>
    </details>
    <details data-testid="model-presentation-controls">
      <summary className="cursor-pointer font-semibold">Client presentation · {presentation ? "revision bound" : "not started"}</summary>
      <div className="mt-3 grid gap-3">
        <p className="text-xs text-muted">A presentation saves the current camera to one exact model revision. Viewer comments and typed decisions stay attached to that revision. A typed approval is a recorded review decision, not a signature or legal acceptance.</p>
        {identity && <p className="break-all text-xs">Presented revision: {identity.sceneSha256}</p>}
        {!presentation && <button className="pill w-fit" type="button" disabled={!identity || !currentView} onClick={startPresentation} data-testid="model-presentation-start">Start presentation from this view</button>}
        {presentation && <div className="grid gap-3" data-testid="model-presentation-record" data-revision={presentation.sceneSha256}>
          <p className="text-xs">Presentation created {presentation.createdAt} · view selection {JSON.parse(presentation.view).selection ?? "none"}. Comments and decisions bind to revision {presentation.sceneSha256.slice(0, 16)}.</p>
          <div className="grid gap-2 rounded border border-line p-2" aria-label="Presentation comments">
            <strong className="text-sm">Viewer comments · {presentation.comments.length}</strong>
            {presentation.comments.map(comment => <p key={comment.id} className="text-sm"><b>{comment.author}</b> · {comment.createdAt}<br />{comment.text}</p>)}
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="grid gap-1 text-xs">Comment name<input className="rounded border border-line bg-field px-2 py-1.5 text-field-ink" maxLength={100} value={presentationCommentAuthor} onChange={event => setPresentationCommentAuthor(event.target.value)} data-testid="presentation-comment-author" /></label>
              <label className="grid gap-1 text-xs">Comment<input className="rounded border border-line bg-field px-2 py-1.5 text-field-ink" maxLength={2000} value={presentationCommentText} onChange={event => setPresentationCommentText(event.target.value)} data-testid="presentation-comment-text" /></label>
            </div>
            <button className="pill w-fit" type="button" disabled={!presentationCommentAuthor.trim() || !presentationCommentText.trim()} onClick={addPresentationNote} data-testid="presentation-comment-add">Add viewer comment</button>
          </div>
          <div className="grid gap-2 rounded border border-line p-2" aria-label="Presentation review decisions">
            <strong className="text-sm">Typed review decisions · {presentation.decisions.length}</strong>
            {presentation.decisions.map((decision, index) => <p key={`${decision.recordedAt}:${index}`} className="text-sm"><b>{decision.decision === "approved" ? "Approved for this review" : "Changes requested"}</b> · {decision.name} · {decision.date}</p>)}
            <label className="grid gap-1 text-xs">Decision<select className="rounded border border-line bg-field px-2 py-1.5 text-field-ink" value={decisionKind} onChange={event => setDecisionKind(event.target.value as typeof decisionKind)}><option value="approved">Approve this revision</option><option value="changes-requested">Request changes</option></select></label>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="grid gap-1 text-xs">Typed name<input className="rounded border border-line bg-field px-2 py-1.5 text-field-ink" maxLength={100} value={decisionName} onChange={event => setDecisionName(event.target.value)} data-testid="presentation-decision-name" /></label>
              <label className="grid gap-1 text-xs">Decision date<input className="rounded border border-line bg-field px-2 py-1.5 text-field-ink" type="date" value={decisionDate} onChange={event => setDecisionDate(event.target.value)} data-testid="presentation-decision-date" /></label>
            </div>
            <button className="pill w-fit" type="button" disabled={!decisionName.trim() || !decisionDate} onClick={saveDecision} data-testid="presentation-decision-save">Record typed decision</button>
          </div>
        </div>}
        {presentationError && <p role="alert" data-testid="model-presentation-error">{presentationError}</p>}
      </div>
    </details>
    <details>
      <summary className="cursor-pointer font-semibold">3D issues · {issues.length}</summary>
      <div className="mt-3 grid gap-3">
        <p className="text-xs text-muted">Author names are typed and are not verified account identities. Each issue saves a copy of the current camera, model revision, selected view settings and object references.</p>
        <form className="grid gap-2 rounded-panel border border-line p-3" aria-label="Create a 3D model issue" onSubmit={submitIssue}>
          <strong>Create issue from this view</strong>
          {!canCreate && <p role="status" className="text-sm">Waiting for the current model view to publish its camera and revision.</p>}
          <label className="grid gap-1 text-sm">Title<input className="rounded-panel border border-line bg-field px-2 py-2 text-field-ink" required maxLength={200} value={title} onChange={event => setTitle(event.target.value)} data-testid="model-issue-title" /></label>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">Author name<input className="rounded-panel border border-line bg-field px-2 py-2 text-field-ink" required maxLength={100} value={author} onChange={event => setAuthor(event.target.value)} data-testid="model-issue-author" /></label>
            <label className="grid gap-1 text-sm">Due date<input className="rounded-panel border border-line bg-field px-2 py-2 text-field-ink" type="date" value={dueDate} onChange={event => setDueDate(event.target.value)} data-testid="model-issue-due-date" /></label>
          </div>
          <label className="grid gap-1 text-sm">Model object IDs, separated by spaces or commas<input className="rounded-panel border border-line bg-field px-2 py-2 text-field-ink" value={references} onChange={event => setReferences(event.target.value)} placeholder={selectedObjectId ?? "Select an object or enter its ID"} data-testid="model-issue-references" /></label>
          {selectedObjectId && <p className="text-xs text-muted">Selected model object: {selectedObjectId}</p>}
          <p className="text-xs text-muted">Saved model revision: {currentView?.sceneSha256 ?? "not available"}</p>
          <button
            className="pill w-fit"
            type="submit"
            disabled={!canCreate || !title.trim() || !author.trim() || !references.trim()}
            title={!canCreate ? "Waiting for the current 3D view camera" : !title.trim() || !author.trim() || !references.trim() ? "Enter a title, author name, and at least one model object ID to save an issue" : "Save issue and current view"}
            data-testid="model-issue-create"
          >
            Save issue and current view
          </button>
          {canCreate && (!title.trim() || !author.trim() || !references.trim()) && (
            <p className="text-xs text-muted" role="status" data-testid="model-issue-create-hint">
              To enable Save: enter {[
                !title.trim() ? "a title" : null,
                !author.trim() ? "an author name" : null,
                !references.trim() ? "at least one model object ID" : null,
              ].filter(Boolean).join(", ")}.
            </p>
          )}
        </form>
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
          <label className="grid gap-1 text-sm">Filter issues<input className="rounded-panel border border-line bg-field px-2 py-2 text-field-ink" type="search" value={filter} onChange={event => setFilter(event.target.value)} data-testid="model-issue-filter" /></label>
          <label className="grid gap-1 text-sm">Status<select className="rounded-panel border border-line bg-field px-2 py-2 text-field-ink" value={statusFilter} onChange={event => setStatusFilter(event.target.value as ModelIssueStatus | "all")}><option value="all">All</option><option value="open">Open</option><option value="in-progress">In progress</option><option value="resolved">Resolved</option></select></label>
          <label className="grid gap-1 text-sm">Sort<select className="rounded-panel border border-line bg-field px-2 py-2 text-field-ink" value={sort} onChange={event => setSort(event.target.value as typeof sort)}><option value="recent-first">Recent first</option><option value="oldest-first">Oldest first</option><option value="due-ascending">Due date</option></select></label>
        </div>
        <div className="flex flex-wrap gap-2" aria-label="Export model issues">
          <button className="pill" type="button" disabled={!issues.length} onClick={() => downloadText(`${filename}.json`, modelIssueArchive(projectId, issues), "application/json")}>Export JSON</button>
          <button className="pill" type="button" disabled={!issues.length} onClick={() => downloadText(`${filename}.csv`, modelIssuesCsv(issues), "text/csv;charset=utf-8")}>Export CSV</button>
        </div>
        {storageProblem && <p role="alert" data-testid="model-issue-error" className="text-sm">{storageProblem}</p>}
        {issuesNote && <p role="status" data-testid="model-issue-kept-others" className="text-sm">{issuesNote}</p>}
        <ol className="grid gap-2" aria-label="3D model issues">
          {visibleIssues.map(issue => {
            const view = savedViewForIssue(issue);
            const viewIdentity = { projectId: view.projectId, documentId: view.documentId, sourceSha256: view.sourceSha256, sceneId: view.sceneId, sceneSha256: view.sceneSha256 };
            const sameRevision = sameModel(identity, viewIdentity);
            const draft = commentDrafts[issue.id] ?? { author: "", text: "" };
            return <li key={issue.id} className="grid gap-2 rounded-panel border border-line bg-paper p-3" data-testid="model-issue-item" data-issue-id={issue.id}>
              <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-semibold">{issue.title}</h3><p className="text-xs text-muted">{issue.author} · {issue.createdAt}</p></div>
                <label className="grid gap-1 text-xs">Status<select aria-label={`Status for ${issue.title}`} value={issue.status} onChange={event => changeIssue(issue, { status: event.target.value as ModelIssueStatus })}><option value="open">Open</option><option value="in-progress">In progress</option><option value="resolved">Resolved</option></select></label>
              </div>
              <label className="w-fit text-xs">Due date<input aria-label={`Due date for ${issue.title}`} className="ml-2 rounded border border-line bg-field px-2 py-1 text-field-ink" type="date" value={issue.dueDate ?? ""} onChange={event => changeIssue(issue, { dueDate: event.target.value || null })} /></label>
              <p className="text-xs">Objects: {issue.references.length ? issue.references.join(", ") : "none"}</p>
              <p className="text-xs break-all">Model revision: {issue.modelRevision}</p>
              <p className="text-xs text-muted">Saved view: {view.sceneId} · {view.capturedAt} · selected {view.selection ?? "none"}</p>
              {sameRevision ? <button className="pill w-fit" type="button" onClick={() => openView(issue)}>Open saved issue view</button> : <p className="text-xs text-muted">Open the matching model revision to restore this saved view.</p>}
              <div className="grid gap-2 rounded border border-line p-2" aria-label={`Comments for ${issue.title}`}>
                <strong className="text-sm">Comments · {issue.comments.length}</strong>
                {issue.comments.map(comment => <p key={comment.id} className="text-sm"><b>{comment.author}</b> · {comment.createdAt}<br />{comment.text}</p>)}
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="grid gap-1 text-xs">Comment author<input className="rounded border border-line bg-field px-2 py-1.5 text-field-ink" maxLength={100} value={draft.author} onChange={event => setCommentDrafts(current => ({ ...current, [issue.id]: { ...draft, author: event.target.value } }))} /></label>
                  <label className="grid gap-1 text-xs">Add comment<input className="rounded border border-line bg-field px-2 py-1.5 text-field-ink" maxLength={2000} value={draft.text} onChange={event => setCommentDrafts(current => ({ ...current, [issue.id]: { ...draft, text: event.target.value } }))} /></label>
                </div>
                <button className="pill w-fit" type="button" disabled={!draft.author.trim() || !draft.text.trim()} onClick={() => addComment(issue)}>Add threaded comment</button>
              </div>
            </li>;
          })}
          {!visibleIssues.length && <li className="text-sm text-muted">{issues.length ? "No issues match this filter." : "No 3D issues have been saved for this project."}</li>}
        </ol>
        <p className="text-xs text-muted">Exports are X-Ray JSON and CSV. They are not BCF packages.</p>
      </div>
    </details>
  </section>;
}
