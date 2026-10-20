import { useState, type FormEvent } from "react";
import type { IndustryDraftPanelProps } from "../draftPanel.ts";
import {
  createEmptyResidentialExcavationDraft,
  createResidentialExcavationEvidence,
  reviewResidentialExcavationEvidence,
  type ExcavationEvidenceDraft,
  type ExcavationEvidenceRecord,
} from "./excavationEvidence.ts";
import { residentialBuildingFormSchema, type ResidentialBuildingForm } from "./residentialBuildingForm.ts";

const scopeOptions = [
  ["not-recorded", "Not recorded"],
  ["cut-fill", "Cut / fill"],
  ["foundation-excavation", "Foundation excavation"],
  ["cut-fill-and-foundation", "Cut / fill and foundation excavation"],
] as const;

function createRecordId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `excavation-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function sourceLabel(source: { id: string; name?: string }): string {
  return source.name?.trim() || source.id;
}

function recordSourceLabel(record: ExcavationEvidenceRecord): string {
  return record.source.kind === "project-document"
    ? `${record.source.name} · document ID ${record.source.documentId} · SHA-256 ${record.source.sha256}`
    : `Declared source reference · ${record.source.reference || "not recorded"}`;
}

function recordKey(record: ExcavationEvidenceRecord, index: number): string {
  if (record.id.trim()) return record.id;
  const sourceIdentity = record.source.kind === "project-document"
    ? `${record.source.documentId}:${record.source.sha256}`
    : record.source.reference;
  return `legacy:${record.projectId}:${record.recordedAt ?? "not-recorded"}:${sourceIdentity}:${index}`;
}

function recordTraceabilityLabel(record: ExcavationEvidenceRecord): string {
  return `Record ID: ${record.id || "not recorded (legacy entry)"} · Recorded at: ${record.recordedAt ?? "not recorded"}`;
}

const entryRegionId = "rbl-top-003-excavation-entry";
const reviewRegionId = "rbl-top-003-excavation-review";
const saveStatusId = "rbl-top-003-excavation-save-status";

/**
 * RBL.TOP.003 / RBL.STG.009 is a project-scoped evidence register. It keeps
 * excavation preparation visibly on hold; it never estimates earthworks or
 * promotes a saved entry into a construction release.
 */
export function ResidentialExcavationEvidencePanel({ value, onChange, disabled, source, projectSources = [] }: IndustryDraftPanelProps<ResidentialBuildingForm>) {
  const [recordOpen, setRecordOpen] = useState(true);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [error, setError] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const section = value.excavationEvidence;
  const projectRecords = section.records.filter(record => record.projectId === source.projectId);
  const withheldCount = section.records.length - projectRecords.length;
  const currentDraftSource = projectSources.find(item => item.id === section.draft.sourceDocumentId);
  const declaredOnly = !section.draft.sourceDocumentId && Boolean(section.draft.declaredSourceReference.trim());
  const recordableSource = Boolean(currentDraftSource) || declaredOnly;
  const review = reviewResidentialExcavationEvidence(section.records, projectSources, source.projectId);

  const updateDraft = (patch: Partial<ExcavationEvidenceDraft>) => onChange(residentialBuildingFormSchema.parse({
    ...value,
    excavationEvidence: { ...section, draft: { ...section.draft, ...patch } },
  }));

  const textField = (field: Exclude<keyof ExcavationEvidenceDraft, "sourceDocumentId" | "excavationScope">, id: string, label: string) => (
    <label htmlFor={id}>
      {label}
      <input
        id={id}
        data-topic-control-id={`RBL.TOP.003.FIELD.${id.replace("excavation-", "").toUpperCase().replaceAll("-", ".")}`}
        value={section.draft[field]}
        maxLength={1000}
        onChange={event => updateDraft({ [field]: event.target.value })}
      />
    </label>
  );

  const recordEvidence = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSaveMessage("");
    try {
      const entry = createResidentialExcavationEvidence({
        projectId: source.projectId,
        draft: section.draft,
        sources: projectSources,
        id: createRecordId(),
        recordedAt: new Date().toISOString(),
      });
      onChange(residentialBuildingFormSchema.parse({
        ...value,
        excavationEvidence: {
          records: [...section.records, entry],
          draft: createEmptyResidentialExcavationDraft(),
        },
      }));
      setReviewOpen(true);
      setSaveMessage("Scoped excavation evidence was added to this project draft. Project review is open and remains on hold.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Review the source and excavation evidence before recording it.");
    }
  };

  return <section className="industry-form residential-service-panel residential-excavation-panel"
    aria-label="Residential building site establishment and excavation evidence"
    data-topic-proof-surface="RBL.TOP.003.EXCAVATION-EVIDENCE" data-topic-proof-id="RBL.TOP.003">
    <header className="residential-service-heading">
      <div>
        <p className="industry-eyebrow">RBL.TOP.003 · RBL.STG.009</p>
        <h3>Site establishment and excavation evidence</h3>
      </div>
      <span className="residential-service-hold">Evidence register · HOLD</span>
    </header>

    <p className="industry-note">Record only the source-stated site facts that must be checked before the footing and slab sequence is considered. This register does not calculate quantities, infer levels, clear excavation, or provide engineering, certifier, code or compliance approval.</p>

    <section className="residential-survey-hold" role="status" aria-label="Excavation evidence hold">
      <strong>HOLD — qualified project review remains required</strong>
      <span>Existing and proposed surfaces, datum, excavation boundaries, affected services, geotechnical information, approvals and inspection requirements must be confirmed from current project evidence. Saving an entry records what was supplied; it does not release work.</span>
    </section>

    <section className="industry-result" aria-label="Active project and source identity">
      <h4>Active project scope</h4>
      <dl className="residential-service-scope">
        <div><dt>Project</dt><dd>{source.projectId}</dd></div>
        <div><dt>Topic / stage</dt><dd>RBL.TOP.003 · RBL.STG.009</dd></div>
        <div><dt>Current project source</dt><dd>{source.sourceRevision ? <>{sourceLabel(source.sourceRevision)}<small className="residential-service-source-identity">Revision {source.sourceRevision.id} · SHA-256 {source.sourceRevision.sha256}</small></> : "No active source selected"}</dd></div>
        <div><dt>Current source choices</dt><dd>{projectSources.length} project source{projectSources.length === 1 ? "" : "s"}</dd></div>
      </dl>
    </section>

    <nav className="industry-actions residential-service-actions" aria-label="Excavation evidence actions">
      <button type="button" data-topic-control-id="RBL.TOP.003.EXCAVATION.ENTRY.TOGGLE" aria-controls={entryRegionId} aria-expanded={recordOpen} onClick={() => setRecordOpen(open => !open)}>{recordOpen ? "Hide evidence entry" : "Record excavation evidence"}</button>
      <button type="button" data-topic-control-id="RBL.TOP.003.EXCAVATION.REVIEW.TOGGLE" aria-controls={reviewRegionId} aria-expanded={reviewOpen} onClick={() => setReviewOpen(open => !open)}>{reviewOpen ? "Hide project review" : "Review project evidence"}</button>
    </nav>

    <p id={saveStatusId} className="industry-note" role="status" aria-live="polite" aria-atomic="true">{saveMessage}</p>

    {recordOpen && <form id={entryRegionId} className="residential-service-form" onSubmit={recordEvidence} aria-describedby={saveStatusId}>
      <fieldset disabled={disabled}>
        <legend>Source identity and site surfaces</legend>
        <div className="industry-fields">
          <label htmlFor="excavation-source-document">Project source document
            <select id="excavation-source-document" data-topic-control-id="RBL.TOP.003.FIELD.SOURCE-DOCUMENT" value={section.draft.sourceDocumentId}
              onChange={event => updateDraft({ sourceDocumentId: event.target.value })}>
              <option value="">No project source linked · record a declared reference below</option>
              {projectSources.map(item => <option key={item.id} value={item.id}>{sourceLabel(item)}</option>)}
            </select>
          </label>
          {textField("declaredSourceReference", "excavation-declared-source", "Declared source reference when no project document is available")}
          {textField("existingSurfaceReference", "excavation-existing-surface", "Existing surface / ground evidence as stated")}
          {textField("proposedSurfaceReference", "excavation-proposed-surface", "Proposed surface / finished level evidence as stated")}
          {textField("datumReference", "excavation-datum", "Datum / level reference as stated")}
        </div>
      </fieldset>

      <fieldset disabled={disabled}>
        <legend>Excavation scope and constraints</legend>
        <div className="industry-fields">
          <label htmlFor="excavation-scope">Scope stated by the source
            <select id="excavation-scope" data-topic-control-id="RBL.TOP.003.FIELD.SCOPE" value={section.draft.excavationScope}
              onChange={event => updateDraft({ excavationScope: event.target.value as ExcavationEvidenceDraft["excavationScope"] })}>
              {scopeOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          {textField("excavationAreaAndLimitsReference", "excavation-limits", "Excavation limits, extents, offsets or exclusions as stated")}
          {textField("cutFillOrFoundationExcavationDescription", "excavation-cut-fill-foundation", "Cut / fill / foundation excavation note as stated")}
          {textField("affectedServiceDependency", "excavation-affected-services", "Affected services or unresolved service references")}
          {textField("conditionsAndConflictsReference", "excavation-conditions-conflicts", "Conditions, conflicts, exclusions or unresolved items")}
        </div>
      </fieldset>

      <fieldset disabled={disabled}>
        <legend>Geotechnical, approval and inspection evidence</legend>
        <div className="industry-fields">
          {textField("geotechnicalReference", "excavation-geotechnical", "Geotechnical report, borehole, classification or advice reference")}
          {textField("approvalReference", "excavation-approval", "Approval, permit, consent or certifier direction reference")}
          {textField("inspectionReference", "excavation-inspection", "Required inspection, hold point or responsible party reference")}
        </div>
      </fieldset>

      {currentDraftSource && <p className="industry-note">Selected source: {sourceLabel(currentDraftSource)} · SHA-256 {currentDraftSource.sha256}. Its contents remain unverified by this register.</p>}
      {section.draft.sourceDocumentId && !currentDraftSource && <p className="industry-error" role="alert">The selected source is not available in this project. Select a current project source again.</p>}
      {!section.draft.sourceDocumentId && !declaredOnly && <p className="industry-note">Choose a current project source or record an explicit declared reference. Either choice stays on hold pending qualified review.</p>}
      {error && <p className="industry-error" role="alert">{error}</p>}
      <div className="industry-actions"><button type="submit" data-topic-control-id="RBL.TOP.003.EXCAVATION.RECORD" disabled={disabled || !recordableSource}>Record scoped evidence · stays on hold</button></div>
    </form>}

    {reviewOpen && <section id={reviewRegionId} className="industry-result" aria-label="Project excavation evidence review">
      <h4>Project evidence review · HOLD</h4>
      <p className="industry-note">Only records matching the active project are shown. A saved entry is an operator record, not independent verification, an excavation release, an engineering opinion or a compliance decision.</p>
      {withheldCount > 0 && <p className="industry-error" role="alert">{withheldCount} mismatched project record{withheldCount === 1 ? " is" : "s are"} withheld from this view.</p>}
      {projectRecords.length === 0 ? <p className="industry-note">No excavation evidence has been recorded for this project.</p> : <ul className="residential-service-records">
        {projectRecords.map((record, index) => <li key={recordKey(record, index)}>
          <strong>{recordSourceLabel(record)} · unreviewed evidence record</strong>
          <span>{recordTraceabilityLabel(record)}</span>
          <span>Existing surface: {record.existingSurfaceReference || "not recorded"} · Proposed surface: {record.proposedSurfaceReference || "not recorded"}</span>
          <span>Datum: {record.datumReference || "not recorded"} · Scope: {record.excavationScope.replaceAll("-", " ")}</span>
          <span>Limits: {record.excavationAreaAndLimitsReference || "not recorded"}</span>
          <span>Cut / fill / foundation note: {record.cutFillOrFoundationExcavationDescription || "not recorded"}</span>
          <span>Affected services: {record.affectedServiceDependency || "not recorded"}</span>
          <span>Geotechnical: {record.geotechnicalReference || "not recorded"} · Approval: {record.approvalReference || "not recorded"}</span>
          <span>Inspection: {record.inspectionReference || "not recorded"} · Conditions / conflicts: {record.conditionsAndConflictsReference || "not recorded"}</span>
        </li>)}
      </ul>}
      <ul className="residential-service-findings" aria-label="Excavation evidence hold findings">{review.findings.map((finding, index) => <li key={`${index}-${finding}`}>{finding}</li>)}</ul>
    </section>}

    <section className="residential-service-references" aria-label="Qualified project review requirement">
      <p className="industry-eyebrow">Next · qualified project review</p>
      <p className="industry-note">Keep this stage on hold until the responsible project team confirms the active drawing revision, survey and datum applicability, service information, site constraints, geotechnical advice where required, approvals and inspection conditions. Record the responsible decision in the controlled project process; this panel cannot make it.</p>
    </section>
  </section>;
}
