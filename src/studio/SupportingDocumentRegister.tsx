import { useEffect, useId, useState, type FormEvent } from "react";
import type {
  FencingJob,
  RequiredSupportingDocument,
  SupportingDocumentScope,
  SupportingDocumentRegisterEntry,
  SupportingDocumentType,
  SupportingDrawingReference,
} from "./domain.ts";
import {
  getSupportingDocumentRequirementStatus,
  type SupportingDocumentRegisterCommand,
  type SupportingDocumentRequirementStatus,
} from "./supportingDocumentRegisterModel.ts";
import "./supportingDocumentRegister.css";

type CommandResult = { ok: boolean; error?: string };
type Scope = SupportingDocumentScope;
type DocumentType = SupportingDocumentType;
type ReviewState = SupportingDocumentRegisterEntry["reviewState"];

const documentTypes: Array<{ value: DocumentType; label: string }> = [
  { value: "survey", label: "Survey" },
  { value: "geotechnical-report", label: "Geotechnical report" },
  { value: "engineering-report", label: "Engineering report" },
  { value: "services-plan", label: "Services plan" },
  { value: "approval", label: "Approval" },
  { value: "specification", label: "Specification" },
  { value: "schedule", label: "Schedule" },
  { value: "other", label: "Other supporting document" },
];

const reviewStates: Array<{ value: ReviewState; label: string }> = [
  { value: "needs-review", label: "Needs review" },
  { value: "confirmed-current", label: "Confirmed current" },
  { value: "superseded", label: "Operator-marked older evidence" },
];

type DrawingReference = SupportingDrawingReference;
type ScopeDraft = { kind: "project" | "drawings"; drawingIds: string[]; drawingReferences: DrawingReference[] };

type RegisterDraft = {
  documentId: string;
  type: DocumentType;
  title: string;
  scope: ScopeDraft;
  note: string;
};

type RequirementDraft = {
  type: DocumentType;
  label: string;
  scope: ScopeDraft;
};

function blankScope(): ScopeDraft {
  return { kind: "project", drawingIds: [], drawingReferences: [] };
}

function blankRegisterDraft(): RegisterDraft {
  return { documentId: "", type: "survey", title: "", scope: blankScope(), note: "" };
}

function blankRequirementDraft(): RequirementDraft {
  return { type: "survey", label: "", scope: blankScope() };
}

function toScope(scope: ScopeDraft): Scope {
  return scope.kind === "project"
    ? { kind: "project" }
    : { kind: "drawings", drawingIds: [...scope.drawingIds] };
}

function scopeSummary(scope: Scope): string {
  return scope.kind === "project" ? "Whole project" : `${scope.drawingIds.length} linked ${scope.drawingIds.length === 1 ? "drawing" : "drawings"}`;
}

function statusLabel(status: SupportingDocumentRequirementStatus["status"]): string {
  switch (status) {
    case "satisfied": return "Evidence linked";
    case "needs-review": return "Needs review";
    case "superseded": return "Operator-marked older evidence";
    case "missing": return "No evidence linked";
  }
}

function statusTone(status: SupportingDocumentRequirementStatus["status"]): string {
  return `sdr-support-status-${status}`;
}

function typeLabel(type: DocumentType): string {
  return documentTypes.find((item) => item.value === type)?.label ?? "Supporting document";
}

function scopeDraftFrom(scope: Scope, drawingReferences: DrawingReference[] = []): ScopeDraft {
  return scope.kind === "project"
    ? { kind: "project", drawingIds: [], drawingReferences: [] }
    : { kind: "drawings", drawingIds: [...scope.drawingIds], drawingReferences: [...drawingReferences] };
}

function hasDrawingReferences(scope: ScopeDraft): boolean {
  return scope.kind !== "drawings" || scope.drawingIds.length === scope.drawingReferences.length &&
    scope.drawingIds.every((drawingId) => scope.drawingReferences.some((reference) => reference.drawingId === drawingId && reference.sourceDocumentId && reference.sourceSha256));
}

function assignedDocumentIds(job: FencingJob): Set<string> {
  const ids = new Set<string>();
  for (const drawing of job.sourceDrawingRegister?.drawings ?? []) {
    for (const revision of drawing.revisions) ids.add(revision.documentId);
  }
  for (const entry of job.supportingDocumentRegister?.entries ?? []) ids.add(entry.documentId);
  return ids;
}

