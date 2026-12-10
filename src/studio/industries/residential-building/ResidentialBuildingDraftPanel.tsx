import { useState, type FormEvent } from "react";
import type { IndustryDraftPanelProps } from "../draftPanel.ts";
import { ResidentialExcavationEvidencePanel } from "./ResidentialExcavationEvidencePanel.tsx";
import { ResidentialSiteEstablishmentEvidencePanel } from "./ResidentialSiteEstablishmentEvidencePanel.tsx";
import { ResidentialSurveyEvidencePanel } from "./ResidentialSurveyEvidencePanel.tsx";
import {
  createEmptyUndergroundServiceDraft,
  createUndergroundServiceEvidence,
  residentialBuildingFormSchema,
  reviewUndergroundServiceEvidence,
  type ResidentialBuildingForm,
  type UndergroundServiceDraft,
} from "./residentialBuildingForm.ts";

const control = {
  scope: "CORE.ACT.001.CTRL",
  record: "CORE.ACT.002.CTRL",
  reviewServices: "RBL.ACT.006.CTRL",
  nextStage: "RBL.ACT.007.CTRL",
  reviewConflicts: "RBL.ACT.010.CTRL",
} as const;

const sourceLinks = [
  { id: "RBL.TOP.004.REF.WHS", label: "WHS Regulation 2011 · excavation s304 and SWMS ss291, 299, 301, 303", href: "https://www.legislation.qld.gov.au/view/whole/pdf/inforce/current/sl-2011-0240" },
  { id: "RBL.TOP.004.REF.WHS-ACT", label: "WHS Act 2011 · approved-code duty and evidentiary role ss26A, 274–275", href: "https://www.legislation.qld.gov.au/view/whole/html/inforce/current/act-2011-018" },
  { id: "RBL.TOP.004.REF.EXCAVATION", label: "Excavation Code of Practice 2021 · underground-services SWMS s3.6, PDF page 24", href: "https://www.worksafe.qld.gov.au/__data/assets/pdf_file/0018/72630/excavation-work-cop-2021.pdf#page=24" },
  { id: "RBL.TOP.004.REF.EXCAVATION-LEGAL", label: "WorkSafe Queensland · excavations and duties", href: "https://www.worksafe.qld.gov.au/safety-and-prevention/hazards/workplace-hazards/construction/excavations" },
  { id: "RBL.TOP.004.REF.BYDA", label: "BYDA · plan limits and private services", href: "https://www.byda.com.au/before-you-dig/for-homeowners/" },
  { id: "RBL.TOP.004.REF.BYDA-COVERAGE", label: "BYDA · asset-owner coverage and plan accuracy", href: "https://www.byda.com.au/faqs/" },
  { id: "RBL.TOP.004.REF.ELECTRICAL", label: "Electrical Safety Office · underground cables", href: "https://www.electricalsafety.qld.gov.au/electrical-safety-outside-home/powerlines-and-underground-cables" },
  { id: "RBL.TOP.004.REF.ESR", label: "Electrical Safety Regulation 2026 · current from 1 September 2026", href: "https://www.legislation.qld.gov.au/view/whole/html/inforce/current/sl-2026-0113" },
  { id: "RBL.TOP.004.REF.PLUMBING", label: "Plumbing and Drainage Act 2018 · current reprint", href: "https://www.legislation.qld.gov.au/view/whole/html/inforce/current/act-2018-017" },
  { id: "RBL.TOP.004.REF.PLUMBING-REG", label: "Plumbing and Drainage Regulation 2019 · current reprint", href: "https://www.legislation.qld.gov.au/view/whole/html/inforce/current/sl-2019-0042" },
  { id: "RBL.TOP.004.REF.PLUMBING-CODES", label: "Queensland plumbing laws and codes index", href: "https://www.business.qld.gov.au/industries/building-property-development/building-construction/laws-codes-standards/plumbing/current" },
] as const;

