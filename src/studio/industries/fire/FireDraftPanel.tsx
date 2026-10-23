import { useId } from "react";
import type { IndustryDraftPanelProps } from "../draftPanel";
import { FIRE_SCOPE_RULE } from "./firePolicy.ts";
import { FireDraftResult } from "./FireDraftResult.tsx";
import { createEmptyFireHead, createEmptyFireHydrant, createEmptyFireZone, evaluateFireForm, type FireForm } from "./fireForm.ts";

type OperandForm = { value: string; sourceReference: string };

export function FireDraftPanel({ value, onChange, disabled }: IndustryDraftPanelProps<FireForm>) {
  const prefix = useId();
  // Any edit clears the calculated flag, so a result never stays on screen after its inputs change.
  const change = (next: FireForm) => { onChange({ ...next, calculated: false }); };
  const evaluation = value.calculated ? evaluateFireForm(value) : null;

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

    <div className="industry-actions"><button type="submit" disabled={disabled}>Calculate fire draft</button></div>
    {evaluation && evaluation.error && <p className="industry-error" role="alert" data-fire-error="true">{evaluation.error}</p>}
    {evaluation && evaluation.result && <FireDraftResult result={evaluation.result} />}
  </form>;
}
