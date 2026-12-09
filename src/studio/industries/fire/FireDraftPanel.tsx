import { useId, useState } from "react";
import type { IndustryDraftPanelProps } from "../draftPanel";
import { FIRE_SCOPE_RULE } from "./firePolicy.ts";
import { FireDraftResult } from "./FireDraftResult.tsx";
import { createEmptyFireBasis, createEmptyFireDemand, createEmptyFireHead, createEmptyFireHydrant, createEmptyFireZone, evaluateFireForm, recordFireReview, type FireForm } from "./fireForm.ts";

type OperandForm = { value: string; sourceReference: string };

export function FireDraftPanel({ value, onChange, disabled }: IndustryDraftPanelProps<FireForm>) {
  const prefix = useId();
  // Any edit clears the calculated flag, so a result never stays on screen after its inputs change.
  const change = (next: FireForm) => { onChange({ ...next, calculated: false }); };
  const evaluation = value.calculated ? evaluateFireForm(value) : null;
  const basis = value.basis ?? createEmptyFireBasis();
  const demand = value.demand ?? createEmptyFireDemand();
  const [reviewer, setReviewer] = useState("");
  const [reviewedAt, setReviewedAt] = useState("");
  const [reviewError, setReviewError] = useState("");
  const [refJurisdiction, setRefJurisdiction] = useState<"AU" | "NZ">("AU");

  const operandFields = (id: string, label: string, operand: OperandForm, set: (next: OperandForm) => void) => (
    <div className="industry-fields" key={id}>
      <label htmlFor={`${prefix}-${id}-value`}>{label}<input id={`${prefix}-${id}-value`} inputMode="decimal" value={operand.value} onChange={event => set({ ...operand, value: event.target.value })} /></label>
      <label htmlFor={`${prefix}-${id}-ref`}>{label} source reference<input id={`${prefix}-${id}-ref`} value={operand.sourceReference} onChange={event => set({ ...operand, sourceReference: event.target.value })} /></label>
    </div>
  );
  const textField = (id: string, label: string, current: string, set: (next: string) => void) => (
    <label htmlFor={`${prefix}-${id}`} key={id}>{label}<input id={`${prefix}-${id}`} value={current} onChange={event => set(event.target.value)} /></label>
  );

  return <form className="industry-form" data-fire-worksheet="true" onSubmit={event => {
    event.preventDefault();
    if (disabled) return;
    onChange({ ...value, calculated: true });
  }}>
    <p className="industry-note">Fire services draft. Enter each value with the reference it came from. Nothing here designs a system, checks a spacing or certifies compliance.</p>
    <p className="industry-note">{FIRE_SCOPE_RULE}</p>
    <p className="industry-note">This worksheet is not tied to a drawing or a model yet: the values are the ones you type.</p>

    <fieldset disabled={disabled}>
      <legend>Sprinkler and hydrant schedule</legend>
      <p className="industry-note">List each zone with the floor area it has to cover, then each sprinkler head with the coverage its designer or manufacturer states, then each hydrant. Areas have at most two decimals and pipe lengths at most three. Leave the pipe length blank if you have not recorded it: it then shows as Unknown, not zero.</p>
      {value.zones.map((entry, index) => <fieldset key={index}>
        <legend>Zone {index + 1}</legend>
        {textField(`zone-${index}-id`, "Zone", entry.zoneId, next => change({ ...value, zones: value.zones.map((row, i) => i === index ? { ...row, zoneId: next } : row) }))}
        {operandFields(`zone-${index}-area`, "Zone area (m2)", entry.area, next => change({ ...value, zones: value.zones.map((row, i) => i === index ? { ...row, area: next } : row) }))}
        {operandFields(`zone-${index}-pipe`, "Zone pipe length (m, optional)", entry.pipeLength, next => change({ ...value, zones: value.zones.map((row, i) => i === index ? { ...row, pipeLength: next } : row) }))}
        <button type="button" onClick={() => change({ ...value, zones: value.zones.filter((_, i) => i !== index) })}>Remove zone {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.zones.length >= 1000} onClick={() => change({ ...value, zones: [...value.zones, createEmptyFireZone()] })}>Add zone</button></div>
      {value.heads.map((entry, index) => <fieldset key={index}>
        <legend>Head {index + 1}</legend>
        <div className="industry-fields">
          {textField(`head-${index}-id`, "Head", entry.headId, next => change({ ...value, heads: value.heads.map((row, i) => i === index ? { ...row, headId: next } : row) }))}
          {textField(`head-${index}-zone`, "Head zone", entry.zoneId, next => change({ ...value, heads: value.heads.map((row, i) => i === index ? { ...row, zoneId: next } : row) }))}
        </div>
        {operandFields(`head-${index}-cov`, "Head coverage (m2)", entry.coverage, next => change({ ...value, heads: value.heads.map((row, i) => i === index ? { ...row, coverage: next } : row) }))}
        <button type="button" onClick={() => change({ ...value, heads: value.heads.filter((_, i) => i !== index) })}>Remove head {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.heads.length >= 50000} onClick={() => change({ ...value, heads: [...value.heads, createEmptyFireHead()] })}>Add head</button></div>
      {value.hydrants.map((entry, index) => <fieldset key={index}>
        <legend>Hydrant {index + 1}</legend>
        <div className="industry-fields">
          {textField(`hyd-${index}-id`, "Hydrant", entry.hydrantId, next => change({ ...value, hydrants: value.hydrants.map((row, i) => i === index ? { ...row, hydrantId: next } : row) }))}
          {textField(`hyd-${index}-zone`, "Hydrant zone", entry.zoneId, next => change({ ...value, hydrants: value.hydrants.map((row, i) => i === index ? { ...row, zoneId: next } : row) }))}
        </div>
        <button type="button" onClick={() => change({ ...value, hydrants: value.hydrants.filter((_, i) => i !== index) })}>Remove hydrant {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.hydrants.length >= 10000} onClick={() => change({ ...value, hydrants: [...value.hydrants, createEmptyFireHydrant()] })}>Add hydrant</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Design basis</legend>
      <p className="industry-note">Name the standard, its edition and the jurisdiction these figures are worked to. The worksheet knows no standard: it keeps your words with the result and with any review.</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }} role="group" aria-label="Fire design basis presets">
        <button type="button" aria-pressed={refJurisdiction === "AU"} onClick={() => { setRefJurisdiction("AU"); change({ ...value, basis: { standard: "AS 2118.1 / AS 2419.1 / AS 1670.1", edition: "2017 (Amdt 3:2024) / 2021 / 2024 (4th Ed)", jurisdiction: "Australia — NCC 2022 Volume One" } }); }} style={{ background: refJurisdiction === "AU" ? "var(--color-navy, #26221c)" : "var(--color-header, #f3ece0)", color: refJurisdiction === "AU" ? "var(--color-on-navy, #faf8f3)" : "var(--color-ink, #1c1812)" }}>Apply Australia preset (AS 2118.1:2017 / AS 2419.1:2021 / AS 1670.1:2024)</button>
        <button type="button" aria-pressed={refJurisdiction === "NZ"} onClick={() => { setRefJurisdiction("NZ"); change({ ...value, basis: { standard: "NZS 4541 / NZS 4510 / NZS 4512", edition: "2020 / 2022 / 2021", jurisdiction: "New Zealand — NZBC C/AS2 & C/VM2" } }); }} style={{ background: refJurisdiction === "NZ" ? "var(--color-navy, #26221c)" : "var(--color-header, #f3ece0)", color: refJurisdiction === "NZ" ? "var(--color-on-navy, #faf8f3)" : "var(--color-ink, #1c1812)" }}>Apply New Zealand preset (NZS 4541:2020 / NZS 4510:2022 / NZS 4512:2021)</button>
      </div>
      {refJurisdiction === "AU" ? (
        <p className="industry-note" data-jurisdiction-reference="AU">Australia reference basis: NCC 2022 Volume One Parts E1, E2 &amp; C (Australia), AS 2118.1:2017 (Amdt 3:2024, Australia), AS 2419.1:2021 (Australia), and AS 1670.1:2024 (4th Ed, Australia). Local authority pathway: State Fire Brigade Referral (QFES, FRNSW, FRV/CFA, MFS/CFS, DFES), Registered Fire Engineer (RPEQ/C10), and Building Certifier sign-off; nothing here certifies a system.</p>
      ) : (
        <p className="industry-note" data-jurisdiction-reference="NZ">New Zealand reference basis: NZBC Clauses C1–C6 (C/AS2 &amp; C/VM2, New Zealand, 2022/current), NZS 4541:2020 (New Zealand), NZS 4510:2022 (New Zealand), and NZS 4512:2021 (New Zealand). Local authority pathway: FENZ Design Review Unit, Building Consent Authority (BCA), CPEng Fire PS1/PS2/PS4, and Specified Systems SS1–SS4 (IQP BWoF); nothing here certifies a system.</p>
      )}
      <div className="industry-fields">
        {textField("basis-standard", "Standard", basis.standard, next => change({ ...value, basis: { ...basis, standard: next } }))}
        {textField("basis-edition", "Edition", basis.edition, next => change({ ...value, basis: { ...basis, edition: next } }))}
        {textField("basis-jurisdiction", "Jurisdiction", basis.jurisdiction, next => change({ ...value, basis: { ...basis, jurisdiction: next } }))}
      </div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Sprinkler and hose demand</legend>
      <p className="industry-note">Design density in mm/min (L/min per m2) and the area of operation, from your design basis. The hose or hydrant allowance and the available flow are optional; leave them blank if not stated.</p>
      {operandFields("demand-density", "Design density (mm/min)", demand.density, next => change({ ...value, demand: { ...demand, density: next } }))}
      {operandFields("demand-area", "Area of operation (m2)", demand.areaOfOperation, next => change({ ...value, demand: { ...demand, areaOfOperation: next } }))}
      {operandFields("demand-hose", "Hose allowance (L/s, optional)", demand.hoseAllowance, next => change({ ...value, demand: { ...demand, hoseAllowance: next } }))}
      {operandFields("demand-supply", "Available flow (L/s, optional)", demand.availableFlow, next => change({ ...value, demand: { ...demand, availableFlow: next } }))}
    </fieldset>

    <div className="industry-actions"><button type="submit" disabled={disabled}>Calculate fire draft</button></div>

    <fieldset disabled={disabled}>
      <legend>Review</legend>
      <p className="industry-note">Record who reviewed exactly these figures on this basis. The name is typed, not a verified sign-in, and any later change to a figure or to the basis puts the review out of date.</p>
      <div className="industry-fields">
        <label htmlFor={`${prefix}-reviewer`}>Reviewer (typed, not verified)<input id={`${prefix}-reviewer`} value={reviewer} onChange={event => setReviewer(event.target.value)} /></label>
        <label htmlFor={`${prefix}-reviewed-at`}>Review date<input id={`${prefix}-reviewed-at`} value={reviewedAt} onChange={event => setReviewedAt(event.target.value)} /></label>
      </div>
      <div className="industry-actions"><button type="button" onClick={() => {
        try { onChange({ ...recordFireReview(value, reviewer, reviewedAt), calculated: true }); setReviewError(""); }
        catch (failure) { setReviewError(failure instanceof Error ? failure.message : "The review could not be recorded."); }
      }}>Record review of these figures</button></div>
      {value.review && <p className="industry-note" data-fire-review-record="true">Last review recorded: {value.review.reviewer} on {value.review.reviewedAt}.</p>}
      {reviewError && <p className="industry-error" role="alert">{reviewError}</p>}
    </fieldset>
    {evaluation && evaluation.error && <p className="industry-error" role="alert" data-fire-error="true">{evaluation.error}</p>}
    {evaluation && evaluation.result && <FireDraftResult result={evaluation.result} />}
  </form>;
}
