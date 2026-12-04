import { useState } from "react";
import { compareBarDrawing, createEmptyBarDrawingRow, selectBarDrawingIssue,
  type BarDrawingComparisonDraft, type BarDrawingContext } from "./barDrawingComparison.ts";
import { STRUCTURAL_ESTIMATE_LABEL } from "./structuralPolicy.ts";

type Props = BarDrawingContext & { value: BarDrawingComparisonDraft; onChange: (next: BarDrawingComparisonDraft) => void; disabled?: boolean };
type Reading = { count: number; diameterMm: number; cutLengthMm: string; locator: string };
function ReadingLine({ title, reading }: { title: string; reading: Reading | null }) {
  return reading && <p>{title} has {reading.count} {reading.count === 1 ? "bar" : "bars"}, {reading.diameterMm} mm diameter and {reading.cutLengthMm} mm cut length. Source location is {reading.locator}.</p>;
}
export function BarDrawingComparisonPanel({ value, onChange, disabled = false, ...context }: Props) {
  const [selectionError, setSelectionError] = useState("");
  const active = value.activeIndex === null ? undefined : value.transcriptions[value.activeIndex];
  const options = (context.projectRecords?.drawings ?? []).flatMap(drawing => drawing.revisions
    .filter(revision => revision.status === "current" && drawing.currentDocumentId === revision.documentId && revision.revisionLabel?.trim())
    .map(revision => ({ documentId: revision.documentId, key: JSON.stringify([context.projectId, drawing.drawingId, revision.documentId, revision.sha256, revision.revisionLabel?.trim()]),
      label: drawing.label + " / " + revision.revisionLabel })));
  const key = active ? JSON.stringify([active.issue.projectId, active.issue.drawingId, active.issue.documentId, active.issue.sha256, active.issue.revisionLabel]) : "";
  const result = value.calculated ? compareBarDrawing(value, context) : null;
  function change(patch: Partial<BarDrawingComparisonDraft>) {
    if (disabled) return;
    setSelectionError("");
    onChange({ ...value, ...patch, calculated: false });
  }
  function changeRows(rows: ReturnType<typeof createEmptyBarDrawingRow>[]) {
    change({ transcriptions: value.transcriptions.map((item, index) => index === value.activeIndex ? { ...item, rows } : item) });
  }
  const fields = [
    ["mark", "Bar mark"], ["count", "Quantity"], ["diameterMm", "Nominal diameter (mm)"],
    ["cutLengthMm", "Supplied cut length (mm)"], ["locator", "Sheet, detail or row location"],
  ] as const;
  return <section data-bar-drawing-comparison="true" aria-label="Bar schedule and issued drawing">
    <h3>Bar schedule and issued drawing</h3>
    <p className="industry-note">{STRUCTURAL_ESTIMATE_LABEL}. Compare the bars on this project's structural schedule with the rows you read on one issued drawing.</p>
    <fieldset disabled={disabled}><legend>Schedule and issue</legend>
      <div className="industry-fields">
        <label>Schedule reference<input data-s13-field="scheduleReference" maxLength={1000} value={value.scheduleReference} onChange={e => change({ scheduleReference: e.target.value })} /></label>
        <label>Schedule revision<input data-s13-field="scheduleRevision" maxLength={1000} value={value.scheduleRevision} onChange={e => change({ scheduleRevision: e.target.value })} /></label>
        <label>Current project drawing issue<select data-s13-field="drawingIssue" value={options.some(option => option.key === key) ? key : ""} onChange={e => {
          const chosen = options.find(option => option.key === e.target.value);
          if (!chosen || disabled) return;
          const attempt = selectBarDrawingIssue(value, chosen.documentId, context);
          if (attempt.ok) { setSelectionError(""); onChange(attempt.value); } else setSelectionError(attempt.error);
        }}><option value="">Select from the drawing register</option>
          {options.map((option, i) => <option value={option.key} key={option.key + i}>{option.label}</option>)}</select></label>
      </div>
      {!options.length && <p>Confirm a named current revision in the project drawing register to select it here.</p>}
      {active && <><p className="industry-note">Transcription for {active.issue.documentId}, revision {active.issue.revisionLabel}. The schedule supplies its own bar marks, quantities and cut lengths.</p>
        {active.rows.map((row, index) => <fieldset key={index}><legend>Drawing row {index + 1}</legend>
          <div className="industry-fields">{fields.map(([field, label]) => <label key={field}>{label}
            <input value={row[field]} data-s13-field={field} maxLength={field === "mark" || field === "locator" ? 1000 : 80}
              inputMode={field === "cutLengthMm" ? "decimal" : field === "count" || field === "diameterMm" ? "numeric" : "text"}
              onChange={e => changeRows(active.rows.map((entry, i) => i === index ? { ...entry, [field]: e.target.value } : entry))} /></label>)}</div>
          <button type="button" onClick={() => {
            if (Object.values(row).some(v => v.trim()) && !window.confirm("Remove this transcribed drawing row?")) return;
            changeRows(active.rows.filter((_, i) => i !== index));
          }}>Remove drawing row</button>
        </fieldset>)}
        <button type="button" disabled={active.rows.length >= 5000} onClick={() => changeRows([...active.rows, createEmptyBarDrawingRow()])}>Add drawing row</button>
      </>}
      <div className="industry-actions"><button type="button" data-s13-check onClick={() => {
        if (!disabled) { setSelectionError(""); onChange({ ...value, calculated: true }); }
      }}>Compare bar marks</button></div>
    </fieldset>
    {selectionError && <p role="alert">{selectionError}</p>}
    {result && !result.ok && <p role="alert">{result.error}</p>}
    {result?.ok && <section data-s13-result="true" className="industry-result" aria-label="Bar comparison result">
      <h4>{result.record.drawingLabel} / {result.record.issue.revisionLabel}</h4>
      <p>{result.record.allMatch ? "All supplied marks match." : "Differences found in the supplied marks."} Schedule {result.record.scheduleReference}, revision {result.record.scheduleRevision}.</p>
      <p>Schedule quantity {result.record.scheduleQuantity}. Drawing quantity {result.record.drawingQuantity}. Differences below use drawing minus schedule.</p>
      <p className="industry-note">Project {result.record.issue.projectId}. Document {result.record.issue.documentId}. SHA-256 <code style={{ overflowWrap: "anywhere" }}>{result.record.issue.sha256}</code>.</p>
      {result.record.rows.map(row => <section data-s13-mark={row.mark} key={row.mark}><h5>{row.mark} / {row.status}</h5>
        <ReadingLine title="Schedule" reading={row.schedule} /><ReadingLine title="Drawing" reading={row.drawing} />
        {row.changes.length > 0 && <p>{row.changes.map(item => item.field + " " + (item.delta.startsWith("-") ? "" : "+") + item.delta + " " +
          (item.unit === "bars" && (item.delta === "-1" || item.delta === "1") ? "bar" : item.unit)).join(", ")}.</p>}
      </section>)}
    </section>}
  </section>;
}