const relatedAzRows = ["H-01", "H-02", "H-06", "H-08", "N-01", "N-08", "N-10", "N-12", "Y-05", "Y-10"] as const;

const serviceOptions = [
  ["water", "Water"], ["wastewater", "Wastewater / sewer"], ["stormwater", "Stormwater"],
  ["electrical", "Electrical"], ["gas", "Gas"], ["telecommunications", "Telecommunications"], ["other", "Other / not identified"],
] as const;
const evidenceOptions = [
  ["byda-search", "BYDA enquiry response"], ["asset-owner-plan", "Asset-owner plan / advice"],
  ["private-service-record", "Private-property service record"], ["field-location-record", "Field location / pothole record"], ["other", "Other supplied evidence"],
] as const;
const fieldOptions = [
  ["not-checked", "Not field checked"], ["location-recorded", "Field location recorded"],
  ["discrepancy", "Discrepancy recorded"], ["not-applicable", "Not applicable (explain below)"],
] as const;
const swmsOptions = [
  ["not-assessed", "Not assessed by the duty holder"],
  ["required-not-recorded", "Duty holder says required · no SWMS linked"],
  ["document-linked", "Duty holder reports a SWMS source linked to this project"],
  ["not-applicable", "Duty holder records not applicable · explain basis"],
] as const;

const serviceLabel = (value: string) => serviceOptions.find(([key]) => key === value)?.[1] ?? value;

