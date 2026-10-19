import { useEffect, useRef, useState, type FormEvent } from "react";
import type { FencingJob, SourceDrawingRecord, SourceDrawingRevisionEntry } from "./domain.ts";
import { createBrowserPlanStore, readVerifiedProjectPlan } from "./documents.ts";
import {
  sourceRevisionEvidenceInventory,
  sourceDrawingRevisionStatus,
  unregisteredSourceDocumentIds,
  type SourceDrawingRegisterCommand,
} from "./sourceDrawingRegisterModel.ts";
import { compareRevisionQuantities, type RevisionQuantityComparison } from "./revisionQuantityComparison.ts";
import { revisionTakeoffAssessment } from "./revisionTakeoffEvidence.ts";
import "./sourceDrawingRegister.css";

type CommandResult = { ok: boolean; error?: string };
type RegisterMode = "new-drawing" | "new-revision";

type NewSourceDraft = {
  documentId: string;
  mode: RegisterMode;
  title: string;
  drawingNumber: string;
  discipline: string;
  revisionLabel: string;
  issueDateText: string;
  drawingId: string;
  supersedesDocumentId: string;
};

function blankSourceDraft(): NewSourceDraft {
  return {
    documentId: "",
    mode: "new-drawing",
    title: "",
    drawingNumber: "",
    discipline: "",
    revisionLabel: "",
    issueDateText: "",
    drawingId: "",
    supersedesDocumentId: "",
  };
}

const revisionStatusLabel = (status: ReturnType<typeof sourceDrawingRevisionStatus>) => {
  if (status === "current") return "Current";
  if (status === "superseded") return "Superseded";
  return "Needs review";
};

