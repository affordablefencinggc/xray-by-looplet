import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import type { ArchitectProject } from "./model.ts";
import {
  createBcfIssue,
  exportBcf21,
  ifcComponentsForProject,
  importBcf21,
  loadBcfIssueStore,
  type BcfIssue,
  type BcfIssueStore,
} from "./bcfExchange.ts";
// B-12: each change is applied to the store as it is stored now, so a topic another window saved is never replaced by this window's older copy.
import { applyBcfChange, BCF_KEPT_OTHERS, type BcfChange, type BcfSave } from "../staleRecordGuards.ts";
// B-13: a browser with no room left says so in plain words, never the raw exception (it names the API and the storage key).
import { plainStorageMessage } from "../../lib/storageFailure.ts";
import { bcfReport, exchangeLossSummary } from "./exchangeReports.ts";
import { ExchangeReportDetails } from "./ExchangeReportDetails";
import { BCF_ISSUES_CHANGED_EVENT } from "../assistant/formTools";
import "./bcfIssuesPanel.css";

type Props = {
  project: ArchitectProject;
  selectedElementIds: string[];
};

function safeMessage(error: unknown) {
  return error instanceof Error ? plainStorageMessage(error.message, "The BCF operation failed.") : "The BCF operation failed.";
}

function downloadBcf(bytes: Uint8Array, name: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/octet-stream" })),
    anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function captureBcfCanvasSnapshotBase64(): string | undefined {
  if (typeof document === "undefined") return undefined;
  // Only capture a visible architectural 3D canvas — never fall back to unrelated/hidden canvases.
  const candidates = Array.from(
    document.querySelectorAll<HTMLCanvasElement>(
      'canvas[aria-label="Live architectural 3D model"], .building-canvas canvas',
    ),
  );
  for (const canvas of candidates) {
    if (canvas.width <= 0 || canvas.height <= 0) continue;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    try {
      const dataUrl = canvas.toDataURL("image/png");
      if (dataUrl.startsWith("data:image/png;base64,") && dataUrl.length > 64) {
        return dataUrl;
      }
    } catch {
      // ignore tainted or uncapturable canvas and fall back cleanly to warm-paper architectural plan snapshot
    }
  }
  return undefined;
}


export function BcfIssuesPanel({ project, selectedElementIds }: Props) {
  const [store, setStore] = useState<BcfIssueStore | null>(null),
    [loadFailed, setLoadFailed] = useState(false),
    [activeGuid, setActiveGuid] = useState(""),
    [title, setTitle] = useState(""),
    [description, setDescription] = useState(""),
    [comment, setComment] = useState(""),
    [selectedParts, setSelectedParts] = useState<string[]>(selectedElementIds),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [saving, setSaving] = useState(false),
    [keptOthers, setKeptOthers] = useState(false),
    upload = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const reload = () => {
      try {
        setStore(loadBcfIssueStore(project.id, window.localStorage));
        setLoadFailed(false);
        setError("");
      } catch (caught) {
        setStore({ issues: [], rootFiles: [] });
        setLoadFailed(true);
        setError(`${safeMessage(caught)} Nothing was replaced.`);
      }
    };
    reload();
    setSelectedParts(selectedElementIds);
    setActiveGuid("");
    setNotice("");
    setKeptOthers(false);
    const onChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ projectId?: string }>).detail;
      if (!detail?.projectId || detail.projectId === project.id) reload();
    };
    window.addEventListener(BCF_ISSUES_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(BCF_ISSUES_CHANGED_EVENT, onChanged);
  }, [project.id, selectedElementIds]);

  const components = useMemo(
    () => ifcComponentsForProject(project).filter((item): item is typeof item & { elementId: string } => item.elementId !== null),
    [project],
  );
  const componentById = useMemo(() => new Map(components.map((item) => [item.elementId, item])), [components]);
  const activeIssue = store?.issues.find((issue) => issue.guid === activeGuid) ?? store?.issues[0] ?? null;
  const selectedReferences = selectedParts.map((id) => componentById.get(id)).filter((item) => item !== undefined);
  const canWrite = !!store && !loadFailed && !saving;

  function persist(change: BcfChange, success: string): BcfSave | null {
    if (!store) return null;
    setSaving(true);
    try {
      const saved = applyBcfChange(window.localStorage, project.id, store, change);
      setStore(saved.store);
      setKeptOthers(saved.keptOthers);
      setError("");
      setNotice(success);
      return saved;
    } catch (caught) {
      const text = safeMessage(caught);
      setError(/previous saved copy is unchanged/i.test(text) ? text : `${text} Existing saved issues were left unchanged.`);
      return null;
    } finally {
      setSaving(false);
    }
  }

  function createIssue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!store || !canWrite || !title.trim() || !selectedReferences.length) return;
    try {
      const issue = createBcfIssue(project, {
        title: title.trim(),
        description: description.trim(),
        createdBy: "X-Ray user",
        componentRefs: selectedReferences,
        snapshotBase64: captureBcfCanvasSnapshotBase64(),
      });
      if (persist({ kind: "create", issue }, `Created BCF topic ${issue.guid}.`)) {
        setActiveGuid(issue.guid);
        setTitle("");
        setDescription("");
      }
    } catch (caught) {
      setError(safeMessage(caught));
    }
  }

  function addComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!store || !activeIssue || !canWrite || !comment.trim()) return;
    try {
      if (persist({ kind: "comment", guid: activeIssue.guid, comment: { author: "X-Ray user", text: comment.trim() } }, "Comment added to the BCF topic.")) setComment("");
    } catch (caught) {
      setError(safeMessage(caught));
    }
  }

  function exportPackage() {
    if (!store || !store.issues.length) return;
    try {
      downloadBcf(exportBcf21(project, store.issues, store.rootFiles), `${project.name.replace(/[^A-Za-z0-9._-]+/g, "-") || "design"}-issues.bcf`);
      setError("");
      setNotice("Exported a BCF 2.1 package. IFC part references use the design's exported GlobalIds. " + exchangeLossSummary(bcfReport(project, store.issues)));
    } catch (caught) {
      setError(safeMessage(caught));
    }
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !store || !canWrite) return;
    setSaving(true);
    try {
      const incoming = importBcf21(new Uint8Array(await file.arrayBuffer()), project),
        saved = applyBcfChange(window.localStorage, project.id, store, { kind: "import", incoming }),
        added = saved.store.issues.length - saved.issuesBefore,
        merged = incoming.issues.length - added;
      setStore(saved.store);
      setKeptOthers(saved.keptOthers);
      setLoadFailed(false);
      setError("");
      setActiveGuid(incoming.issues[0]?.guid ?? activeGuid);
      setNotice(`Imported ${incoming.issues.length} BCF topic${incoming.issues.length === 1 ? "" : "s"}: ${added} new, ${merged} matched by GUID. Existing topic text and status were kept; missing comments, viewpoints, IFC references and files were merged.`);
    } catch (caught) {
      setError(`${safeMessage(caught)} No imported topic replaced the project store.`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="bcf-panel" aria-label="BCF issue exchange">
      <header className="bcf-panel-header">
        <div>
          <p className="bcf-kicker">BIM COLLABORATION FORMAT 2.1</p>
          <h2>Issue exchange</h2>
          <p>Topics, discussion and selected IFC parts are stored with this project.</p>
        </div>
        <div className="bcf-actions">
          <button type="button" onClick={() => upload.current?.click()} disabled={!canWrite}>Import BCF 2.1</button>
          <button type="button" onClick={exportPackage} disabled={!store?.issues.length}>Export BCF 2.1</button>
          <input ref={upload} className="bcf-file-input" type="file" accept=".bcf,application/octet-stream,application/zip" aria-label="Choose BCF 2.1 package" onChange={(event) => void importFile(event)} />
        </div>
      </header>

      {error && <p role="alert" className="bcf-message bcf-error">{error}</p>}
      {notice && <p role="status" className="bcf-message bcf-notice">{notice}</p>}
      {keptOthers && <p role="status" className="bcf-message bcf-notice" data-testid="bcf-kept-others">{BCF_KEPT_OTHERS}</p>}
      {store && <ExchangeReportDetails title="What BCF export keeps and does not carry" reports={[bcfReport(project, store.issues)]} />}

      <div className="bcf-layout">
        <form className="bcf-card bcf-create" onSubmit={createIssue}>
          <h3>New coordination topic</h3>
          <label>
            <span>Title</span>
            <input aria-label="BCF topic title" maxLength={255} value={title} onChange={(event) => setTitle(event.target.value)} />
          </label>
          <label>
            <span>Description</span>
            <textarea aria-label="BCF topic description" rows={3} maxLength={20000} value={description} onChange={(event) => setDescription(event.target.value)} />
          </label>
          <fieldset className="bcf-part-list">
            <legend>
              IFC parts to reference ({selectedReferences.length} selected{selectedReferences.length === 0 ? " — tick at least 1" : ""})
            </legend>
            <p>Select at least one design part. Its IFC GlobalId is written to the BCF viewpoint.</p>
            {components.length ? components.map((component) => (
              <label key={component.elementId} className="bcf-part-option">
                <input
                  type="checkbox"
                  aria-label={`Include ${component.label}`}
                  checked={selectedParts.includes(component.elementId)}
                  disabled={!canWrite}
                  onChange={(event) => setSelectedParts((current) => event.target.checked
                    ? [...current, component.elementId]
                    : current.filter((id) => id !== component.elementId))}
                />
                <span>{component.label}</span>
              </label>
            )) : <p>No IFC-addressable parts are present in this design.</p>}
          </fieldset>
          <button
            type="submit"
            disabled={!canWrite || !title.trim() || !selectedReferences.length}
            title={
              !canWrite
                ? "Read-only mode: editing is disabled."
                : !title.trim() && !selectedReferences.length
                  ? "Enter a topic title and tick at least one IFC part above to create an issue."
                  : !selectedReferences.length
                    ? "Tick at least one IFC part above to enable Create issue."
                    : !title.trim()
                      ? "Enter a topic title to enable Create issue."
                      : "Create a new BCF coordination issue"
            }
          >
            Create issue
          </button>
          {canWrite && (!title.trim() || !selectedReferences.length) && (
            <p className="bcf-hint" role="status" data-testid="bcf-create-hint">
              {!selectedReferences.length && !title.trim()
                ? "To enable Create issue: enter a topic title and tick at least one IFC part above."
                : !selectedReferences.length
                  ? "Tick at least one IFC part above to enable Create issue."
                  : "Enter a topic title above to enable Create issue."}
            </p>
          )}
        </form>

        <section className="bcf-card bcf-topics" aria-label="Saved BCF topics">
          <div className="bcf-topics-heading">
            <h3>Project topics</h3>
            <span>{store?.issues.length ?? 0}</span>
          </div>
          {!store?.issues.length ? <p className="bcf-empty">No issues saved for this project yet.</p> : (
            <div className="bcf-topic-list">
              {store.issues.map((issue) => (
                <button key={issue.guid} type="button" className="bcf-topic-row" aria-pressed={activeIssue?.guid === issue.guid} onClick={() => setActiveGuid(issue.guid)}>
                  <span className="bcf-topic-title">{issue.title}</span>
                  <span className="bcf-topic-meta">{issue.topicStatus} · {issue.componentRefs.length} IFC part{issue.componentRefs.length === 1 ? "" : "s"} · {issue.comments.length} comment{issue.comments.length === 1 ? "" : "s"}</span>
                </button>
              ))}
            </div>
          )}
          {activeIssue && <IssueDetail issue={activeIssue} onAddComment={addComment} comment={comment} setComment={setComment} disabled={!canWrite} />}
        </section>
      </div>
    </section>
  );
}

