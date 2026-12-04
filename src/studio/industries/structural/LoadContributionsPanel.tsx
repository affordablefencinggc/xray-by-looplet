import { useEffect, useState } from "react";
import type { StructuralForm } from "./structuralForm.ts";
import { STRUCTURAL_ESTIMATE_LABEL } from "./structuralPolicy.ts";
import {
  bindLoadContributions, contributionUnits, createContributionEntry, evaluateLoadContributions,
  MAX_CONTRIBUTIONS, type ContributionEntry, type ContributionRevision, type LoadContributionForm,
} from "./loadContributions.ts";

type Props = { value: LoadContributionForm; onChange: (value: LoadContributionForm) => void; structuralForm: StructuralForm; projectId: string; disabled?: boolean };
function field(label: string, value: string, onChange: (value: string) => void, numeric = false) {
  return <label>{label}<input value={value} maxLength={numeric ? 80 : 1000} inputMode={numeric ? "decimal" : "text"}
    onChange={event => onChange(event.target.value)} /></label>;
}
function choice<T extends string>(label: string, value: T | "", options: readonly T[], onChange: (value: T | "") => void) {
  const unique = [...new Set(options.filter(Boolean))];
  return <label>{label}<select value={value} onChange={event => onChange(event.target.value as T | "")}>
    <option value="">Choose</option>
    {value && !unique.includes(value as T) && <option value={value}>{value} (outside current selection)</option>}
    {unique.map(name => <option key={name} value={name}>{name}</option>)}
  </select></label>;
}