export function SourceDrawingRegister({ job, onCommand, onReviewRevision }: {
  job: FencingJob;
  onCommand: (command: SourceDrawingRegisterCommand, expectedJobId: string, expectedJobRevision: number) => CommandResult;
  onReviewRevision: (documentId: string) => Promise<void> | void;
}) {
  const jobRevisionKey = JSON.stringify([job.id, job.revision]);
  const [draftState, setDraftState] = useState({ key: jobRevisionKey, value: blankSourceDraft() });
  const draft = draftState.key === jobRevisionKey ? draftState.value : blankSourceDraft();
  const [feedback, setFeedback] = useState({ jobId: job.id, error: "", message: "" });
  const error = feedback.jobId === job.id ? feedback.error : "";
  const message = feedback.jobId === job.id ? feedback.message : "";

  const register = job.sourceDrawingRegister?.drawings ?? [];
  const unregisteredIds = unregisteredSourceDocumentIds(job);
  const unregisteredDocuments = job.documents.filter((document) => unregisteredIds.has(document.id));
  const unregisteredNameCounts = new Map<string, number>();
  for (const document of unregisteredDocuments) {
    unregisteredNameCounts.set(document.name, (unregisteredNameCounts.get(document.name) ?? 0) + 1);
  }
  const selectedSource = unregisteredDocuments.find((document) => document.id === draft.documentId);
  const selectedDrawing = register.find((drawing) => drawing.id === draft.drawingId);

  function updateDraft(patch: Partial<NewSourceDraft>) {
    setDraftState({ key: jobRevisionKey, value: { ...draft, ...patch } });
    setFeedback({ jobId: job.id, error: "", message: "" });
  }

  function submitCommand(command: SourceDrawingRegisterCommand, successMessage: string): boolean {
    setFeedback({ jobId: job.id, error: "", message: "" });
    try {
      const result = onCommand(command, job.id, job.revision);
      if (!result.ok) {
        setFeedback({ jobId: job.id, error: result.error || "The source drawing register could not be updated.", message: "" });
        return false;
      }
      setFeedback({ jobId: job.id, error: "", message: successMessage });
      return true;
    } catch (failure) {
      setFeedback({ jobId: job.id, error: failure instanceof Error ? failure.message : "The source drawing register could not be updated.", message: "" });
      return false;
    }
  }

  async function reviewRevision(documentId: string) {
    setFeedback({ jobId: job.id, error: "", message: "" });
    try {
      await onReviewRevision(documentId);
    } catch (failure) {
      setFeedback({ jobId: job.id, error: failure instanceof Error ? failure.message : "This drawing issue could not be opened in Measure.", message: "" });
    }
  }

  function registerSource(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedSource) {
      setFeedback({ jobId: job.id, error: "Choose an imported source file before adding it to the register.", message: "" });
      return;
    }
    if (!selectedSource.sha256) {
      setFeedback({ jobId: job.id, error: "This source has no verified file hash, so it cannot be added to the drawing register yet.", message: "" });
      return;
    }

    if (draft.mode === "new-drawing") {
      const saved = submitCommand({
        type: "register-document",
        documentId: selectedSource.id,
        title: draft.title,
        drawingNumber: draft.drawingNumber,
        discipline: draft.discipline,
        revisionLabel: draft.revisionLabel,
        issueDateText: draft.issueDateText,
      }, "Source registered. Confirm its issue metadata to clear the review status.");
      if (saved) setDraftState({ key: jobRevisionKey, value: blankSourceDraft() });
      return;
    }

    if (!selectedDrawing || !draft.supersedesDocumentId) {
      setFeedback({ jobId: job.id, error: "Choose a drawing and explicitly select the existing issue that this source supersedes.", message: "" });
      return;
    }
    const saved = submitCommand({
      type: "add-revision",
      drawingId: selectedDrawing.id,
      documentId: selectedSource.id,
      supersedesDocumentId: draft.supersedesDocumentId,
      revisionLabel: draft.revisionLabel,
      issueDateText: draft.issueDateText,
    }, "Revision added with the selected superseded issue. Confirm its metadata and set the current issue when ready.");
    if (saved) setDraftState({ key: jobRevisionKey, value: blankSourceDraft() });
  }

  return <section className="source-drawing-register" aria-label="Project source drawing register">
    <header className="sdr-heading">
      <div>
        <span className="sdr-kicker">Project records</span>
        <h2>Source drawing register</h2>
        <p>Group imported source files into drawing families and confirm each issue from the source itself.</p>
      </div>
      <span className="sdr-count" aria-label={`${unregisteredDocuments.length} unregistered imported source files`}>
        {unregisteredDocuments.length} unregistered
      </span>
    </header>

    {error && <p className="sdr-alert" role="alert">{error}</p>}
    {message && <p className="sdr-message" role="status">{message}</p>}

    <div className="sdr-columns" data-has-drawings={register.length > 0 ? "true" : "false"}>
      <section className="sdr-add-source" aria-labelledby="sdr-add-heading">
        <div className="sdr-section-heading">
          <div>
            <h3 id="sdr-add-heading">Unassigned imported sources</h3>
            <p>All imported project documents are included, whether active in the workspace or not.</p>
          </div>
        </div>

        {unregisteredDocuments.length === 0 ? (
          <p className="sdr-empty">
            {job.documents.some((document) => document.source !== "sample")
              ? "Every imported project source is already assigned to a drawing family."
              : "No imported project source files are available yet."}
          </p>
        ) : (
          <>
          <ul className="sdr-unassigned-list" aria-label="Imported source files not registered to a drawing">
            {unregisteredDocuments.map((document) => <li key={document.id}>
              <div className="sdr-unassigned-file">
                <strong>{document.name}</strong>
                <span>{document.kind.toUpperCase()}{document.pageCount ? ` · ${document.pageCount} pages` : ""}</span>
                {unregisteredNameCounts.get(document.name)! > 1 && <span>Source record ID: {document.id}</span>}
              </div>
              <span className="sdr-unregistered-tag">Not registered</span>
              <span className="sdr-unassigned-activity">{document.id === job.activeDocumentId ? "Active in workspace" : "Not active in workspace"}</span>
            </li>)}
          </ul>
          <form className="sdr-source-form" onSubmit={registerSource}>
            <label className="sdr-field sdr-source-select">
              <span>Source file name</span>
              <select
                value={draft.documentId}
                onChange={(event) => updateDraft({ documentId: event.target.value })}
                required
              >
                <option value="">Choose an unassigned source…</option>
                {unregisteredDocuments.map((document) => (
                  <option key={document.id} value={document.id}>
                    {document.name}{unregisteredNameCounts.get(document.name)! > 1 ? ` · record ${document.id}` : ""}{document.id === job.activeDocumentId ? " · active in workspace" : ""}
                  </option>
                ))}
              </select>
            </label>
            {selectedSource && <div className="sdr-selected-source">
              <span className="sdr-file-name">{selectedSource.name}</span>
              <span>{selectedSource.kind.toUpperCase()}{selectedSource.pageCount ? ` · ${selectedSource.pageCount} pages` : ""}</span>
              {selectedSource.id === job.activeDocumentId
                ? <span className="sdr-active-tag">Active in workspace</span>
                : <span className="sdr-inactive-tag">Not active in workspace</span>}
              {!selectedSource.sha256 && <span className="sdr-hash-note">Verified file hash is missing; this source cannot be registered yet.</span>}
            </div>}

            <fieldset className="sdr-mode">
              <legend>How should this source be recorded?</legend>
              <label>
                <input
                  type="radio"
                  name="source-drawing-mode"
                  value="new-drawing"
                  checked={draft.mode === "new-drawing"}
                  onChange={() => updateDraft({ mode: "new-drawing", drawingId: "", supersedesDocumentId: "" })}
                />
                <span>Register as a new drawing</span>
              </label>
              <label>
                <input
                  type="radio"
                  name="source-drawing-mode"
                  value="new-revision"
                  checked={draft.mode === "new-revision"}
                  disabled={register.length === 0}
                  onChange={() => updateDraft({ mode: "new-revision", title: "", drawingNumber: "", discipline: "" })}
                />
                <span>Add as a revision to an existing drawing</span>
              </label>
            </fieldset>

            {draft.mode === "new-drawing" ? <div className="sdr-field-grid">
              <label className="sdr-field">
                <span>Drawing title</span>
                <input maxLength={200} required value={draft.title} onChange={(event) => updateDraft({ title: event.target.value })} />
              </label>
              <label className="sdr-field">
                <span>Drawing number <small>Optional if not shown</small></span>
                <input maxLength={80} value={draft.drawingNumber} onChange={(event) => updateDraft({ drawingNumber: event.target.value })} />
              </label>
              <label className="sdr-field">
                <span>Discipline <small>Optional if not shown</small></span>
                <input maxLength={80} value={draft.discipline} onChange={(event) => updateDraft({ discipline: event.target.value })} />
              </label>
              <label className="sdr-field">
                <span>Revision label</span>
                <input maxLength={80} required placeholder="Enter the label shown on the source" value={draft.revisionLabel} onChange={(event) => updateDraft({ revisionLabel: event.target.value })} />
              </label>
              <label className="sdr-field">
                <span>Issue date</span>
                <input maxLength={40} required placeholder="Enter the date shown on the source" value={draft.issueDateText} onChange={(event) => updateDraft({ issueDateText: event.target.value })} />
              </label>
            </div> : <div className="sdr-field-grid">
              <label className="sdr-field">
                <span>Drawing family</span>
                <select required value={draft.drawingId} onChange={(event) => updateDraft({ drawingId: event.target.value, supersedesDocumentId: "" })}>
                  <option value="">Choose a drawing family…</option>
                  {register.map((drawing) => <option key={drawing.id} value={drawing.id}>{drawing.title}{drawing.drawingNumber ? ` · ${drawing.drawingNumber}` : ""}</option>)}
                </select>
              </label>
              <label className="sdr-field">
                <span>Existing issue this source supersedes</span>
                <select required disabled={!selectedDrawing} value={draft.supersedesDocumentId} onChange={(event) => updateDraft({ supersedesDocumentId: event.target.value })}>
                  <option value="">Choose the issue it replaces…</option>
                  {selectedDrawing?.revisions.map((revision) => {
                    const source = job.documents.find((document) => document.id === revision.documentId);
                    return <option key={revision.documentId} value={revision.documentId}>
                      {revision.revisionLabel || "Unlabelled issue"}{source ? ` · ${source.name}` : " · source unavailable"}
                    </option>;
                  })}
                </select>
              </label>
              <label className="sdr-field">
                <span>New revision label</span>
                <input maxLength={80} required placeholder="Enter the label shown on the source" value={draft.revisionLabel} onChange={(event) => updateDraft({ revisionLabel: event.target.value })} />
              </label>
              <label className="sdr-field">
                <span>Issue date</span>
                <input maxLength={40} required placeholder="Enter the date shown on the source" value={draft.issueDateText} onChange={(event) => updateDraft({ issueDateText: event.target.value })} />
              </label>
            </div>}

            <p className="sdr-guidance">Enter drawing and issue details from the source document. The file name is shown for identification only and is not used to assign a drawing or determine its revision.</p>
            <button className="sdr-primary" type="submit" disabled={!selectedSource || !selectedSource.sha256}>
              {draft.mode === "new-drawing" ? "Register source drawing" : "Add linked revision"}
            </button>
          </form>
          </>
        )}
      </section>

      <section className="sdr-families" aria-labelledby="sdr-families-heading">
        <div className="sdr-section-heading">
          <div>
            <h3 id="sdr-families-heading">Drawing families</h3>
            <p>Current and superseded labels follow the recorded issue links and explicit current selection.</p>
          </div>
          <span className="sdr-count">{register.length} {register.length === 1 ? "drawing" : "drawings"}</span>
        </div>

        {register.length === 0 ? <p className="sdr-empty">No source drawing families have been registered yet.</p> :
          <div className="sdr-family-list">{register.map((drawing) => (
            <DrawingFamily key={JSON.stringify([job.id, drawing.id])} drawing={drawing} job={job} onCommand={submitCommand} onReviewRevision={reviewRevision} />
          ))}</div>}
      </section>
    </div>
  </section>;
}