export function ResidentialBuildingDraftPanel({ value, onChange, disabled, source, projectSources = [] }: IndustryDraftPanelProps<ResidentialBuildingForm>) {
  const [scopeOpen, setScopeOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [nextStageOpen, setNextStageOpen] = useState(false);
  const [conflictsOpen, setConflictsOpen] = useState(false);
  const [error, setError] = useState("");
  const [jurisdiction, setJurisdiction] = useState<"AU" | "NZ">("AU");
  const services = value.undergroundServices;
  const currentProjectRecords = services.records.filter(entry => entry.projectId === source.projectId);
  const withheldRecordCount = services.records.length - currentProjectRecords.length;
  const review = reviewUndergroundServiceEvidence(services.records, projectSources, undefined, source.projectId);

  const changeDraft = (patch: Partial<UndergroundServiceDraft>) => onChange({
    ...value,
    undergroundServices: { ...services, draft: { ...services.draft, ...patch } },
  });

  const recordEvidence = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    try {
      const next = createUndergroundServiceEvidence({
        projectId: source.projectId,
        draft: services.draft,
        sources: projectSources,
        id: crypto.randomUUID(),
        recordedAt: new Date().toISOString(),
      });
      const updated = residentialBuildingFormSchema.parse({
        ...value,
        undergroundServices: { records: [...services.records, next], draft: createEmptyUndergroundServiceDraft() },
      });
      onChange(updated);
      setReviewOpen(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Review the service evidence fields.");
    }
  };

  const textField = (id: string, label: string, current: string, field: keyof UndergroundServiceDraft, type = "text") => (
    <label htmlFor={id}>{label}
      <input id={id} data-topic-control-id={`RBL.TOP.004.${id.toUpperCase().replaceAll("-", ".")}`} type={type}
        value={current} onChange={event => changeDraft({ [field]: event.target.value })} maxLength={1000} />
    </label>
  );

  return <>
  <ResidentialSurveyEvidencePanel value={value} onChange={onChange} disabled={disabled} source={source} projectSources={projectSources} />
  <section className="industry-form residential-service-panel" aria-label="Residential building underground services"
    data-topic-proof-surface="RBL.TOP.004.SERVICES" data-topic-proof-id="RBL.TOP.004">
    <header className="residential-service-heading">
      <div><p className="industry-eyebrow">RBL.TOP.004 · RBL.STG.008</p><h3>Underground services before excavation</h3></div>
      <span className="residential-service-hold">Evidence register · no excavation clearance</span>
    </header>
    <p className="industry-note">Collect current utility information, link it to this project, and record field observations. BYDA plans are indicative and do not show exact service locations or depths. They cover participating asset owners and may omit non-member, domestic or privately installed services. Check the enquiry's returned owner list, contact unlisted owners, and consider a skilled locator for private-property assets. Never assume depth. This worksheet never guesses a route, approves excavation, or certifies an installation.</p>
    <div className="industry-result" data-rbl-jurisdiction-aid={jurisdiction}>
      <div className="industry-fields">
        <label htmlFor="rbl-jurisdiction-select">
          Jurisdiction reference (AU / NZ)
          <select
            id="rbl-jurisdiction-select"
            aria-label="Residential building jurisdiction reference"
            value={jurisdiction}
            onChange={event => setJurisdiction(event.target.value === "NZ" ? "NZ" : "AU")}
          >
            <option value="AU">Australia (NCC 2022 Vol 2 · AS 1684.2/.3:2021 · BYDA)</option>
            <option value="NZ">New Zealand (NZBC B1/B2/E2 · NZS 3604:2011 · beforeUdig)</option>
          </select>
        </label>
      </div>
      {jurisdiction === "AU" ? (
        <p className="industry-note">
          Reference aid only (Australia) — does not verify compliance, approve excavation, or certify an installation. Criteria: NCC 2022 Vol 2 + Housing Provisions (Australia), AS 1684.2:2021 &amp; AS 1684.3:2021 (Australia), AS 4440:2004 (Australia), AS 5488.1:2019 (Australia), BYDA utility enquiry, and State WHS Regulations. Authority pathway: State Builder Regulator (QBCC / VBA / Building Commission NSW / PlanSA / WA DMIRS) &amp; Registered Certifier mandatory stage inspections.
        </p>
      ) : (
        <p className="industry-note">
          Reference aid only (New Zealand) — does not verify compliance, approve excavation, or certify an installation. Criteria: NZBC Clauses B1, B2 &amp; E2/AS1 (4th Edition July 2025, New Zealand), NZS 3604:2011 (New Zealand), AS 5488.1:2019 (Australia/New Zealand), beforeUdig utility enquiry (New Zealand), and Health and Safety at Work Act 2015 (New Zealand). Authority pathway (New Zealand): Territorial Authority / Building Consent Authority (BCA) mandatory inspections &amp; LBP Record of Building Work (RoW).
        </p>
      )}
    </div>

    <nav className="industry-actions residential-service-actions" aria-label="Underground service actions">
      <button type="button" data-topic-control-id={control.scope} aria-expanded={scopeOpen} onClick={() => setScopeOpen(open => !open)}>Open active project scope</button>
      <button type="button" data-topic-control-id={control.reviewServices} aria-expanded={reviewOpen} onClick={() => setReviewOpen(open => !open)}>Review underground service evidence</button>
      <button type="button" data-topic-control-id={control.nextStage} aria-expanded={nextStageOpen} onClick={() => setNextStageOpen(open => !open)}>Open the next construction stage</button>
      <button type="button" data-topic-control-id={control.reviewConflicts} aria-expanded={conflictsOpen} onClick={() => setConflictsOpen(open => !open)}>Review evidence and conflicts</button>
    </nav>

    {scopeOpen && <section className="industry-result" aria-label="Active project scope">
      <h4>Active scope</h4>
      <dl className="residential-service-scope"><div><dt>Project</dt><dd>{source.projectId}</dd></div><div><dt>Industry</dt><dd>RBL · Residential building</dd></div><div><dt>Topic / stage</dt><dd>RBL.TOP.004 · RBL.STG.008 — Locate and verify underground services</dd></div><div><dt>Active project source</dt><dd>{source.sourceRevision ? <>{source.sourceRevision.name ?? source.sourceRevision.id}<small className="residential-service-source-identity">Revision {source.sourceRevision.id} · SHA-256 {source.sourceRevision.sha256}</small></> : "No active source selected"}</dd></div></dl>
    </section>}

    {reviewOpen && <section className="industry-result" aria-label="Underground service evidence review">
      <h4>Evidence review · {currentProjectRecords.length} record{currentProjectRecords.length === 1 ? "" : "s"}</h4>
      {currentProjectRecords.length === 0 ? <p className="industry-note">No service evidence is recorded for this project yet.</p> : <ul className="residential-service-records">
        {currentProjectRecords.map(entry => <li key={entry.id}><strong>{serviceLabel(entry.serviceKind)} · {entry.assetOwner}</strong>
          <span>Source reference: {entry.sourceReference}</span>
          <span>{entry.source.kind === "project-document" ? `Project document: ${entry.source.name} · document ID ${entry.source.documentId} · SHA-256 ${entry.source.sha256}` : "Declared reference · no linked project document"}</span>
          <span>Received: {entry.receivedDate || "not recorded"} · Valid until: {entry.sourceValidUntil || "not recorded"}</span>
          <span>Proposed excavation area and adjacent areas: {entry.workAreaDescription || "not recorded"}</span>
          <span>Source-reported location / depth: {entry.locationDepthNote || "not recorded"}</span>
          <span>Shared with: {entry.sharedWith || "not recorded"} · date: {entry.sharedDate || "not recorded"}</span>
          <span>Controller's consideration: {entry.managementControlConsideration || "not recorded"}</span>
          <span>Receiving PCBU's consideration: {entry.receivingPcbusConsideration || "not recorded"}</span>
          <span>Considered in excavation planning: {entry.considerationNote || "not recorded"}</span>
          <span>Field check: {entry.fieldStatus.replaceAll("-", " ")} · method: {entry.fieldMethod.replaceAll("-", " ")} · observation: {entry.fieldReference || "not recorded"}</span>
          <span>Work conditions: {entry.workConditions || "not recorded"} · Other restrictions / conflicts: {entry.constraints || "not recorded"}</span>
          <span>SWMS status: {entry.swmsStatus.replaceAll("-", " ")} · duty-holder basis: {entry.swmsApplicabilityBasis || "not recorded"}</span>
          <span>SWMS reference: {entry.swmsReference || "not recorded"} · {entry.swmsSource.kind === "project-document" ? `duty-holder-reported SWMS source ${entry.swmsSource.name} · document ID ${entry.swmsSource.documentId} · SHA-256 ${entry.swmsSource.sha256} · contents not verified` : "no duty-holder-reported SWMS source linked"}</span>
          <span>Record state: {entry.reviewState.replaceAll("-", " ")}</span>
        </li>)}
      </ul>}
      {withheldRecordCount > 0 && <p className="industry-error" role="alert">{withheldRecordCount} saved record{withheldRecordCount === 1 ? " was" : "s were"} withheld because its project identity does not match the active project. Investigate storage scope before use.</p>}
      <p className="industry-note">A recorded observation is not independent verification or permission to excavate. The responsible site team must confirm the current plans, asset-owner restrictions, private services and safe locating method.</p>
    </section>}

    {nextStageOpen && <section className="industry-result" aria-label="Next construction stage">
      <p className="industry-eyebrow">Next · RBL.STG.009</p><h4>Cut, fill, and excavation</h4>
      <p>Prerequisite: current service information for the work area, applicable private-service records, field-location method and observations, and any asset-owner conditions. Current status: <strong>hold for qualified project review</strong>.</p>
      <ul className="residential-service-findings" aria-label="Current evidence gaps">{review.findings.map((finding, index) => <li key={`stage-${index}-${finding}`}>{finding}</li>)}</ul>
      <p className="industry-note">Opening this stage only shows its requirements. It does not advance the project, release work, or imply that the services are clear.</p>
    </section>}

    {conflictsOpen && <section className="industry-result" aria-label="Evidence conflicts and hold points">
      <h4>Evidence and conflict review · {review.status}</h4>
      {currentProjectRecords.length > 0 && <ul className="residential-service-records" aria-label="Service records included in conflict review">{currentProjectRecords.map(entry => <li key={`conflict-${entry.id}`}><strong>{serviceLabel(entry.serviceKind)} · {entry.assetOwner}</strong><span>Source reference: {entry.sourceReference}</span><span>Saved review state: {entry.reviewState.replaceAll("-", " ")}</span></li>)}</ul>}
      {withheldRecordCount > 0 && <p className="industry-error" role="alert">{withheldRecordCount} record{withheldRecordCount === 1 ? " is" : "s are"} withheld due to a project identity mismatch.</p>}
      <ul className="residential-service-findings">{review.findings.map((finding, index) => <li key={`${index}-${finding}`}>{finding}</li>)}</ul>
      <p className="industry-note">Unresolved conflicts remain open; no A–Z requirement is passed by these records alone.</p>
    </section>}

    <form className="residential-service-form" onSubmit={recordEvidence}>
      <fieldset disabled={disabled}>
        <legend>Record underground service evidence</legend>
        <div className="industry-fields">
          <label htmlFor="service-kind">Service type
            <select id="service-kind" data-topic-control-id="RBL.TOP.004.FIELD.SERVICE-TYPE" value={services.draft.serviceKind} onChange={event => changeDraft({ serviceKind: event.target.value as UndergroundServiceDraft["serviceKind"] })}>
              {serviceOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <label htmlFor="service-evidence-kind">Evidence type
            <select id="service-evidence-kind" data-topic-control-id="RBL.TOP.004.FIELD.EVIDENCE-TYPE" value={services.draft.evidenceKind} onChange={event => changeDraft({ evidenceKind: event.target.value as UndergroundServiceDraft["evidenceKind"] })}>
              {evidenceOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <label htmlFor="service-source-document">Project source document
            <select id="service-source-document" data-topic-control-id="RBL.TOP.004.FIELD.SOURCE-DOCUMENT" value={services.draft.sourceDocumentId} onChange={event => changeDraft({ sourceDocumentId: event.target.value })}>
              <option value="">No source linked · declared reference only</option>
              {projectSources.map(item => <option key={item.id} value={item.id}>{item.name ?? item.id}</option>)}
            </select>
          </label>
          {textField("service-asset-owner", "Asset owner / issuer", services.draft.assetOwner, "assetOwner")}
          {textField("service-source-reference", "Plan page / enquiry / location reference", services.draft.sourceReference, "sourceReference")}
          {textField("service-received-date", "Information received date", services.draft.receivedDate, "receivedDate", "date")}
          {textField("service-source-valid-until", "Asset-owner validity / expiry date (if supplied)", services.draft.sourceValidUntil, "sourceValidUntil", "date")}
          {textField("service-work-area", "Proposed excavation area and adjacent areas covered by this information", services.draft.workAreaDescription, "workAreaDescription")}
          {textField("service-location-depth-note", "Location and depth as shown by the source", services.draft.locationDepthNote, "locationDepthNote")}
          {textField("service-shared-with", "Excavation contractor / receiving work team", services.draft.sharedWith, "sharedWith")}
          {textField("service-shared-date", "Date shared with the excavation team", services.draft.sharedDate, "sharedDate", "date")}
          {textField("service-controller-consideration", "How did the person with management or control have regard to this information?", services.draft.managementControlConsideration, "managementControlConsideration")}
          {textField("service-receiving-pcbu-consideration", "How did the receiving PCBU have regard to this information?", services.draft.receivingPcbusConsideration, "receivingPcbusConsideration")}
          {textField("service-consideration-note", "How was this information considered in planning the excavation?", services.draft.considerationNote, "considerationNote")}
          <label htmlFor="service-field-status">Field check status
            <select id="service-field-status" data-topic-control-id="RBL.TOP.004.FIELD.FIELD-STATUS" value={services.draft.fieldStatus} onChange={event => changeDraft({ fieldStatus: event.target.value as UndergroundServiceDraft["fieldStatus"] })}>
              {fieldOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <label htmlFor="service-field-method">Field-location method
            <select id="service-field-method" data-topic-control-id="RBL.TOP.004.FIELD.FIELD-METHOD" value={services.draft.fieldMethod} onChange={event => changeDraft({ fieldMethod: event.target.value as UndergroundServiceDraft["fieldMethod"] })}>
              <option value="not-recorded">No field method recorded</option>
              <option value="qualified-locator">Qualified locator used</option>
              <option value="non-mechanical-exposure">Non-mechanical exposure / pothole</option>
              <option value="owner-supervised">Asset-owner supervised</option>
              <option value="other">Other method · explain below</option>
              <option value="not-applicable">Not applicable · explain below</option>
            </select>
          </label>
          {textField("service-field-reference", "Field observation / reason", services.draft.fieldReference, "fieldReference")}
          {textField("service-work-conditions", "Work conditions / asset-owner instructions", services.draft.workConditions, "workConditions")}
          {textField("service-constraints", "Owner restrictions / conflicts / notes", services.draft.constraints, "constraints")}
          <label htmlFor="service-swms-status">SWMS status · duty holder assessment
            <select id="service-swms-status" data-topic-control-id="RBL.TOP.004.FIELD.SWMS-STATUS" value={services.draft.swmsStatus} onChange={event => { const swmsStatus = event.target.value as UndergroundServiceDraft["swmsStatus"]; changeDraft({ swmsStatus, ...(swmsStatus === "document-linked" ? {} : { swmsSourceDocumentId: "", swmsReference: "" }) }); }}>
              {swmsOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <label htmlFor="service-swms-source-document">Project source reported as SWMS
            <select id="service-swms-source-document" data-topic-control-id="RBL.TOP.004.FIELD.SWMS-SOURCE-DOCUMENT" value={services.draft.swmsSourceDocumentId} onChange={event => changeDraft({ swmsSourceDocumentId: event.target.value })}>
              <option value="">No reported SWMS source linked</option>
              {projectSources.map(item => <option key={item.id} value={item.id}>{item.name ?? item.id}</option>)}
            </select>
          </label>
          {textField("service-swms-reference", "SWMS page / section / document reference", services.draft.swmsReference, "swmsReference")}
          {textField("service-swms-basis", "Duty-holder applicability basis / project-specific reason", services.draft.swmsApplicabilityBasis, "swmsApplicabilityBasis")}
          <p className="industry-note">The responsible duty holder assesses work-specific applicability against the approved Excavation Work Code of Practice 2021 (Queensland) section 3.3 and its service-specific statement in section 3.6, PDF page 24, WHS Act 2011 (Queensland) s26A, and any separate WHS Regulation 2011 (Queensland) high-risk construction work trigger. Selecting a project file records only the operator's report of the duty-holder assessment and SWMS source; this app does not inspect or verify the source contents. This register does not determine applicability or write, assess, approve or certify a SWMS. All statuses remain subject to qualified review.</p>
        </div>
        <div className="industry-actions"><button type="submit" data-topic-control-id={control.record} disabled={disabled || !services.draft.assetOwner.trim() || !services.draft.sourceReference.trim()}>Record scoped evidence</button></div>
      </fieldset>
      {error && <p className="industry-error" role="alert">{error}</p>}
    </form>

    <section className="residential-service-references" aria-label="Queensland references checked 20 October 2026">
      <p className="industry-eyebrow">Queensland research · reviewed 20 Oct 2026</p>
      <p className="industry-note">Queensland only · verify the project's jurisdiction, approval date, duty holders and current rules. Where WHS Regulation 2011 (Queensland) s304 applies, s304(1)–(2) cover the workplace part where excavation is being carried out and any adjacent areas. The person with management or control of the workplace must take <strong>all reasonable steps</strong> to obtain current underground essential-services information before directing or allowing the excavation to start. Under s304(3), that person must provide the information to any person they engage to carry out the excavation. Under s304(4), the controller and any PCBU given the information under s304(3) must have regard to it. The Excavation Work Code of Practice 2021 separately says service plans obtained must be provided to the principal contractor and/or excavation contractor; other relevant parties, including subcontractors and plant operators, should also receive them. It also says the information must be made available to any worker, principal contractor and subcontractor. This worksheet records self-reported evidence; it does not determine which duties apply or prove that they were met. Record affected services, source-reported location including depth, proposed-work conditions, and the workplace and adjacent areas this record covers. BYDA homeowner plans are indicative and may not contain specific details within the property boundary; BYDA recommends considering a skilled locator for private-property assets. Never assume depth. Check the asset-owner details and expiry shown in each response, contact owners where information is missing or unclear, follow asset-owner directions, and use an appropriate field-location method. A BYDA response is not excavation approval.</p>
      <p className="industry-note"><strong>Safe work method statement (SWMS):</strong> Queensland's approved Excavation Work Code of Practice 2021 says in section 3.6, PDF page 24 (footer: Page 24 of 62), that a SWMS must be prepared for managing risks associated with excavation work involving underground services. Its section 3.3, PDF page 18, describes the Regulation's high-risk-construction-work SWMS requirement and says a SWMS is not required for other construction activities under that rule. Under Queensland's WHS Act 2011 s26A, a PCBU must comply with an approved code or manage work hazards and risks by a different method that provides an equivalent or higher health-and-safety standard. Separately, under Queensland (2011 edition), WHS Regulation ss291 and 299 require a PCBU whose undertaking includes HRCW to ensure a SWMS is prepared before that work starts. Section 291 examples relevant to excavation include a shaft or trench deeper than 1.5 m, work on or near pressurised gas distribution mains or piping, chemical/fuel/refrigerant lines or energised electrical installations/services, and an area with powered mobile plant movement. Section 301 requires a copy for the principal contractor before start when the high-risk work is connected with a construction project; s303 requires retention through completion, or at least two years after a related notifiable incident, with access for workers and inspection during the retention period. Assess actual work, method and duty-holder roles against current sources. This app records the operator's report of the duty-holder assessment, basis and SWMS source; it does not decide applicability, inspect the source contents, create or approve a SWMS.</p>
      <p className="industry-note"><strong>Underground electrical cable safety:</strong> the Queensland Electrical Safety Office advises visually locating cables by non-mechanical potholing to prove their exact location. If an underground electrical cable is found or contacted, do not move it; contact the electricity distributor immediately and follow its advice. This electrical-specific instruction does not substitute for asset-owner directions or the safe method appropriate to another service type.</p>
      <p className="industry-note">Under WHS Regulation 2011 (Queensland) s304(5)–(6), the information must be available for inspection under the Act until excavation is complete, or, if a notifiable incident occurs in connection with that excavation, for at least two years after the incident. The two-year minimum is conditional on that related incident. This device-only draft does not ensure information remains available for inspection for the applicable period; preserve it in a controlled project record system.</p>
      <ul>{sourceLinks.map(reference => <li key={reference.id}><a data-topic-control-id={reference.id} href={reference.href} target="_blank" rel="noreferrer">{reference.label}</a></li>)}</ul>
    </section>
    <section className="residential-service-az" aria-label="Related A to Z requirements">
      <p className="industry-eyebrow">Related A–Z scope · references only</p>
      <p className="industry-note">These rows identify related acceptance scope; this service record does not pass or change their A–Z status.</p>
      <ul>{relatedAzRows.map(id => <li key={id}><a data-topic-control-id={`RBL.TOP.004.REF.AZ.${id.replace("-", ".")}`} href={`/industry-coverage/index.html#requirement-${id}`} target="_blank" rel="noreferrer" aria-label={`Open related A–Z requirement ${id}`}>{id}</a></li>)}</ul>
    </section>
  </section>
  <ResidentialSiteEstablishmentEvidencePanel value={value} onChange={onChange} disabled={disabled} source={source} projectSources={projectSources} />
  <ResidentialExcavationEvidencePanel value={value} onChange={onChange} disabled={disabled} source={source} projectSources={projectSources} />
  </>;
}