function IssueDetail({ issue, onAddComment, comment, setComment, disabled }: {
  issue: BcfIssue;
  onAddComment: (event: FormEvent<HTMLFormElement>) => void;
  comment: string;
  setComment: (value: string) => void;
  disabled: boolean;
}) {
  const snapshot = issue.attachments.find((item) => item.path.toLowerCase() === "snapshot.png") ??
    issue.attachments.find((item) => /\.png$/i.test(item.path));
  return (
    <article className="bcf-detail" aria-label={`BCF topic ${issue.title}`}>
      <div className="bcf-detail-head">
        <h3>{issue.title}</h3>
        <p className="bcf-topic-status">{issue.topicType} · {issue.topicStatus}</p>
      </div>
      {(snapshot || issue.description) && (
        <div className={`bcf-detail-hero${snapshot ? "" : " no-snapshot"}`}>
          {snapshot && (
            <figure className="bcf-snapshot">
              <img src={`data:image/png;base64,${snapshot.base64}`} alt={`Viewpoint snapshot for ${issue.title}`} />
              <figcaption>Viewpoint Snapshot</figcaption>
            </figure>
          )}
          {issue.description && <p className="bcf-description">{issue.description}</p>}
        </div>
      )}
      <h4>Referenced IFC parts</h4>
      {issue.componentRefs.length ? (
        <ul className="bcf-reference-list">
          {issue.componentRefs.map((reference) => <li key={reference.ifcGuid}><span>{reference.label}</span> <code>{reference.ifcGuid}</code><span>{reference.elementId ? "· linked to this design" : "· not present in this design"}</span></li>)}
        </ul>
      ) : <p className="bcf-empty">No IFC parts are linked to this topic.</p>}
      <h4>Discussion</h4>
      {issue.comments.length ? (
        <ol className="bcf-comments">
          {issue.comments.map((entry) => (
            <li key={entry.guid}>
              <div className="bcf-comment-meta">
                <b>{entry.author}</b>
                <time dateTime={entry.date}>{new Date(entry.date).toISOString().slice(0, 16).replace("T", " ")} UTC</time>
              </div>
              <p>{entry.text}</p>
            </li>
          ))}
        </ol>
      ) : <p className="bcf-empty">No comments in this topic yet.</p>}
      <form className="bcf-comment-form" onSubmit={onAddComment}>
        <label>
          <span>Add to discussion</span>
          <textarea aria-label="BCF discussion comment" rows={2} maxLength={10000} value={comment} onChange={(event) => setComment(event.target.value)} />
        </label>
        <button type="submit" disabled={disabled || !comment.trim()}>Add comment</button>
      </form>
    </article>
  );
}