export function LoadContributionsPanel({ value, onChange, structuralForm, projectId, disabled }: Props) {
  const [removal, setRemoval] = useState<{ form: LoadContributionForm; index: number } | null>(null);
  useEffect(() => setRemoval(null), [value, projectId, disabled]);
  const edit = (patch: Partial<LoadContributionForm>) => { setRemoval(null); onChange({ ...value, ...patch, binding: null }); };
  const replace = (index: number, row: ContributionEntry) => edit({ entries: value.entries.map((entry, i) => i === index ? row : entry) });
  const remove = (index: number) => edit({ entries: value.entries.filter((_, i) => i !== index) });
  const selected = value.combinationId.trim();
  const factors = structuralForm.combinationFactors.filter(row => selected && row.combinationId.trim() === selected);
  const caseIds = [...new Set(factors.map(row => row.caseId.trim()).filter(Boolean))];
  const revise = (row: ContributionRevision) => edit({ revisions: [
    ...value.revisions.filter(old => old.combinationId !== row.combinationId || old.caseId !== row.caseId), row,
  ] });
  const result = value.binding ? evaluateLoadContributions(value, structuralForm, projectId) : null;

  return <fieldset disabled={disabled} data-load-contributions>
    <legend>Applied loads and model mass</legend>
    <p className="industry-note">{STRUCTURAL_ESTIMATE_LABEL}. Select a scheduled combination. Enter the signed applied forces and member weights that make up each case. Results report force in kN.</p>
    {choice("Scheduled combination", value.combinationId, structuralForm.combinations.map(combo => combo.combinationId.trim()), combinationId => edit({ combinationId }))}
    {caseIds.map(caseId => {
      const row = value.revisions.find(entry => entry.caseId === caseId && entry.combinationId === selected)
        ?? { combinationId: selected, caseId, caseRevision: "", factorRevision: "" };
      const load = structuralForm.loadCases.find(entry => entry.caseId.trim() === caseId);
      const factor = factors.find(entry => entry.caseId.trim() === caseId);
      return <fieldset key={caseId}><legend>{caseId} schedule revisions</legend>
        <div className="industry-fields">
          {field("Case source revision · " + (load?.sourceReference || caseId), row.caseRevision, caseRevision => revise({ ...row, caseRevision }))}
          {field("Factor source revision · " + (factor?.factor.sourceReference || caseId), row.factorRevision, factorRevision => revise({ ...row, factorRevision }))}
        </div>
      </fieldset>;
    })}
    {value.entries.map((entry, i) => <fieldset key={i}><legend>{entry.kind} {i + 1}</legend>
      <div className="industry-fields">
        {choice("Load case", entry.caseId, caseIds, caseId => replace(i, { ...entry, caseId }))}
        {field("Contribution ID", entry.itemId, itemId => replace(i, { ...entry, itemId }))}
        {field("Contribution source", entry.source, source => replace(i, { ...entry, source }))}
        {field("Contribution revision", entry.revision, revision => replace(i, { ...entry, revision }))}
        {entry.kind === "Applied force" ? <>
          {field("Signed applied force", entry.value, next => replace(i, { ...entry, value: next }), true)}
          {choice("Applied force unit", entry.unit, contributionUnits, unit => replace(i, { ...entry, unit }))}
        </> : <>
          {choice("Schedule member", entry.memberId, structuralForm.members.map(member => member.memberId.trim()), memberId => replace(i, { ...entry, memberId }))}
          {field("Member length source revision", entry.lengthRevision, lengthRevision => replace(i, { ...entry, lengthRevision }))}
          {field("Section mass per metre source revision", entry.sectionRevision, sectionRevision => replace(i, { ...entry, sectionRevision }))}
          {field("Supplied gravity (m/s²)", entry.gravity, gravity => replace(i, { ...entry, gravity }), true)}
          {field("Gravity source", entry.gravitySource, gravitySource => replace(i, { ...entry, gravitySource }))}
          {field("Gravity revision", entry.gravityRevision, gravityRevision => replace(i, { ...entry, gravityRevision }))}
          {choice("Weight sign in this case", entry.direction, ["Positive", "Negative"] as const, direction => replace(i, { ...entry, direction }))}
        </>}
      </div>
      {removal?.form === value && removal.index === i && !disabled
        ? <div className="industry-actions" role="group" aria-label="Confirm contribution removal">
          <span>Remove {entry.itemId || "this contribution"}?</span>
          <button type="button" onClick={() => remove(i)}>Confirm removal</button>
          <button type="button" onClick={() => setRemoval(null)}>Keep contribution</button>
        </div>
        : <button type="button" onClick={() => {
          if (Object.entries(entry).some(([key, item]) => key !== "kind" && item.trim())) setRemoval({ form: value, index: i });
          else remove(i);
        }}>Remove contribution {i + 1}</button>}
    </fieldset>)}
    <div className="industry-actions">
      {(["Applied force", "Member mass"] as const).map(kind => <button key={kind} type="button" disabled={value.entries.length >= MAX_CONTRIBUTIONS}
        onClick={() => edit({ entries: [...value.entries, createContributionEntry(kind)] })}>Add {kind.toLowerCase()}</button>)}
      <button type="button" onClick={() => onChange(bindLoadContributions(value, structuralForm, projectId))}>Reconcile contributions</button>
    </div>
    {result?.status === "needs-input" && <p role="alert" data-s03-error className="industry-error">{result.error}</p>}
    {result && result.status !== "needs-input" && <section className="industry-result" aria-live="polite"
      data-s03-result={result.status === "reconciled" ? true : undefined} data-s03-error={result.status === "mismatch" ? true : undefined}>
      <h4>{result.combinationId} · {result.status === "reconciled" ? "Reconciled applied loads" : "Case totals disagree"}</h4>
      {result.cases.map(row => <article key={row.caseId}>
        <h5>{row.caseId} · applied total {row.sumKN} kN</h5>
        <p>Scheduled {row.declared} ({row.scheduledKN} kN), from {row.caseSource} (rev {row.caseRevision}). Applied minus scheduled is {row.differenceKN} kN.</p>
        <ul>{row.entries.map(entry => <li key={entry.itemId}>
          <strong>{entry.itemId}</strong> · {entry.equation}. Source {entry.source} (rev {entry.revision}).
          {entry.model && <> Member {entry.model.memberId}, length from {entry.model.lengthSource} (rev {entry.model.lengthRevision}).
            {" "}Section {entry.model.sectionId}, mass per metre from {entry.model.sectionSource} (rev {entry.model.sectionRevision}).
            {" "}Gravity from {entry.model.gravitySource} (rev {entry.model.gravityRevision}).</>}
        </li>)}</ul>
        <p>Factor {row.factor} × {row.sumKN} kN = {row.factoredKN} kN, from {row.factorSource} (rev {row.factorRevision}).</p>
      </article>)}
      <p><strong>{result.status === "reconciled" ? "Reconciled combination" : "Applied combination"}</strong> · {result.appliedTotalKN} kN.
        {" "}Scheduled combination {result.scheduleReportValue} {result.scheduleReportUnit} ({result.scheduledTotalKN} kN).</p>
    </section>}
  </fieldset>;
}