export function SupportingDocumentRegister({ job, onCommand }: {
  job: FencingJob;
  onCommand: (
    command: SupportingDocumentRegisterCommand,
    expectedJobId: string,
    expectedJobRevision: number,
  ) => CommandResult;
}) {
  const formId = useId();
  const jobRevisionKey = JSON.stringify([job.id, job.revision]);
  const [registerDraftState, setRegisterDraftState] = useState({ key: jobRevisionKey, value: blankRegisterDraft() });
  const [requirementDraftState, setRequirementDraftState] = useState({ key: jobRevisionKey, value: blankRequirementDraft() });
  const registerDraft = registerDraftState.key === jobRevisionKey ? registerDraftState.value : blankRegisterDraft();
  const requirementDraft = requirementDraftState.key === jobRevisionKey ? requirementDraftState.value : blankRequirementDraft();
  const [feedback, setFeedback] = useState({ jobId: job.id, error: "", message: "" });
  const error = feedback.jobId === job.id ? feedback.error : "";
  const message = feedback.jobId === job.id ? feedback.message : "";

  const drawings = job.sourceDrawingRegister?.drawings ?? [];
  const entries = job.supportingDocumentRegister?.entries ?? [];
  const requirements = job.supportingDocumentRegister?.requirements ?? [];
  const assignedIds = assignedDocumentIds(job);
  const candidates = job.documents.filter((document) =>
    document.source !== "sample" && Boolean(document.sha256) && !assignedIds.has(document.id));
  const selectedSource = candidates.find((document) => document.id === registerDraft.documentId);
  const requirementStatuses = getSupportingDocumentRequirementStatus(job);

  function setRegisterDraft(patch: Partial<RegisterDraft>) {
    setRegisterDraftState({ key: jobRevisionKey, value: { ...registerDraft, ...patch } });
    setFeedback({ jobId: job.id, error: "", message: "" });
  }

  function setRequirementDraft(patch: Partial<RequirementDraft>) {
    setRequirementDraftState({ key: jobRevisionKey, value: { ...requirementDraft, ...patch } });
    setFeedback({ jobId: job.id, error: "", message: "" });
  }

  function submitCommand(command: SupportingDocumentRegisterCommand, successMessage: string): boolean {
    setFeedback({ jobId: job.id, error: "", message: "" });
    try {
      const result = onCommand(command, job.id, job.revision);
      if (!result.ok) {
        setFeedback({ jobId: job.id, error: result.error || "The supporting-document register could not be updated.", message: "" });
        return false;
      }
      setFeedback({ jobId: job.id, error: "", message: successMessage });
      return true;
    } catch (failure) {
      setFeedback({
        jobId: job.id,
        error: failure instanceof Error ? failure.message : "The supporting-document register could not be updated.",
        message: "",
      });
      return false;
    }
  }

  function registerDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedSource || !selectedSource.sha256) {
      setFeedback({ jobId: job.id, error: "Choose an imported source with a verified file hash.", message: "" });
      return;
    }
    if (!registerDraft.title.trim()) {
      setFeedback({ jobId: job.id, error: "Enter the document title as shown on the source.", message: "" });
      return;
    }
    if (registerDraft.scope.kind === "drawings" && registerDraft.scope.drawingIds.length === 0) {
      setFeedback({ jobId: job.id, error: "Choose at least one drawing for this document's scope.", message: "" });
      return;
    }
    if (!hasDrawingReferences(registerDraft.scope)) {
      setFeedback({ jobId: job.id, error: "Choose the exact source issue linked to each selected drawing.", message: "" });
      return;
    }

    const saved = submitCommand({
      type: "register-supporting-document",
      documentId: selectedSource.id,
      documentType: registerDraft.type,
      title: registerDraft.title,
      scope: toScope(registerDraft.scope),
      drawingReferences: registerDraft.scope.kind === "drawings" ? registerDraft.scope.drawingReferences : [],
      note: registerDraft.note,
    }, "Supporting document added. Confirm its type, scope and currentness from the source itself.");
    if (saved) setRegisterDraftState({ key: jobRevisionKey, value: blankRegisterDraft() });
  }

  function addRequirement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!requirementDraft.label.trim()) {
      setFeedback({ jobId: job.id, error: "Give the required-document check a clear label.", message: "" });
      return;
    }
    if (requirementDraft.scope.kind === "drawings" && requirementDraft.scope.drawingIds.length === 0) {
      setFeedback({ jobId: job.id, error: "Choose at least one drawing for this required-document check.", message: "" });
      return;
    }

    const saved = submitCommand({
      type: "require-supporting-document",
      documentType: requirementDraft.type,
      label: requirementDraft.label,
      scope: toScope(requirementDraft.scope),
    }, "Required-document check added. Its status follows only the explicit records and review states in this project.");
    if (saved) setRequirementDraftState({ key: jobRevisionKey, value: blankRequirementDraft() });
  }

  return <section className="supporting-document-register" aria-labelledby={`${formId}-heading`}>
    <header className="sdr-support-heading">
      <div>
        <span className="sdr-support-kicker">Project records</span>
        <h2 id={`${formId}-heading`}>Supporting documents</h2>
        <p>Record site and technical documents, link them to drawings, and check required evidence.</p>
      </div>
      <span className="sdr-support-count" aria-label={`${entries.length} supporting documents recorded`}>
        {entries.length} recorded
      </span>
    </header>

    <p className="sdr-support-guidance">
      Document roles, drawing links and currentness are operator-confirmed. Marking evidence as older is an operator assessment; no replacement chain is inferred.
    </p>

    {error && <p className="sdr-support-alert" role="alert">{error}</p>}
    {message && <p className="sdr-support-message" role="status">{message}</p>}

    <section className="sdr-support-panel" aria-labelledby={`${formId}-register-title`}>
      <div className="sdr-support-section-heading">
        <div>
          <h3 id={`${formId}-register-title`}>Add a supporting document</h3>
          <p>Choose an imported, hash-verified file and enter its role and scope from the source.</p>
        </div>
        <span className="sdr-support-count">{candidates.length} available</span>
      </div>

      {candidates.length === 0 ? <p className="sdr-support-empty">
        {job.documents.some((document) => document.source !== "sample")
          ? "No unassigned imported files with verified hashes are available. Sources already in the drawing or supporting-document register are excluded."
          : "Import a project document before adding it here. Sample documents are not eligible."}
      </p> : <form className="sdr-support-form" onSubmit={registerDocument}>
        <label className="sdr-support-field sdr-support-source-field">
          <span>Imported source file</span>
          <select required value={registerDraft.documentId} onChange={(event) => setRegisterDraft({ documentId: event.target.value })}>
            <option value="">Choose an unassigned verified source…</option>
            {candidates.map((document) => <option key={document.id} value={document.id}>{document.name}</option>)}
          </select>
        </label>
        {selectedSource && <div className="sdr-support-selected-source">
          <strong>{selectedSource.name}</strong>
          <span>{selectedSource.kind.toUpperCase()}{selectedSource.pageCount ? ` · ${selectedSource.pageCount} pages` : ""}</span>
          <span>{selectedSource.id === job.activeDocumentId ? "Active in workspace" : "Imported in this project"}</span>
          <span>Source file hash verified</span>
        </div>}

        <div className="sdr-support-field-grid">
          <label className="sdr-support-field">
            <span>Document type</span>
            <select value={registerDraft.type} onChange={(event) => setRegisterDraft({ type: event.target.value as DocumentType })}>
              {documentTypes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label className="sdr-support-field">
            <span>Title as shown on the source</span>
            <input required maxLength={200} value={registerDraft.title} onChange={(event) => setRegisterDraft({ title: event.target.value })} />
          </label>
        </div>
        <ScopeEditor id={`${formId}-new-scope`} scope={registerDraft.scope} drawings={drawings} job={job} requireIssueReferences onChange={(scope) => setRegisterDraft({ scope })} />
        <label className="sdr-support-field">
          <span>Note <small>Optional</small></span>
          <textarea maxLength={1000} rows={2} value={registerDraft.note} onChange={(event) => setRegisterDraft({ note: event.target.value })} />
        </label>
        <button className="sdr-support-primary" type="submit" disabled={!selectedSource}>Add supporting document</button>
      </form>}
    </section>

    <section className="sdr-support-panel" aria-labelledby={`${formId}-requirements-title`}>
      <div className="sdr-support-section-heading">
        <div>
          <h3 id={`${formId}-requirements-title`}>Required-document checks</h3>
          <p>Add checks that apply to this project. Nothing is marked missing unless you explicitly record a requirement.</p>
        </div>
        <span className="sdr-support-count">{requirements.length} checks</span>
      </div>

      {requirementStatuses.length > 0 && <ul className="sdr-support-requirement-list" aria-label="Supporting document requirement status">
        {requirementStatuses.map((item) => {
          const requirement = requirements.find((candidate) => candidate.id === item.requirementId);
          if (!requirement) return null;
          return <RequirementStatusRow
            key={item.requirementId}
            item={item}
            requirement={requirement}
            job={job}
            entries={entries}
            onRemove={() => submitCommand({ type: "remove-supporting-document-requirement", requirementId: item.requirementId }, "Required-document check removed.")}
            onLinkEvidence={(evidenceEntryIds) => submitCommand({
              type: "link-supporting-document-evidence",
              requirementId: item.requirementId,
              evidenceEntryIds,
            }, "Explicit evidence links saved for this required-document check.")}
          />;
        })}
      </ul>}
      {requirements.length === 0 && <p className="sdr-support-empty">No required-document checks have been added to this project.</p>}

      <form className="sdr-support-form" onSubmit={addRequirement}>
        <div className="sdr-support-field-grid">
          <label className="sdr-support-field">
            <span>Required document type</span>
            <select value={requirementDraft.type} onChange={(event) => setRequirementDraft({ type: event.target.value as DocumentType })}>
              {documentTypes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label className="sdr-support-field">
            <span>Check label</span>
            <input required maxLength={160} placeholder="e.g. Current site survey" value={requirementDraft.label} onChange={(event) => setRequirementDraft({ label: event.target.value })} />
          </label>
        </div>
        <ScopeEditor id={`${formId}-requirement-scope`} scope={requirementDraft.scope} drawings={drawings} job={job} onChange={(scope) => setRequirementDraft({ scope })} />
        <button className="sdr-support-secondary" type="submit">Add required-document check</button>
      </form>
    </section>

    <section className="sdr-support-panel" aria-labelledby={`${formId}-entries-title`}>
      <div className="sdr-support-section-heading">
        <div>
          <h3 id={`${formId}-entries-title`}>Registered documents</h3>
          <p>Review state and scope are changed only through an explicit project edit.</p>
        </div>
      </div>
      {entries.length === 0 ? <p className="sdr-support-empty">No supporting documents have been registered.</p> :
        <div className="sdr-support-entry-list">{entries.map((entry) => <SupportingEntryEditor
          key={JSON.stringify([job.id, entry.id, job.revision])}
          entry={entry}
          job={job}
          drawings={drawings}
          onCommand={submitCommand}
        />)}</div>}
    </section>
  </section>;
}

function ScopeEditor({ id, scope, drawings, job, requireIssueReferences = false, onChange }: {
  id: string;
  scope: ScopeDraft;
  drawings: NonNullable<FencingJob["sourceDrawingRegister"]>["drawings"];
  job: FencingJob;
  requireIssueReferences?: boolean;
  onChange: (scope: ScopeDraft) => void;
}) {
  function toggleDrawing(drawingId: string) {
    const ids = new Set(scope.drawingIds);
    if (ids.has(drawingId)) ids.delete(drawingId);
    else ids.add(drawingId);
    onChange({
      kind: "drawings",
      drawingIds: [...ids],
      drawingReferences: scope.drawingReferences.filter((reference) => ids.has(reference.drawingId)),
    });
  }

  function setDrawingReference(drawingId: string, sourceDocumentId: string) {
    const drawing = drawings.find((candidate) => candidate.id === drawingId);
    const revision = drawing?.revisions.find((candidate) => candidate.documentId === sourceDocumentId);
    if (!revision || !sourceDocumentId) {
      onChange({ ...scope, drawingReferences: scope.drawingReferences.filter((reference) => reference.drawingId !== drawingId) });
      return;
    }
    onChange({
      ...scope,
      drawingReferences: [
        ...scope.drawingReferences.filter((reference) => reference.drawingId !== drawingId),
        { drawingId, sourceDocumentId, sourceSha256: revision.sourceSha256 },
      ],
    });
  }

  return <fieldset className="sdr-support-scope">
    <legend>Document scope</legend>
    <div className="sdr-support-scope-options">
      <label>
        <input type="radio" name={`${id}-scope`} value="project" checked={scope.kind === "project"} onChange={() => onChange({ kind: "project", drawingIds: [], drawingReferences: [] })} />
        <span>Whole project</span>
      </label>
      <label>
        <input type="radio" name={`${id}-scope`} value="drawings" checked={scope.kind === "drawings"} disabled={drawings.length === 0} onChange={() => onChange({ kind: "drawings", drawingIds: scope.drawingIds, drawingReferences: scope.drawingReferences })} />
        <span>Selected drawings</span>
      </label>
    </div>
    {scope.kind === "drawings" && <div className="sdr-support-drawing-options" aria-label="Drawings included in scope">
      {drawings.length === 0 ? <p>No source drawings are registered yet.</p> : drawings.map((drawing) => {
        const selected = scope.drawingIds.includes(drawing.id);
        const selectedReference = scope.drawingReferences.find((reference) => reference.drawingId === drawing.id);
        return <div className="sdr-support-drawing-option" key={drawing.id}>
          <label>
            <input type="checkbox" checked={selected} onChange={() => toggleDrawing(drawing.id)} />
            <span>{drawing.title}{drawing.drawingNumber ? ` · ${drawing.drawingNumber}` : ""}</span>
          </label>
          {selected && requireIssueReferences && <select
            aria-label={`Exact source issue for ${drawing.title}`}
            required
            value={selectedReference?.sourceDocumentId ?? ""}
            onChange={(event) => setDrawingReference(drawing.id, event.target.value)}
          >
            <option value="">Choose the exact source issue…</option>
            {drawing.revisions.map((revision) => {
              const source = job.documents.find((document) => document.id === revision.documentId && document.source !== "sample" && document.sha256 === revision.sourceSha256);
              if (!source) return null;
              const selectedCurrent = drawing.currentDocumentId === revision.documentId;
              return <option key={revision.documentId} value={revision.documentId}>
                {revision.revisionLabel || source.name}{selectedCurrent ? " · selected current issue" : " · other issue"}
              </option>;
            })}
          </select>}
        </div>;
      })}
    </div>}
  </fieldset>;
}

function RequirementStatusRow({ item, requirement, job, entries, onRemove, onLinkEvidence }: {
  item: SupportingDocumentRequirementStatus;
  requirement: RequiredSupportingDocument;
  job: FencingJob;
  entries: SupportingDocumentRegisterEntry[];
  onRemove: () => void;
  onLinkEvidence: (evidenceEntryIds: string[]) => boolean;
}) {
  const [draftState, setDraftState] = useState({
    key: JSON.stringify([job.id, job.revision, requirement.id]),
    value: [...requirement.evidenceEntryIds],
  });
  const draftKey = JSON.stringify([job.id, job.revision, requirement.id]);
  const evidenceEntryIds = draftState.key === draftKey ? draftState.value : requirement.evidenceEntryIds;
  const drawings = job.sourceDrawingRegister?.drawings ?? [];
  const eligibleEntries = entries.filter((entry) => isEligibleEvidence(requirement, entry));
  const documentsFor = (documentIds: string[]) => documentIds.map((id) => {
    const source = job.documents.find((document) => document.id === id);
    const entry = job.supportingDocumentRegister?.entries.find((candidate) => candidate.documentId === id);
    return entry?.title || source?.name || "Source unavailable";
  });

  useEffect(() => {
    setDraftState({ key: draftKey, value: [...requirement.evidenceEntryIds] });
  }, [draftKey, requirement.evidenceEntryIds]);

  const linksChanged = JSON.stringify(evidenceEntryIds) !== JSON.stringify(requirement.evidenceEntryIds);

  function toggleEvidence(entryId: string) {
    const next = new Set(evidenceEntryIds);
    if (next.has(entryId)) next.delete(entryId);
    else next.add(entryId);
    setDraftState({ key: draftKey, value: [...next] });
  }

  return <li className="sdr-support-requirement">
    <div className="sdr-support-requirement-heading">
      <div>
        <span className="sdr-support-kicker">{typeLabel(item.type)} · {scopeSummary(item.scope)}</span>
        <h4>{item.label}</h4>
      </div>
      <span className={`sdr-support-status ${statusTone(item.status)}`}>{statusLabel(item.status)}</span>
    </div>
    <ul className="sdr-support-target-list" aria-label={`Per-drawing status for ${item.label}`}>
      {item.targets.map((target, index) => {
        const drawing = target.drawingId ? drawings.find((candidate) => candidate.id === target.drawingId) : undefined;
        const evidence = documentsFor(target.evidenceDocumentIds);
        return <li key={`${target.drawingId ?? "project"}-${index}`}>
          <span>{drawing?.title ?? (target.drawingId ? "Drawing unavailable" : "Whole project")}</span>
          <span className={`sdr-support-status ${statusTone(target.status)}`}>{statusLabel(target.status)}</span>
          {evidence.length > 0 && <span className="sdr-support-evidence">Evidence: {evidence.join(", ")}</span>}
        </li>;
      })}
    </ul>
    <section className="sdr-support-evidence-links" aria-label={`Explicit evidence links for ${requirement.label}`}>
      <div>
        <h5>Linked evidence</h5>
        <p>Select documents that explicitly satisfy this check. Matching type or scope alone does not link evidence.</p>
      </div>
      {eligibleEntries.length === 0 ? <p className="sdr-support-empty">No registered documents match this check's explicitly recorded type and scope.</p> :
        <div className="sdr-support-evidence-options">
          {eligibleEntries.map((entry) => {
            const source = job.documents.find((document) => document.id === entry.documentId);
            const staleReference = entry.scope.kind === "drawings" && entry.drawingReferences.some((reference) => {
              const drawing = drawings.find((candidate) => candidate.id === reference.drawingId);
              return drawing?.currentDocumentId !== reference.sourceDocumentId;
            });
            return <label key={entry.id}>
              <input type="checkbox" checked={evidenceEntryIds.includes(entry.id)} onChange={() => toggleEvidence(entry.id)} />
              <span><strong>{entry.title}</strong><small>{source?.name ?? "Source unavailable"} · {typeLabel(entry.type)} · {scopeSummary(entry.scope)}{staleReference ? " · linked plan issue needs review" : ""}</small></span>
            </label>;
          })}
        </div>}
      <div className="sdr-support-requirement-actions">
        <button className="sdr-support-secondary" type="button" disabled={!linksChanged} onClick={() => onLinkEvidence([...evidenceEntryIds])}>Save evidence links</button>
        <button className="sdr-support-quiet" type="button" onClick={onRemove} aria-label={`Remove required-document check ${item.label}`}>Remove check</button>
      </div>
    </section>
  </li>;
}

function isEligibleEvidence(requirement: RequiredSupportingDocument, entry: SupportingDocumentRegisterEntry): boolean {
  if (entry.type !== requirement.type) return false;
  if (entry.scope.kind === "project") return true;
  if (requirement.scope.kind === "project") return false;
  const entryDrawingIds = entry.scope.drawingIds;
  return requirement.scope.drawingIds.some((drawingId) => entryDrawingIds.includes(drawingId));
}

function SupportingEntryEditor({ entry, job, drawings, onCommand }: {
  entry: SupportingDocumentRegisterEntry;
  job: FencingJob;
  drawings: NonNullable<FencingJob["sourceDrawingRegister"]>["drawings"];
  onCommand: (command: SupportingDocumentRegisterCommand, successMessage: string) => boolean;
}) {
  const formId = useId();
  const source = job.documents.find((document) => document.id === entry.documentId);
  const sourceHashMatches = source?.source !== "sample" && source?.sha256 === entry.sourceSha256;
  const [draftState, setDraftState] = useState({
    key: JSON.stringify([job.id, job.revision, entry.id]),
    value: {
      type: entry.type,
      title: entry.title,
      reviewState: entry.reviewState,
      scope: scopeDraftFrom(entry.scope, entry.drawingReferences),
      note: entry.note,
    },
  });
  const draftKey = JSON.stringify([job.id, job.revision, entry.id]);
  const draft = draftState.key === draftKey ? draftState.value : {
    type: entry.type,
    title: entry.title,
    reviewState: entry.reviewState,
    scope: scopeDraftFrom(entry.scope, entry.drawingReferences),
    note: entry.note,
  };

  useEffect(() => {
    setDraftState({
      key: draftKey,
      value: {
        type: entry.type,
        title: entry.title,
        reviewState: entry.reviewState,
        scope: scopeDraftFrom(entry.scope, entry.drawingReferences),
        note: entry.note,
      },
    });
  }, [draftKey, entry.type, entry.title, entry.reviewState, entry.scope, entry.drawingReferences, entry.note]);

  const dirty = draft.type !== entry.type || draft.title !== entry.title || draft.reviewState !== entry.reviewState ||
    JSON.stringify(toScope(draft.scope)) !== JSON.stringify(entry.scope) ||
    JSON.stringify(draft.scope.drawingReferences) !== JSON.stringify(entry.drawingReferences) || draft.note !== entry.note;

  function update(patch: Partial<typeof draft>) {
    setDraftState({ key: draftKey, value: { ...draft, ...patch } });
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.scope.kind === "drawings" && draft.scope.drawingIds.length === 0) return;
    if (!hasDrawingReferences(draft.scope)) return;
    onCommand({
      type: "update-supporting-document",
      entryId: entry.id,
      documentType: draft.type,
      title: draft.title,
      reviewState: draft.reviewState,
      scope: toScope(draft.scope),
      drawingReferences: draft.scope.kind === "drawings" ? draft.scope.drawingReferences : [],
      note: draft.note,
    }, "Supporting-document details saved. Currentness remains an explicit operator review state.");
  }

  function remove() {
    onCommand({ type: "remove-supporting-document", entryId: entry.id }, "Supporting document removed from this project register.");
  }

  return <article className="sdr-support-entry">
    <header className="sdr-support-entry-heading">
      <div>
        <span className="sdr-support-kicker">{typeLabel(entry.type)}</span>
        <h4>{entry.title}</h4>
      </div>
      <span className={`sdr-support-status sdr-support-review-${entry.reviewState}`}>{reviewStates.find((state) => state.value === entry.reviewState)?.label}</span>
    </header>
    <div className="sdr-support-source-meta">
      <strong>{source?.name ?? "Imported source unavailable"}</strong>
      <span>{sourceHashMatches ? "Source hash matches this register entry" : "Source missing or file hash no longer matches"}</span>
      <span>{scopeSummary(entry.scope)}</span>
    </div>
    {entry.drawingReferences.length > 0 && <ul className="sdr-support-linked-issues" aria-label={`Exact source issues linked to ${entry.title}`}>
      {entry.drawingReferences.map((reference) => {
        const drawing = drawings.find((candidate) => candidate.id === reference.drawingId);
        const revision = drawing?.revisions.find((candidate) => candidate.documentId === reference.sourceDocumentId && candidate.sourceSha256 === reference.sourceSha256);
        const linkedSource = job.documents.find((document) => document.id === reference.sourceDocumentId);
        const currentState = !drawing?.currentDocumentId
          ? "No selected current issue"
          : drawing.currentDocumentId === reference.sourceDocumentId
            ? "Matches selected current issue"
            : "Differs from selected current issue — review link";
        return <li key={reference.drawingId}>
          <strong>{drawing?.title ?? "Drawing unavailable"}</strong>
          <span>{revision?.revisionLabel || linkedSource?.name || "Linked issue unavailable"}</span>
          <span className={drawing?.currentDocumentId === reference.sourceDocumentId ? "sdr-support-link-current" : "sdr-support-link-review"}>{currentState}</span>
        </li>;
      })}
    </ul>}
    <form className="sdr-support-form" onSubmit={save}>
      <div className="sdr-support-field-grid">
        <label className="sdr-support-field">
          <span>Document type</span>
          <select value={draft.type} onChange={(event) => update({ type: event.target.value as DocumentType })}>
            {documentTypes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>
        <label className="sdr-support-field">
          <span>Title</span>
          <input required maxLength={200} value={draft.title} onChange={(event) => update({ title: event.target.value })} />
        </label>
        <label className="sdr-support-field">
          <span>Review state</span>
          <select value={draft.reviewState} onChange={(event) => update({ reviewState: event.target.value as ReviewState })}>
            {reviewStates.map((state) => <option key={state.value} value={state.value}>{state.label}</option>)}
          </select>
        </label>
      </div>
      <ScopeEditor id={`${formId}-scope`} scope={draft.scope} drawings={drawings} job={job} requireIssueReferences onChange={(scope) => update({ scope })} />
      <label className="sdr-support-field">
        <span>Note</span>
        <textarea maxLength={1000} rows={2} value={draft.note} onChange={(event) => update({ note: event.target.value })} />
      </label>
      <div className="sdr-support-entry-actions">
        <button className="sdr-support-primary" type="submit" disabled={!dirty || !draft.title.trim() || (draft.scope.kind === "drawings" && (draft.scope.drawingIds.length === 0 || !hasDrawingReferences(draft.scope)))}>Save document details</button>
        <button className="sdr-support-danger" type="button" onClick={remove}>Remove document</button>
      </div>
    </form>
  </article>;
}
