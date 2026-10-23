import { useId } from "react";
import type { IndustryDraftPanelProps } from "../draftPanel";
import { ConstructionDraftResult } from "./ConstructionDraftResult.tsx";
import {
  createEmptyConstructionDrawing,
  createEmptyConstructionRfi,
  evaluateConstructionForm,
  type ConstructionForm,
} from "./constructionForm.ts";

export function ConstructionDraftPanel({ value, onChange, disabled }: IndustryDraftPanelProps<ConstructionForm>) {
  const prefix = useId();
  // Any edit clears the calculated flag, so a result never stays on screen after its inputs change.
  const change = (next: ConstructionForm) => { onChange({ ...next, calculated: false }); };
  const evaluation = value.calculated ? evaluateConstructionForm(value) : null;

  const textField = (id: string, label: string, current: string, set: (next: string) => void) => (
    <label htmlFor={`${prefix}-${id}`} key={id}>{label}<input id={`${prefix}-${id}`} value={current} onChange={event => set(event.target.value)} /></label>
  );

  return <form className="industry-form" data-construction-worksheet="true" onSubmit={event => {
    event.preventDefault();
    if (disabled) return;
    onChange({ ...value, calculated: true });
  }}>
    <p className="industry-note">Construction draft. Enter your records as they stand. Nothing here approves a response, releases work or replaces the project's own register.</p>
    <p className="industry-note">This worksheet is not tied to a drawing yet: the values are the ones you type. Dates are YYYY-MM-DD.</p>

    <fieldset disabled={disabled}>
      <legend>RFI register</legend>
      <p className="industry-note">List the current revision of each drawing, then each RFI with the exact drawing and revision it is about. The check flags a question on a superseded revision, dates out of order and open questions past their due date.</p>
      {textField("rfi-asof", "RFI as-of date", value.asOf, next => change({ ...value, asOf: next }))}
      {value.currentRevisions.map((entry, index) => <fieldset key={index}>
        <legend>Current drawing {index + 1}</legend>
        <div className="industry-fields">
          {textField(`cd-${index}-id`, "Current drawing", entry.drawingId, next => change({ ...value, currentRevisions: value.currentRevisions.map((row, i) => i === index ? { ...row, drawingId: next } : row) }))}
          {textField(`cd-${index}-rev`, "Current drawing revision", entry.revision, next => change({ ...value, currentRevisions: value.currentRevisions.map((row, i) => i === index ? { ...row, revision: next } : row) }))}
        </div>
        <button type="button" onClick={() => change({ ...value, currentRevisions: value.currentRevisions.filter((_, i) => i !== index) })}>Remove current drawing {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.currentRevisions.length >= 2000} onClick={() => change({ ...value, currentRevisions: [...value.currentRevisions, createEmptyConstructionDrawing()] })}>Add current drawing</button></div>
      {value.rfis.map((entry, index) => {
        const setRfi = (patch: Partial<typeof entry>) => change({ ...value, rfis: value.rfis.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>RFI {index + 1}</legend>
          <div className="industry-fields">
            {textField(`rfi-${index}-id`, "RFI", entry.rfiId, next => setRfi({ rfiId: next }))}
            {textField(`rfi-${index}-subject`, "RFI subject", entry.subject, next => setRfi({ subject: next }))}
            {textField(`rfi-${index}-by`, "RFI raised by", entry.raisedBy, next => setRfi({ raisedBy: next }))}
            {textField(`rfi-${index}-on`, "RFI raised date", entry.raisedOn, next => setRfi({ raisedOn: next }))}
          </div>
          <div className="industry-fields">
            {textField(`rfi-${index}-dwg`, "RFI drawing", entry.drawingId, next => setRfi({ drawingId: next }))}
            {textField(`rfi-${index}-rev`, "RFI drawing revision", entry.drawingRevision, next => setRfi({ drawingRevision: next }))}
            {textField(`rfi-${index}-due`, "RFI due date (optional)", entry.dueOn, next => setRfi({ dueOn: next }))}
            <label htmlFor={`${prefix}-rfi-${index}-status`}>RFI status<select aria-label="RFI status" id={`${prefix}-rfi-${index}-status`} value={entry.status} onChange={event => setRfi({ status: event.target.value === "closed" ? "closed" : event.target.value === "answered" ? "answered" : "open" })}><option value="open">Open</option><option value="answered">Answered</option><option value="closed">Closed</option></select></label>
          </div>
          <div className="industry-fields">
            {textField(`rfi-${index}-ansby`, "RFI answered by", entry.answeredBy, next => setRfi({ answeredBy: next }))}
            {textField(`rfi-${index}-anson`, "RFI answered date", entry.answeredOn, next => setRfi({ answeredOn: next }))}
            {textField(`rfi-${index}-resp`, "RFI response", entry.responseText, next => setRfi({ responseText: next }))}
            {textField(`rfi-${index}-closed`, "RFI closed date", entry.closedOn, next => setRfi({ closedOn: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, rfis: value.rfis.filter((_, i) => i !== index) })}>Remove RFI {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.rfis.length >= 5000} onClick={() => change({ ...value, rfis: [...value.rfis, createEmptyConstructionRfi()] })}>Add RFI</button></div>
    </fieldset>

    <div className="industry-actions"><button type="submit" disabled={disabled}>Calculate construction draft</button></div>
    {evaluation && evaluation.error && <p className="industry-error" role="alert" data-construction-error="true">{evaluation.error}</p>}
    {evaluation && evaluation.result && <ConstructionDraftResult result={evaluation.result} />}
  </form>;
}
