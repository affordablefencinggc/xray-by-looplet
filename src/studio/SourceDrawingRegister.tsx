import { useEffect, useState, type FormEvent } from "react";
import type { FencingJob, SourceDrawingRecord, SourceDrawingRevisionEntry } from "./domain.ts";
import {
  sourceRevisionEvidenceInventory,
  sourceDrawingRevisionStatus,
  unregisteredSourceDocumentIds,
  type SourceDrawingRegisterCommand,
} from "./sourceDrawingRegisterModel.ts";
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

export function SourceDrawingRegister({ job, onCommand }: {
  job: FencingJob;
  onCommand: (command: SourceDrawingRegisterCommand, expectedJobId: string, expectedJobRevision: number) => CommandResult;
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
            <DrawingFamily key={JSON.stringify([job.id, drawing.id])} drawing={drawing} job={job} onCommand={submitCommand} />
          ))}</div>}
      </section>
    </div>
  </section>;
}

function DrawingFamily({ drawing, job, onCommand }: {
  drawing: SourceDrawingRecord;
  job: FencingJob;
  onCommand: (command: SourceDrawingRegisterCommand, successMessage: string) => boolean;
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
        <RevisionIssue key={JSON.stringify([job.id, revision.documentId])} drawing={drawing} revision={revision} job={job} onCommand={onCommand} />
      ))}
    </div>
  </article>;
}

function RevisionIssue({ drawing, revision, job, onCommand }: {
  drawing: SourceDrawingRecord;
  revision: SourceDrawingRevisionEntry;
  job: FencingJob;
  onCommand: (command: SourceDrawingRegisterCommand, successMessage: string) => boolean;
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