function DrawingFamily({ drawing, job, onCommand, onReviewRevision }: {
  drawing: SourceDrawingRecord;
  job: FencingJob;
  onCommand: (command: SourceDrawingRegisterCommand, successMessage: string) => boolean;
  onReviewRevision: (documentId: string) => Promise<void>;
}) {
  const [identity, setIdentity] = useState({
    title: drawing.title,
    drawingNumber: drawing.drawingNumber ?? "",
    discipline: drawing.discipline ?? "",
  });
  const identityChanged = identity.title !== drawing.title ||
    identity.drawingNumber !== (drawing.drawingNumber ?? "") ||
    identity.discipline !== (drawing.discipline ?? "");

  useEffect(() => {
    setIdentity({
      title: drawing.title,
      drawingNumber: drawing.drawingNumber ?? "",
      discipline: drawing.discipline ?? "",
    });
  }, [job.revision, drawing.title, drawing.drawingNumber, drawing.discipline]);

  function saveIdentity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onCommand({
      type: "edit-drawing",
      drawingId: drawing.id,
      title: identity.title,
      drawingNumber: identity.drawingNumber,
      discipline: identity.discipline,
    }, `Saved drawing details for “${identity.title.trim()}”. Confirm each issue's metadata again after an identity change.`);
  }

  return <article className="sdr-family">
    <header className="sdr-family-heading">
      <div>
        <span className="sdr-kicker">Drawing family</span>
        <h4>{drawing.title}</h4>
        <p>{[drawing.drawingNumber, drawing.discipline].filter(Boolean).join(" · ") || "Drawing number and discipline not entered"}</p>
      </div>
      <span className="sdr-count">{drawing.revisions.length} {drawing.revisions.length === 1 ? "issue" : "issues"}</span>
    </header>

    <form className="sdr-identity-form" onSubmit={saveIdentity}>
      <label className="sdr-field">
        <span>Drawing title</span>
        <input maxLength={200} required value={identity.title} onChange={(event) => setIdentity((current) => ({ ...current, title: event.target.value }))} />
      </label>
      <label className="sdr-field">
        <span>Drawing number</span>
        <input maxLength={80} value={identity.drawingNumber} onChange={(event) => setIdentity((current) => ({ ...current, drawingNumber: event.target.value }))} />
      </label>
      <label className="sdr-field">
        <span>Discipline</span>
        <input maxLength={80} value={identity.discipline} onChange={(event) => setIdentity((current) => ({ ...current, discipline: event.target.value }))} />
      </label>
      <p className="sdr-guidance">Changing drawing identity will require source metadata to be confirmed again for every issue.</p>
      <button className="sdr-secondary" type="submit" disabled={!identityChanged || !identity.title.trim()}>Save drawing identity</button>
    </form>

    <div className="sdr-revision-list" aria-label={`Issues of ${drawing.title}`}>
      {drawing.revisions.map((revision) => (
        <RevisionIssue key={JSON.stringify([job.id, revision.documentId])} drawing={drawing} revision={revision} job={job} onCommand={onCommand} onReviewRevision={onReviewRevision} />
      ))}
    </div>
    <RevisionQuantityComparisonPanel drawing={drawing} job={job} onCommand={onCommand} onReviewRevision={onReviewRevision} />
  </article>;
}

