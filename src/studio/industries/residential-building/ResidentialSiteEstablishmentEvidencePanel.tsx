import { useState, type FormEvent } from "react";
import type { IndustryDraftPanelProps } from "../draftPanel.ts";
import {
  createEmptyResidentialSiteEstablishmentDraft,
  createResidentialSiteEstablishmentEvidence,
  reviewResidentialSiteEstablishmentEvidence,
  type SiteEstablishmentEvidenceDraft,
  type SiteEstablishmentEvidenceRecord,
} from "./siteEstablishmentEvidence.ts";
import { residentialBuildingFormSchema, type ResidentialBuildingForm } from "./residentialBuildingForm.ts";

const scopeOptions = [
  ["not-recorded", "Not recorded"],
  ["site-access-and-protection", "Site access and protection"],
  ["clearing-and-isolation", "Clearing, demolition and isolation"],
  ["temporary-works", "Temporary works"],
  ["full-site-establishment", "Full site establishment"],
] as const;

function createRecordId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `site-establishment-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function sourceLabel(source: { id: string; name?: string }): string {
  return source.name?.trim() || source.id;
}

function recordSourceLabel(record: SiteEstablishmentEvidenceRecord): string {
  return record.source.kind === "project-document"
    ? `${record.source.name} · document ID ${record.source.documentId} · SHA-256 ${record.source.sha256}`
    : `Declared source reference · ${record.source.reference || "not recorded"}`;
}

function recordKey(record: SiteEstablishmentEvidenceRecord, index: number): string {
  if (record.id.trim()) return record.id;
  const sourceIdentity = record.source.kind === "project-document"
    ? `${record.source.documentId}:${record.source.sha256}`
    : record.source.reference;
  return `legacy:${record.projectId}:${record.recordedAt ?? "not-recorded"}:${sourceIdentity}:${index}`;
}

function recordTraceabilityLabel(record: SiteEstablishmentEvidenceRecord): string {
  return `Record ID: ${record.id || "not recorded (legacy entry)"} · Recorded at: ${record.recordedAt ?? "not recorded"}`;
}

const entryRegionId = "rbl-top-003-site-establishment-entry";
const reviewRegionId = "rbl-top-003-site-establishment-review";
const saveStatusId = "rbl-top-003-site-establishment-save-status";

/**
 * RBL.TOP.003 / RBL.STG.007 is a project-scoped evidence register. It keeps site
 * establishment visibly on hold; it never derives a set-out position, a level,
 * a quantity, or a release for the work that follows.
 */
export function ResidentialSiteEstablishmentEvidencePanel({ value, onChange, disabled, source, projectSources = [] }: IndustryDraftPanelProps<ResidentialBuildingForm>) {
  const [recordOpen, setRecordOpen] = useState(true);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [error, setError] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const section = value.siteEstablishmentEvidence;
  const projectRecords = section.records.filter(record => record.projectId === source.projectId);
  const withheldCount = section.records.length - projectRecords.length;
  const currentDraftSource = projectSources.find(item => item.id === section.draft.sourceDocumentId);
  const declaredOnly = !section.draft.sourceDocumentId && Boolean(section.draft.declaredSourceReference.trim());
  const recordableSource = Boolean(currentDraftSource) || declaredOnly;
  const review = reviewResidentialSiteEstablishmentEvidence(section.records, projectSources, source.projectId);

  const updateDraft = (patch: Partial<SiteEstablishmentEvidenceDraft>) => onChange(residentialBuildingFormSchema.parse({
    ...value,
    siteEstablishmentEvidence: { ...section, draft: { ...section.draft, ...patch } },
  }));

  const textField = (field: Exclude<keyof SiteEstablishmentEvidenceDraft, "sourceDocumentId" | "siteEstablishmentScope">, id: string, label: string) => (
    <label htmlFor={id}>
      {label}
      <input
        id={id}
        data-topic-control-id={`RBL.TOP.003.FIELD.${id.replace("site-establishment-", "").toUpperCase().replaceAll("-", ".")}`}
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
      const entry = createResidentialSiteEstablishmentEvidence({
        projectId: source.projectId,
        draft: section.draft,
        sources: projectSources,
        id: createRecordId(),
        recordedAt: new Date().toISOString(),
      });
      onChange(residentialBuildingFormSchema.parse({
        ...value,
        siteEstablishmentEvidence: {
          records: [...section.records, entry],
          draft: createEmptyResidentialSiteEstablishmentDraft(),
        },
      }));
      setReviewOpen(true);
      setSaveMessage("Scoped site establishment evidence was added to this project draft. Project review is open and remains on hold.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Review the source and site establishment evidence before recording it.");
    }
  };

  return <section className="industry-form residential-service-panel residential-site-establishment-panel"
    aria-label="Residential building site establishment and set-out evidence"
    data-topic-proof-surface="RBL.TOP.003.SITE-ESTABLISHMENT-EVIDENCE" data-topic-proof-id="RBL.TOP.003">
    <header className="residential-service-heading">
      <div>
        <p className="industry-eyebrow">RBL.TOP.003 · Site establishment and excavation · RBL.STG.007</p>
        <h3>Site establishment and set-out evidence</h3>
      </div>
      <span className="residential-service-hold">Evidence register · HOLD</span>
    </header>

    <p className="industry-note">Record only the source-stated site establishment facts that must be checked before clearing, earthworks and excavation are considered. This register does not set out the building, derive levels or offsets, calculate quantities, sequence work, or provide engineering, certifier, code or compliance approval.</p>

    <section className="residential-survey-hold" role="status" aria-label="Site establishment evidence hold">
      <strong>HOLD — qualified project review remains required</strong>
      <span>Site access, protection, erosion and sediment control, clearing, isolation, temporary works and facilities must be confirmed from current project evidence. Survey control and datum entries are recorded pointers only; binding a footprint or level stays with RBL.STG.006. Saving an entry records what was supplied; it does not release work.</span>
    </section>

    <section className="industry-result" aria-label="Active project and source identity">
      <h4>Active project scope</h4>
      <dl className="residential-service-scope">
        <div><dt>Project</dt><dd>{source.projectId}</dd></div>
        <div><dt>Topic / stage</dt><dd>RBL.TOP.003 · RBL.STG.007</dd></div>
        <div><dt>Current project source</dt><dd>{source.sourceRevision ? <>{sourceLabel(source.sourceRevision)}<small className="residential-service-source-identity">Revision {source.sourceRevision.id} · SHA-256 {source.sourceRevision.sha256}</small></> : "No active source selected"}</dd></div>
        <div><dt>Current source choices</dt><dd>{projectSources.length} project source{projectSources.length === 1 ? "" : "s"}</dd></div>
      </dl>
    </section>

    <nav className="industry-actions residential-service-actions" aria-label="Site establishment evidence actions">
      <button type="button" data-topic-control-id="RBL.TOP.003.ESTABLISHMENT.ENTRY.TOGGLE" aria-controls={entryRegionId} aria-expanded={recordOpen} onClick={() => setRecordOpen(open => !open)}>{recordOpen ? "Hide evidence entry" : "Record site establishment evidence"}</button>
      <button type="button" data-topic-control-id="RBL.TOP.003.ESTABLISHMENT.REVIEW.TOGGLE" aria-controls={reviewRegionId} aria-expanded={reviewOpen} onClick={() => setReviewOpen(open => !open)}>{reviewOpen ? "Hide project review" : "Review project evidence"}</button>
    </nav>

    <p id={saveStatusId} className="industry-note" role="status" aria-live="polite" aria-atomic="true">{saveMessage}</p>

    {recordOpen && <form id={entryRegionId} className="residential-service-form" onSubmit={recordEvidence} aria-describedby={saveStatusId}>
      <fieldset disabled={disabled}>
        <legend>Source identity and establishment scope</legend>
        <div className="industry-fields">
          <label htmlFor="site-establishment-source-document">Project source document
            <select id="site-establishment-source-document" data-topic-control-id="RBL.TOP.003.FIELD.SOURCE-DOCUMENT" value={section.draft.sourceDocumentId}
              onChange={event => updateDraft({ sourceDocumentId: event.target.value })}>
              <option value="">No project source linked · record a declared reference below</option>
              {projectSources.map(item => <option key={item.id} value={item.id}>{sourceLabel(item)}</option>)}
            </select>
          </label>
          {textField("declaredSourceReference", "site-establishment-declared-source", "Declared source reference when no project document is available")}
          <label htmlFor="site-establishment-scope">Scope stated by the source
            <select id="site-establishment-scope" data-topic-control-id="RBL.TOP.003.FIELD.ESTABLISHMENT-SCOPE" value={section.draft.siteEstablishmentScope}
              onChange={event => updateDraft({ siteEstablishmentScope: event.target.value as SiteEstablishmentEvidenceDraft["siteEstablishmentScope"] })}>
              {scopeOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
        </div>
      </fieldset>

      <fieldset disabled={disabled}>
        <legend>Access, protection and clearing</legend>
        <div className="industry-fields">
          {textField("siteAccessAndEgressReference", "site-establishment-access-egress", "Site access and egress routes as stated")}
          {textField("fencingAndSignageReference", "site-establishment-fencing-signage", "Fencing, hoarding and site signage as stated")}
          {textField("erosionAndSedimentControlReference", "site-establishment-erosion", "Erosion and sediment control measures as stated")}
          {textField("clearingAndDemolitionReference", "site-establishment-clearing", "Clearing, demolition or bulk removal scope as stated")}
          {textField("isolationAndHazardReference", "site-establishment-isolation", "Isolation, retained objects and hazard evidence as stated")}
        </div>
      </fieldset>

      <fieldset disabled={disabled}>
        <legend>Temporary works, facilities and recorded dependencies</legend>
        <div className="industry-fields">
          {textField("temporaryWorksReference", "site-establishment-temporary-works", "Temporary works, shoring, propping or access structures as stated")}
          {textField("siteOfficeWelfareAndFacilitiesReference", "site-establishment-facilities", "Site office, welfare, amenities and facilities as stated")}
          {textField("surveyControlDependencyReference", "site-establishment-survey-control", "Survey control this establishment relies on (pointer only · RBL.STG.006)" )}
          {textField("datumAndLevelDependencyReference", "site-establishment-datum-level", "Datum or level reference this establishment relies on (pointer only)")}
        </div>
      </fieldset>

      <fieldset disabled={disabled}>
        <legend>Responsible party, verification and hold points</legend>
        <div className="industry-fields">
          {textField("responsiblePartyReference", "site-establishment-responsible-party", "Responsible party for site establishment and set-out as stated")}
          {textField("verificationOrCheckReference", "site-establishment-verification", "Verification, check or witness point reference")}
          {textField("approvalReference", "site-establishment-approval", "Approval, permit, consent or certifier direction reference")}
          {textField("inspectionReference", "site-establishment-inspection", "Required inspection, hold point or responsible party reference")}
          {textField("conditionsAndConflictsReference", "site-establishment-conditions-conflicts", "Conditions, conflicts, exclusions or unresolved items")}
        </div>
      </fieldset>

      {currentDraftSource && <p className="industry-note">Selected source: {sourceLabel(currentDraftSource)} · SHA-256 {currentDraftSource.sha256}. Its contents remain unverified by this register.</p>}
      {section.draft.sourceDocumentId && !currentDraftSource && <p className="industry-error" role="alert">The selected source is not available in this project. Select a current project source again.</p>}
      {!section.draft.sourceDocumentId && !declaredOnly && <p className="industry-note">Choose a current project source or record an explicit declared reference. Either choice stays on hold pending qualified review.</p>}
      {error && <p className="industry-error" role="alert">{error}</p>}
      <div className="industry-actions"><button type="submit" data-topic-control-id="RBL.TOP.003.ESTABLISHMENT.RECORD" disabled={disabled || !recordableSource}>Record scoped evidence · stays on hold</button></div>
    </form>}

    {reviewOpen && <section id={reviewRegionId} className="industry-result" aria-label="Project site establishment evidence review">
      <h4>Project evidence review · HOLD</h4>
      <p className="industry-note">Only records matching the active project are shown. A saved entry is an operator record, not independent verification, a set-out result, a site release, an engineering opinion or a compliance decision.</p>
      {withheldCount > 0 && <p className="industry-error" role="alert">{withheldCount} mismatched project record{withheldCount === 1 ? " is" : "s are"} withheld from this view.</p>}
      {projectRecords.length === 0 ? <p className="industry-note">No site establishment evidence has been recorded for this project.</p> : <ul className="residential-service-records">
        {projectRecords.map((record, index) => <li key={recordKey(record, index)}>
          <strong>{recordSourceLabel(record)} · unreviewed evidence record</strong>
          <span>{recordTraceabilityLabel(record)}</span>
          <span>Scope: {record.siteEstablishmentScope.replaceAll("-", " ")}</span>
          <span>Access / egress: {record.siteAccessAndEgressReference || "not recorded"}</span>
          <span>Fencing / signage: {record.fencingAndSignageReference || "not recorded"} · Erosion control: {record.erosionAndSedimentControlReference || "not recorded"}</span>
          <span>Clearing / demolition: {record.clearingAndDemolitionReference || "not recorded"}</span>
          <span>Isolation / hazards: {record.isolationAndHazardReference || "not recorded"}</span>
          <span>Temporary works: {record.temporaryWorksReference || "not recorded"}</span>
          <span>Office / welfare / facilities: {record.siteOfficeWelfareAndFacilitiesReference || "not recorded"}</span>
          <span>Survey control: {record.surveyControlDependencyReference || "not recorded"} · Datum / level: {record.datumAndLevelDependencyReference || "not recorded"}</span>
          <span>Responsible party: {record.responsiblePartyReference || "not recorded"} · Verification: {record.verificationOrCheckReference || "not recorded"}</span>
          <span>Approval: {record.approvalReference || "not recorded"} · Inspection: {record.inspectionReference || "not recorded"}</span>
          <span>Conditions / conflicts: {record.conditionsAndConflictsReference || "not recorded"}</span>
        </li>)}
      </ul>}
      <ul className="residential-service-findings" aria-label="Site establishment evidence hold findings">{review.findings.map((finding, index) => <li key={`${index}-${finding}`}>{finding}</li>)}</ul>
    </section>}

    <section className="residential-service-references" aria-label="Qualified project review requirement">
      <p className="industry-eyebrow">Next · qualified project review</p>
      <p className="industry-note">Keep this stage on hold until the responsible project team confirms the active drawing revision, the site access, protection, erosion and sediment control, clearing and isolation scope, temporary works and facilities, and the survey control and datum those depend on. Record the responsible decision in the controlled project process; this panel cannot make it.</p>
    </section>
  </section>;
}