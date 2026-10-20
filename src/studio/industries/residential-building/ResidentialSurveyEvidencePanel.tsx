import { useState, type FormEvent } from "react";
import type { IndustryDraftPanelProps } from "../draftPanel.ts";
import {
  createEmptyResidentialSurveyDraft,
  createResidentialSurveyEvidence,
  reviewResidentialSurveyEvidence,
  type ResidentialSurveyDraft,
} from "./surveyEvidence.ts";
import type { ResidentialBuildingForm } from "./residentialBuildingForm.ts";

const icmsMetadataUrl = "https://www.icsm.gov.au/sites/default/files/Preparing%20metadata%20for%20the%20Australian%20Geospatial%20Reference%20System_v2.pdf";

const surveyKinds = [
  ["boundary", "Boundary survey"],
  ["topographic", "Topographic survey"],
  ["boundary-and-topographic", "Boundary and topographic survey"],
  ["other", "Other survey source"],
] as const;

const horizontalUnits = [
  ["not-stated", "Not stated in source"],
  ["metres", "Metres"],
  ["millimetres", "Millimetres"],
  ["feet", "Feet"],
  ["other", "Other / source-defined"],
] as const;

export function ResidentialSurveyEvidencePanel({ value, onChange, disabled, source, projectSources = [] }: IndustryDraftPanelProps<ResidentialBuildingForm>) {
  const [error, setError] = useState("");
  const section = value.surveyEvidence;
  const projectRecords = section.records.filter(record => record.projectId === source.projectId);
  const withheldCount = section.records.length - projectRecords.length;
  const currentDraftSource = projectSources.find(item => item.id === section.draft.sourceDocumentId);
  const review = reviewResidentialSurveyEvidence(section.records, projectSources, source.projectId);

  const updateDraft = (patch: Partial<ResidentialSurveyDraft>) => onChange({
    ...value,
    surveyEvidence: { ...section, draft: { ...section.draft, ...patch } },
  });

  const recordEvidence = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    try {
      const entry = createResidentialSurveyEvidence({
        projectId: source.projectId,
        draft: section.draft,
        sources: projectSources,
        id: crypto.randomUUID(),
        recordedAt: new Date().toISOString(),
      });
      onChange({
        ...value,
        surveyEvidence: { records: [...section.records, entry], draft: createEmptyResidentialSurveyDraft() },
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Choose a current source and review the survey evidence.");
    }
  };

  const input = (field: keyof ResidentialSurveyDraft, controlId: string, label: string, type = "text") => (
    <label htmlFor={controlId}>{label}
      <input id={controlId} data-topic-control-id={`RBL.TOP.002.${controlId.toUpperCase().replaceAll("-", ".")}`}
        type={type} value={section.draft[field]} maxLength={1000}
        onChange={event => updateDraft({ [field]: event.target.value })} />
    </label>
  );

  return <section className="industry-form residential-service-panel residential-survey-panel"
    aria-label="Residential building survey, boundary and levels evidence"
    data-topic-proof-surface="RBL.TOP.002.SURVEY-EVIDENCE" data-topic-proof-id="RBL.TOP.002">
    <details open>
      <summary data-topic-control-id="RBL.TOP.002.SURVEY.TOGGLE">
        <span><span className="industry-eyebrow">RBL.TOP.002 · RBL.STG.003</span><br />Boundary, survey and levels evidence</span>
      </summary>
      <p className="industry-note">Record what the active project survey source states. These are source-reported fields, not verified coordinates, a legal boundary, a design level or an engineering decision.</p>

      <div className="residential-survey-hold" role="status">
        <strong>Site geometry hold</strong>
        <span>Do not use this register to position the building, generate terrain, set out work, calculate cut/fill or size foundations. Unknown datum, units, accuracy or source coverage keeps later site work unresolved.</span>
      </div>

      <form className="industry-form" onSubmit={recordEvidence}>
        <fieldset disabled={disabled}>
          <legend>Survey source and identity</legend>
          <div className="industry-fields">
            <label htmlFor="survey-evidence-kind">Survey type
              <select id="survey-evidence-kind" data-topic-control-id="RBL.TOP.002.FIELD.SURVEY-TYPE" value={section.draft.surveyKind}
                onChange={event => updateDraft({ surveyKind: event.target.value as ResidentialSurveyDraft["surveyKind"] })}>
                {surveyKinds.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            <label htmlFor="survey-evidence-source">Project source document
              <select id="survey-evidence-source" data-topic-control-id="RBL.TOP.002.FIELD.SOURCE-DOCUMENT" value={section.draft.sourceDocumentId}
                onChange={event => updateDraft({ sourceDocumentId: event.target.value })}>
                <option value="">Choose a source from this project…</option>
                {projectSources.map(item => <option key={item.id} value={item.id}>{item.name ?? item.id}</option>)}
              </select>
            </label>
            {input("lotReference", "survey-lot-reference", "Lot / parcel reference")}
            {input("surveyorOrCompany", "survey-surveyor-company", "Surveyor / issuing company")}
            {input("surveyDate", "survey-date", "Survey date", "date")}
            {input("surveyRevision", "survey-revision", "Survey issue / revision")}
            {input("sourceReference", "survey-source-reference", "Exact source page, drawing, table or region")}
          </div>
        </fieldset>

        <fieldset disabled={disabled}>
          <legend>Coordinate and level metadata as written</legend>
          <div className="industry-fields">
            {input("horizontalCrs", "survey-horizontal-crs", "Horizontal CRS / coordinate reference system")}
            <label htmlFor="survey-horizontal-units">Horizontal coordinate units
              <select id="survey-horizontal-units" data-topic-control-id="RBL.TOP.002.FIELD.HORIZONTAL-UNITS" value={section.draft.horizontalUnits}
                onChange={event => updateDraft({ horizontalUnits: event.target.value as ResidentialSurveyDraft["horizontalUnits"] })}>
                {horizontalUnits.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            {input("verticalDatum", "survey-vertical-datum", "Vertical datum / height reference")}
            {input("benchmarkReference", "survey-benchmark", "Benchmark / control reference")}
            {input("horizontalAccuracy", "survey-horizontal-accuracy", "Horizontal accuracy / uncertainty as stated")}
            {input("verticalAccuracy", "survey-vertical-accuracy", "Vertical accuracy / uncertainty as stated")}
            {input("coverage", "survey-coverage", "Surveyed area / coverage")}
            {input("limitations", "survey-limitations", "Limitations, exclusions or unreported items")}
          </div>
        </fieldset>

        {currentDraftSource && <p className="industry-note">Selected source: {currentDraftSource.name ?? currentDraftSource.id} · SHA-256 {currentDraftSource.sha256}</p>}
        {section.draft.sourceDocumentId && !currentDraftSource && <p className="industry-error" role="alert">The selected source is no longer in this project. Select a current project source again.</p>}
        {error && <p className="industry-error" role="alert">{error}</p>}
        <div className="industry-actions">
          <button type="submit" data-topic-control-id="RBL.TOP.002.SURVEY.RECORD" disabled={disabled || !currentDraftSource}>Record survey evidence · stays on hold</button>
        </div>
      </form>

      <section className="residential-survey-review" aria-label="Survey evidence review state">
        <h4>Review state: HOLD</h4>
        <p className="industry-note">The app has not inspected the source contents or verified survey quality. A suitably qualified reviewer must confirm the source, scope, jurisdiction, revision and project applicability before dependent design work.</p>
        <ul>{review.findings.map((finding, index) => <li key={`${index}-${finding}`}>{finding}</li>)}</ul>
      </section>

      <section className="residential-survey-records" aria-label="Recorded survey sources">
        <h4>Project survey register · {projectRecords.length} recorded</h4>
        {withheldCount > 0 && <p className="industry-error" role="alert">{withheldCount} mismatched project record(s) are withheld from this view.</p>}
        {projectRecords.length === 0
          ? <p className="industry-note">No source-bound survey record yet. Incomplete metadata must stay unknown.</p>
          : <ul>{projectRecords.map(record => <li key={record.id}>
            <strong>{record.lotReference || "Unidentified lot"} · {record.surveyKind}</strong>
            <span>{record.source.name} · SHA-256 {record.source.sha256}</span>
            <span>{record.sourceReference || "Source page / region not recorded"} · {record.surveyRevision || "Revision not recorded"} · Unreviewed</span>
          </li>)}</ul>}
      </section>

      <section className="residential-survey-references" aria-label="Survey metadata reference">
        <p className="industry-eyebrow">Metadata reference · not a construction approval</p>
        <p className="industry-note">ICSM guidance describes reference systems, source/method lineage, dates and stated or estimated accuracy as geospatial metadata. This link helps record labels consistently; it does not establish that a survey is accurate, complete or suitable for design.</p>
        <a data-topic-control-id="RBL.TOP.002.REF.ICSM-METADATA" href={icmsMetadataUrl} target="_blank" rel="noreferrer">ICSM · Preparing metadata for GDA2020 and the Australian Geospatial Reference System · PDF</a>
      </section>
    </details>
  </section>;
}