function RevisionQuantityComparisonPanel({ drawing, job, onCommand, onReviewRevision }: {
  drawing: SourceDrawingRecord;
  job: FencingJob;
  onCommand: (command: SourceDrawingRegisterCommand, successMessage: string) => boolean;
  onReviewRevision: (documentId: string) => Promise<void>;
}) {
  const current = drawing.revisions.find((revision) => revision.documentId === drawing.currentDocumentId) ?? null;
  const ancestors: SourceDrawingRevisionEntry[] = [];
  const byId = new Map(drawing.revisions.map((revision) => [revision.documentId, revision]));
  const visited = new Set<string>();
  let cursor = current?.supersedesDocumentId ?? null;
  while (cursor && !visited.has(cursor)) {
    const ancestor = byId.get(cursor);
    if (!ancestor) break;
    ancestors.push(ancestor);
    visited.add(cursor);
    cursor = ancestor.supersedesDocumentId;
  }
  const [baseDocumentId, setBaseDocumentId] = useState(ancestors[0]?.documentId ?? "");
  const [busyDocumentId, setBusyDocumentId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [comparisonState, setComparison] = useState<{ key: string; result: RevisionQuantityComparison } | null>(null);
  const [coverageDrafts, setCoverageDrafts] = useState<Record<string, { evidenceFingerprint: string; coveredItemIds: string[] }>>({});
  const comparisonRequest = useRef(0);
  const firstAncestorDocumentId = ancestors[0]?.documentId ?? "";
  const jobRevisionKey = `${job.id}:${job.revision}`;
  const comparisonKey = JSON.stringify([job.id, job.revision, drawing.id, baseDocumentId, current?.documentId ?? null]);
  const comparisonKeyRef = useRef(comparisonKey);
  comparisonKeyRef.current = comparisonKey;
  const comparison = comparisonState?.key === comparisonKey ? comparisonState.result : null;

  useEffect(() => {
    comparisonRequest.current += 1;
    setBaseDocumentId(firstAncestorDocumentId);
    setComparison(null);
    setError("");
    setMessage("");
    setBusyDocumentId("");
    setCoverageDrafts({});
    return () => { comparisonRequest.current += 1; };
  }, [jobRevisionKey, drawing.id, firstAncestorDocumentId, current?.documentId]);

  function invalidateComparison() {
    comparisonRequest.current += 1;
    setComparison(null);
    setError("");
    setMessage("");
    setBusyDocumentId("");
  }

  function toggleCoveredItem(revision: SourceDrawingRevisionEntry, evidenceFingerprint: string, itemId: string, checked: boolean, existingIds: string[]) {
    setCoverageDrafts((previous) => {
      const existing = previous[revision.documentId]?.evidenceFingerprint === evidenceFingerprint
        ? previous[revision.documentId]!.coveredItemIds
        : existingIds;
      const next = new Set(existing);
      if (checked) next.add(itemId);
      else next.delete(itemId);
      return { ...previous, [revision.documentId]: { evidenceFingerprint, coveredItemIds: [...next].sort() } };
    });
  }

  async function confirmCompleteness(revision: SourceDrawingRevisionEntry, evidenceFingerprint: string, coveredItemIds: string[]) {
    setError("");
    setMessage("");
    invalidateComparison();
    setBusyDocumentId(revision.documentId);
    try {
      const document = job.documents.find((entry) => entry.id === revision.documentId);
      if (!document || !revision.metadataConfirmed) throw new Error("Confirm the source issue's drawing metadata before reviewing its takeoff.");
      await readVerifiedProjectPlan(job.id, document);
      const assessment = revisionTakeoffAssessment(job, drawing.id, revision.documentId);
      if (assessment.status !== "ready") throw new Error(assessment.reason);
      if (assessment.evidenceFingerprint !== evidenceFingerprint) throw new Error("This issue's evidence changed while it was being reviewed. Review the updated quantities before confirming.");
      const requiredIds = assessment.items.map((item) => item.itemId).sort();
      const submittedIds = [...new Set(coveredItemIds)].sort();
      if (requiredIds.length === 0) throw new Error("No takeoff items are available to review. Add the project's takeoff items before confirming coverage.");
      if (JSON.stringify(requiredIds) !== JSON.stringify(submittedIds)) throw new Error("Review and check every takeoff item, including items with an explicit zero quantity.");
      const saved = onCommand({ type: "confirm-takeoff-completeness", drawingId: drawing.id, documentId: revision.documentId, evidenceFingerprint, coveredItemIds: submittedIds }, "Takeoff completeness confirmed for this exact source issue.");
      if (!saved) throw new Error("The project changed before the confirmation could be saved. Review the issue again.");
      setMessage("Takeoff coverage was confirmed against the exact stored drawing and current evidence.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not confirm takeoff completeness for this issue.");
    } finally {
      setBusyDocumentId("");
    }
  }

  async function runComparison() {
    setError("");
    setMessage("");
    setComparison(null);
    if (!current || !baseDocumentId) {
      setError("Choose a prior linked issue and a current issue before comparing.");
      return;
    }
    const requestId = ++comparisonRequest.current;
    const requestKey = comparisonKey;
    setBusyDocumentId("compare");
    try {
      const store = createBrowserPlanStore();
      const result = await compareRevisionQuantities(job, drawing.id, baseDocumentId, current.documentId, store);
      if (comparisonRequest.current !== requestId || requestKey !== comparisonKeyRef.current) return;
      setComparison({ key: requestKey, result });
    } catch (failure) {
      if (comparisonRequest.current === requestId && requestKey === comparisonKeyRef.current)
        setError(failure instanceof Error ? failure.message : "Could not verify both source drawings for comparison.");
    } finally {
      if (comparisonRequest.current === requestId && requestKey === comparisonKeyRef.current) setBusyDocumentId("");
    }
  }

  if (drawing.revisions.length < 2) return null;

  return <section className="sdr-revision-compare" aria-label={`Revision quantity comparison for ${drawing.title}`}>
    <header className="sdr-section-heading">
      <div>
        <h3>Compare revision quantities</h3>
        <p>Read-only comparison of measured base quantities between explicitly linked drawing issues.</p>
      </div>
    </header>
    <p className="sdr-guidance">Before comparing, confirm takeoff coverage for both issues after reviewing their source-linked measurements. This confirmation is tied to an evidence fingerprint and becomes stale if the source, geometry, calibration, assignment, item list, or overlap review changes. Waste allowances are excluded.</p>

    <div className="sdr-completeness-list" aria-label="Takeoff review coverage by issue">
      {drawing.revisions.map((revision) => {
        const assessment = revisionTakeoffAssessment(job, drawing.id, revision.documentId);
        const fingerprint = assessment.status === "ready" ? assessment.evidenceFingerprint : null;
        const savedIds = fingerprint && revision.takeoffCompleteness?.scope === "quantity-v1" && revision.takeoffCompleteness.evidenceFingerprint === fingerprint
          ? revision.takeoffCompleteness.coveredItemIds ?? []
          : [];
        const draft = fingerprint && coverageDrafts[revision.documentId]?.evidenceFingerprint === fingerprint
          ? coverageDrafts[revision.documentId]!.coveredItemIds
          : savedIds;
        const covered = new Set(draft);
        const allItemsCovered = assessment.status === "ready" && assessment.items.length > 0 && assessment.items.every((item) => covered.has(item.itemId));
        const confirmed = Boolean(allItemsCovered && fingerprint && revision.takeoffCompleteness?.scope === "quantity-v1" && revision.takeoffCompleteness.evidenceFingerprint === fingerprint && assessment.items.every((item) => (revision.takeoffCompleteness?.coveredItemIds ?? []).includes(item.itemId)));
        const document = job.documents.find((entry) => entry.id === revision.documentId);
        const status = sourceDrawingRevisionStatus(drawing, revision.documentId);
        return <div className="sdr-completeness-row" key={`${revision.documentId}-complete`}>
          <div className="sdr-completeness-copy">
            <strong>{revision.revisionLabel || document?.name || "Drawing issue"}</strong>
            <span>{status === "needs-review" ? "Lineage or metadata needs review" : confirmed ? `Coverage confirmed · ${revision.takeoffCompleteness?.confirmedAt}` : assessment.status === "ready" ? "Review and check every measured or zero-quantity item below." : assessment.reason}</span>
          </div>
          {assessment.status === "ready" && <fieldset className="sdr-assessment-items">
            <legend>Takeoff items · {assessment.items.length}</legend>
            {assessment.items.length === 0 ? <p className="sdr-evidence-note">No takeoff items are available. Add the project item list before confirming this issue as complete.</p> : assessment.items.map((item) => <label className="sdr-assessment-item" key={item.itemId}>
              <input
                type="checkbox"
                checked={covered.has(item.itemId)}
                disabled={busyDocumentId !== "" || confirmed}
                onChange={(event) => toggleCoveredItem(revision, fingerprint!, item.itemId, event.currentTarget.checked, savedIds)}
              />
              <span className="sdr-assessment-item-copy"><strong>{item.itemName}</strong><small>{item.kind} · {formatQuantity(item.quantity)} {item.unit} · {item.measurementCount} measured</small></span>
            </label>)}
          </fieldset>}
          {assessment.status === "unavailable" && <p className="sdr-alert" role="status">Coverage review unavailable: {assessment.reason}</p>}
          <button
            type="button"
            className="sdr-secondary sdr-confirm-coverage"
            disabled={busyDocumentId !== "" || !fingerprint || !revision.metadataConfirmed || !allItemsCovered || confirmed}
            onClick={() => void confirmCompleteness(revision, fingerprint!, [...covered])}
          >
            {busyDocumentId === revision.documentId ? "Verifying source…" : confirmed ? "Takeoff coverage confirmed" : "Confirm reviewed item coverage"}
          </button>
        </div>;
      })}
    </div>

    {ancestors.length === 0 || !current ? <p className="sdr-empty">Select a current issue with an explicitly linked prior revision to compare their quantities.</p> : <div className="sdr-compare-controls">
      <label className="sdr-field">
        <span>Prior issue</span>
        <select value={baseDocumentId} onChange={(event) => { invalidateComparison(); setBaseDocumentId(event.target.value); }}>
          {ancestors.map((revision) => {
            const document = job.documents.find((entry) => entry.id === revision.documentId);
            return <option key={revision.documentId} value={revision.documentId}>{revision.revisionLabel || document?.name || revision.documentId}</option>;
          })}
        </select>
      </label>
      <div className="sdr-compare-current"><span>Current issue</span><strong>{current.revisionLabel || job.documents.find((entry) => entry.id === current.documentId)?.name || current.documentId}</strong></div>
      <button type="button" className="sdr-primary" disabled={busyDocumentId !== "" || ancestors.length === 0 || !ancestors.some((entry) => entry.documentId === baseDocumentId)} onClick={() => void runComparison()}>
        {busyDocumentId === "compare" ? "Verifying and comparing…" : "Compare quantities"}
      </button>
    </div>}

    {error && <p className="sdr-alert" role="alert">{error}</p>}
    {message && <p className="sdr-message" role="status">{message}</p>}
    {comparison?.status === "unavailable" && <p className="sdr-alert" role="status">Comparison unavailable: {comparison.reason}</p>}
    {comparison?.status === "ready" && <div className="sdr-compare-result" role="region" aria-label="Revision quantity comparison result">
      <p className="sdr-evidence-note">
        {comparison.base.revisionLabel || comparison.base.name} <code>{comparison.base.documentId} · SHA-256 {comparison.base.sha256}</code>
        <span aria-hidden="true"> → </span>
        {comparison.revised.revisionLabel || comparison.revised.name} <code>{comparison.revised.documentId} · SHA-256 {comparison.revised.sha256}</code>
      </p>
      <div className="sdr-compare-source-links" aria-label="Review the exact compared source issues">
        <button type="button" className="sdr-quiet" onClick={() => void onReviewRevision(comparison.base.documentId)}>Review prior issue in Measure · {comparison.base.revisionLabel || comparison.base.name}</button>
        <button type="button" className="sdr-quiet" onClick={() => void onReviewRevision(comparison.revised.documentId)}>Review current issue in Measure · {comparison.revised.revisionLabel || comparison.revised.name}</button>
      </div>
      {comparison.rows.length === 0 ? <p className="sdr-empty">No named takeoff items were recorded in either issue.</p> : <div className="sdr-compare-table-wrap"><table className="sdr-compare-table">
        <thead><tr><th>Takeoff item</th><th>Prior</th><th>Current</th><th>Change</th><th>Difference</th></tr></thead>
        <tbody>{comparison.rows.map((row) => <tr key={row.itemId}>
          <th scope="row">{row.itemName}</th><td data-label="Prior">{formatQuantity(row.before)} {row.unit}</td><td data-label="Current">{formatQuantity(row.after)} {row.unit}</td><td data-label="Change">{row.change}</td><td data-label="Difference">{row.delta > 0 ? "+" : ""}{formatQuantity(row.delta)} {row.unit}</td>
        </tr>)}</tbody>
      </table></div>}
      <p className="sdr-evidence-note">Quantities use the app’s measured takeoff rules and exact source-bound workspaces. This comparison does not certify design compliance or replace a professional drawing review.</p>
    </div>}
  </section>;
}

function formatQuantity(value: number): string {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 }).format(value);
}

