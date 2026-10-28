import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  addModelIssueComment, createModelIssue, filterModelIssues, modelIssueArchive, modelIssuesCsv,
  readModelIssues, savedViewForIssue, updateModelIssue, writeModelIssues,
  type ModelIssue, type ModelIssueStatus,
} from "./modelIssues.ts";
import { latestModelView, requestViewRestore, subscribeModelViews } from "./modelViewSnapshot.ts";

export type ModelReviewIdentity = Readonly<{
  projectId: string; documentId: string; sourceSha256: string; sceneId: string; sceneSha256: string;
}>;
type Props = {
  projectId: string;
  identity: ModelReviewIdentity | null;
  objectIds: readonly string[];
  selectedObjectId: string | null;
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

export function ModelReviewControls({ projectId, identity, objectIds, selectedObjectId }: Props) {
  const liveView = useSyncExternalStore(subscribeModelViews, latestModelView, () => null);
  const currentView = useMemo(() => {
    if (!identity || !liveView || liveView.projectId !== identity.projectId || liveView.documentId !== identity.documentId ||
      liveView.sourceSha256 !== identity.sourceSha256 || liveView.sceneId !== identity.sceneId || liveView.sceneSha256 !== identity.sceneSha256) return null;
    return liveView;
  }, [identity, liveView]);
  const [issues, setIssues] = useState<ModelIssue[]>([]);
  const [storageProblem, setStorageProblem] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [references, setReferences] = useState("");
  const [filter, setFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<ModelIssueStatus | "all">("all");
  const [sort, setSort] = useState<"recent-first" | "oldest-first" | "due-ascending">("recent-first");
  const [commentDrafts, setCommentDrafts] = useState<Record<string, { author: string; text: string }>>({});

  useEffect(() => {
    try { setIssues(readModelIssues(deviceStorage(), projectId)); setStorageProblem(null); }
    catch (error) { setIssues([]); setStorageProblem(error instanceof Error ? error.message : "Saved issues could not be read."); }
  }, [projectId]);
  useEffect(() => { setReferences(selectedObjectId ?? ""); }, [selectedObjectId]);

  const visibleIssues = useMemo(() => filterModelIssues(issues, { query: filter, status: statusFilter, sort }), [issues, filter, statusFilter, sort]);
  const objectSet = useMemo(() => new Set(objectIds), [objectIds]);
  const activeIdentity = currentView ? {
    projectId: currentView.projectId, documentId: currentView.documentId, sourceSha256: currentView.sourceSha256,
    sceneId: currentView.sceneId, sceneSha256: currentView.sceneSha256,
  } : null;
  const canCreate = Boolean(currentView && sameModel(identity, activeIdentity) && !storageProblem);

  function save(next: ModelIssue[]) {
    if (!writeModelIssues(deviceStorage(), projectId, next)) {
      setStorageProblem("This browser could not save the issue. Existing issue data is unchanged.");
      return false;
    }
    setIssues(next); setStorageProblem(null); return true;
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
      if (save([issue, ...issues])) { setTitle(""); setDueDate(""); setStorageProblem(null); }
    } catch (error) { setStorageProblem(error instanceof Error ? error.message : "The issue could not be saved."); }
  }
  function addComment(issue: ModelIssue) {
    const draft = commentDrafts[issue.id] ?? { author: "", text: "" };
    try {
      const next = addModelIssueComment(issues, issue.id, draft, { id: crypto.randomUUID(), now: new Date().toISOString() });
      if (save(next)) setCommentDrafts(value => ({ ...value, [issue.id]: { ...draft, text: "" } }));
    } catch (error) { setStorageProblem(error instanceof Error ? error.message : "The comment could not be saved."); }
  }
  function changeIssue(issue: ModelIssue, change: { status?: ModelIssueStatus; dueDate?: string | null }) {
    try { save(updateModelIssue(issues, issue.id, change, new Date().toISOString())); }
    catch (error) { setStorageProblem(error instanceof Error ? error.message : "The issue could not be updated."); }
  }
  function openView(issue: ModelIssue) {
    try { requestViewRestore(savedViewForIssue(issue)); }
    catch (error) { setStorageProblem(error instanceof Error ? error.message : "The saved issue view could not be opened."); }
  }
  const filename = `model-issues-${projectId.replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 60) || "project"}`;

  return <section className="sm:col-span-2 rounded-panel border border-line bg-card/60 p-3" data-testid="model-review-issues" data-issue-count={issues.length}>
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
          <button className="pill w-fit" type="submit" disabled={!canCreate || !title.trim() || !author.trim() || !references.trim()} data-testid="model-issue-create">Save issue and current view</button>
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
