import { useId, useState } from "react";
import type { StructuralSectionForm } from "./structuralForm.ts";
import { addSectionRevision, applySectionRevision, inspectSectionRevision, previewSectionRevision, sectionRevisionKey, type SectionRevisionLibrary } from "./sectionRevisionLibrary.ts";

type Props = {
  value: SectionRevisionLibrary; sections: StructuralSectionForm[]; projectId?: string; disabled?: boolean;
  onChange: (next: SectionRevisionLibrary, sections?: StructuralSectionForm[]) => void;
};
const fields = [
  ["source", "Source document", 200], ["designation", "Catalogue section designation", 120],
  ["revision", "Source revision", 80], ["location", "Table, row or page", 200],
  ["originalValue", "Mass per unit length as supplied", 80],
] as const;
function observed<T>(operation: () => T) {
  try { return { value: operation(), error: "" }; }
  catch (cause) { return { value: null, error: cause instanceof Error ? cause.message : "This section revision could not be read." }; }
}
export function StructuralSectionRevisionPanel({ value, sections, projectId, onChange, disabled = false }: Props) {
  const prefix = useId(), [message, setMessage] = useState("");
  if (value.projectId && value.projectId !== projectId) {
    return <section data-section-revision-library aria-label="Section revision library">
      <h3>Section revision library</h3><p role="alert">These section revisions belong to another project.</p>
    </section>;
  }
  const selected = value.entries.find(record => sectionRevisionKey(record) === value.selectedKey);
  const preview = selected ? observed(() => previewSectionRevision(selected)) : null;
  const targetId = value.targetSectionId.trim();
  const existing = value.links.find(link => link.sectionId === targetId);
  const applied = existing ? observed(() => inspectSectionRevision(value, sections, projectId)) : null;
  const change = (next: SectionRevisionLibrary) => { setMessage(""); onChange(next); };
  function record() {
    const result = observed(() => addSectionRevision(value, projectId));
    setMessage(result.error);
    if (result.value) onChange(result.value);
  }
  function apply() {
    const result = observed(() => applySectionRevision(value, sections, projectId));
    setMessage(result.error);
    if (!result.value) return;
    const before = sections.find(section => section.sectionId.trim() === targetId)?.massKgPerM;
    const after = result.value.sections.find(section => section.sectionId.trim() === targetId)?.massKgPerM;
    if (before && (before.value.trim() || before.sourceReference.trim()) &&
        (before.value !== after?.value || before.sourceReference !== after?.sourceReference) &&
        !window.confirm("Replace the existing mass and source for section " + targetId + " with this revision?")) return;
    onChange(result.value.library, result.value.sections);
  }
  return <section className="industry-form" data-section-revision-library aria-label="Section revision library">
    <h3>Section revision library</h3>
    <fieldset disabled={disabled}>
      <legend>Record a source revision</legend>
      <div className="industry-fields">
        {fields.map(([field, label, max]) => <label key={field} htmlFor={prefix + field}>{label}
          <input id={prefix + field} maxLength={max} value={value.draft[field]} inputMode={field === "originalValue" ? "decimal" : "text"}
            onChange={event => change({ ...value, draft: { ...value.draft, [field]: event.target.value } })} />
        </label>)}
        <label htmlFor={prefix + "unit"}>Original design unit
          <select id={prefix + "unit"} value={value.draft.unit} onChange={event => change({ ...value, draft: { ...value.draft, unit: event.target.value } })}>
            <option value="">Select source unit</option><option value="kg/m">kg/m</option><option value="lb/ft">lb/ft (mass)</option>
          </select>
        </label>
      </div>
      <button type="button" onClick={record}>Record revision</button>
    </fieldset>
    <fieldset disabled={disabled}>
      <legend>Apply a revision to the member schedule</legend>
      <div className="industry-fields">
        <label htmlFor={prefix + "section"}>Schedule section
          <select id={prefix + "section"} value={value.targetSectionId} onChange={event => change({ ...value, targetSectionId: event.target.value })}>
            <option value="">Select schedule section</option>
            {sections.filter(section => section.sectionId.trim()).map((section, i) =>
              <option key={i} value={section.sectionId.trim()}>{section.sectionId} {section.description}</option>)}
          </select>
        </label>
        <label htmlFor={prefix + "entry"}>Recorded catalogue revision
          <select id={prefix + "entry"} value={value.selectedKey} onChange={event => change({ ...value, selectedKey: event.target.value })}>
            <option value="">Select source revision</option>
            {value.entries.map(entry => <option key={sectionRevisionKey(entry)} value={sectionRevisionKey(entry)}>{entry.designation} / {entry.source} / {entry.revision}</option>)}
          </select>
        </label>
      </div>
      {!sections.some(section => section.sectionId.trim()) && <p>Add a named section in Schedules and model connectivity first.</p>}
      {preview?.value && <p>Source {preview.value.record.originalValue} {preview.value.record.unit} at {preview.value.record.location}.
        {" "}The selected schedule section will use {preview.value.scheduleKgPerM} kg/m{preview.value.rounded ? ", rounded to 0.001 kg/m" : " exactly"}.</p>}
      {preview?.error && <p role="alert">{preview.error}</p>}
      <button type="button" onClick={apply} disabled={!selected || !targetId}>Apply mass to schedule section</button>
    </fieldset>
    {message && <p role="alert">{message}</p>}
    {applied?.value && <div className="industry-result" data-section-revision-result>
      <h4>Applied section mass</h4>
      <p>{targetId}: {applied.value.record.originalValue} {applied.value.record.unit} from {applied.value.record.source}, revision {applied.value.record.revision},
        {" "}{applied.value.record.location}, designation {applied.value.record.designation}.</p>
      <p>Member schedule: {applied.value.scheduleKgPerM} kg/m{applied.value.rounded ? " (rounded to 0.001 kg/m)." : " (exact)."}</p>
    </div>}
    {applied?.error && <p role="alert" data-section-revision-stale>{applied.error}</p>}
  </section>;
}