function RevisionIssue({ drawing, revision, job, onCommand, onReviewRevision }: {
  drawing: SourceDrawingRecord;
  revision: SourceDrawingRevisionEntry;
  job: FencingJob;
  onCommand: (command: SourceDrawingRegisterCommand, successMessage: string) => boolean;
  onReviewRevision: (documentId: string) => Promise<void>;
}) {
  const source = job.documents.find((document) => document.id === revision.documentId);
  const predecessor = revision.supersedesDocumentId
    ? job.documents.find((document) => document.id === revision.supersedesDocumentId)
    : undefined;
  const status = sourceDrawingRevisionStatus(drawing, revision.documentId);
  const inventory = sourceRevisionEvidenceInventory(job, drawing.id, revision.documentId);
  const selectedAsCurrent = drawing.currentDocumentId === revision.documentId;
  const [metadata, setMetadata] = useState({
    revisionLabel: revision.revisionLabel ?? "",
    issueDateText: revision.issueDateText ?? "",
  });

  useEffect(() => {
    setMetadata({
      revisionLabel: revision.revisionLabel ?? "",
      issueDateText: revision.issueDateText ?? "",
    });
  }, [job.revision, revision.revisionLabel, revision.issueDateText]);

  function confirmMetadata(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onCommand({
      type: "confirm-revision",
      drawingId: drawing.id,
      documentId: revision.documentId,
      revisionLabel: metadata.revisionLabel,
      issueDateText: metadata.issueDateText,
      confirmed: true,
    }, "Source issue metadata confirmed.");
  }

  function reopenMetadata() {
    onCommand({
      type: "confirm-revision",
      drawingId: drawing.id,
      documentId: revision.documentId,
      revisionLabel: metadata.revisionLabel,
      issueDateText: metadata.issueDateText,
      confirmed: false,
    }, "Metadata review reopened for this source issue.");
  }

  return <article className="sdr-issue">
    <header className="sdr-issue-heading">
      <div className="sdr-issue-file">
        <span className="sdr-file-caption">Source file name</span>
        <strong>{source?.name ?? "Source file unavailable"}</strong>
      </div>
      <span className={`sdr-status sdr-status-${status}`} aria-label={`Revision status: ${revisionStatusLabel(status)}`}>
        {revisionStatusLabel(status)}
      </span>
    </header>

    <div className="sdr-issue-context">
      <span>{revision.revisionLabel || "Revision label not entered"}</span>
      <span>{revision.issueDateText || "Issue date not entered"}</span>
      <span>{source?.id === job.activeDocumentId ? "Active in workspace" : "Not active in workspace"}</span>
      {revision.supersedesDocumentId && <span>Explicitly supersedes: {predecessor?.name ?? "Source file unavailable"}</span>}
      {selectedAsCurrent && status === "needs-review" && <span>This issue is explicitly selected as current; its metadata or lineage still needs review.</span>}
    </div>

    <details className="sdr-evidence-inventory">
      <summary>
        <span>Source-linked work</span>
        <span className="sdr-evidence-count">Read-only counts</span>
      </summary>
      <p className="sdr-evidence-note">
        {inventory.sourceState === "missing" ? "Registered source document is missing or unhashed; counts are withheld. "
          : inventory.sourceState === "hash-mismatch" ? "Imported source hash differs from the registered issue; counts are withheld. "
          : inventory.workspaceState === "active" ? "Active issue workspace. "
          : inventory.workspaceState === "saved" ? "Saved issue workspace. "
          : inventory.workspaceState === "not-recorded" ? "No saved workspace for this issue. "
          : inventory.workspaceState === "hash-mismatch" ? "Saved workspace hash differs from this issue; its workspace records are excluded. "
          : "Issue source identity could not be verified; counts are withheld. "}
        Counts include explicit document ID and exact file-hash matches only. Legacy or mismatched records are not inferred.
      </p>
      <dl className="sdr-evidence-counts">
        <div><dt>Calibration candidates</dt><dd>{inventory.counts.calibrationCandidates}</dd></div>
        <div><dt>Measured runs</dt><dd>{inventory.counts.measuredRuns}</dd></div>
        <div><dt>Gates</dt><dd>{inventory.counts.gates}</dd></div>
        <div><dt>Source annotations</dt><dd>{inventory.counts.sourceAnnotations}</dd></div>
        <div><dt>Assigned measurements</dt><dd>{inventory.counts.assignedMeasurements}</dd></div>
        <div><dt>Model-part links</dt><dd>{inventory.counts.modelPartLinks}</dd></div>
        <div><dt>Overlap reviews</dt><dd>{inventory.counts.overlapReviews}</dd></div>
        <div><dt>Supporting-document references</dt><dd>{inventory.counts.supportingDocumentReferences}</dd></div>
      </dl>
      <p className="sdr-evidence-note">This is a saved-link inventory. It does not compare drawing geometry or recalculate quantities.</p>
    </details>

    <form className="sdr-metadata-form" onSubmit={confirmMetadata}>
      <label className="sdr-field">
        <span>Revision label</span>
        <input maxLength={80} value={metadata.revisionLabel} onChange={(event) => setMetadata((current) => ({ ...current, revisionLabel: event.target.value }))} />
      </label>
      <label className="sdr-field">
        <span>Issue date as shown on source</span>
        <input maxLength={40} value={metadata.issueDateText} onChange={(event) => setMetadata((current) => ({ ...current, issueDateText: event.target.value }))} />
      </label>
      <div className="sdr-issue-actions">
        <button className="sdr-quiet" type="button" disabled={!source} onClick={() => void onReviewRevision(revision.documentId)}>Review this issue in Measure</button>
        <button className="sdr-secondary" type="submit">Confirm source metadata</button>
        {revision.metadataConfirmed && <button className="sdr-quiet" type="button" onClick={reopenMetadata}>Reopen metadata review</button>}
        <button
          className="sdr-quiet"
          type="button"
          disabled={selectedAsCurrent}
          onClick={() => onCommand({ type: "set-current", drawingId: drawing.id, documentId: revision.documentId }, "Current source issue selection updated.")}
        >
          {selectedAsCurrent ? "Selected as current issue" : "Set as current issue"}
        </button>
      </div>
    </form>
  </article>;
}
