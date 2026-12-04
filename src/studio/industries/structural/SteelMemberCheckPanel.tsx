import { useEffect, useState } from "react";
import { STRUCTURAL_ESTIMATE_LABEL } from "./structuralPolicy.ts";
import {
  createEmptySteelCheckRow, evaluateSteelMemberCheck, MAX_STEEL_CHECKS,
  steelActions, steelMemberFamilies, steelUnits, type SteelCheckRow, type SteelMemberCheckForm,
} from "./steelMemberCheck.ts";

type Props = {
  value: SteelMemberCheckForm;
  onChange: (value: SteelMemberCheckForm) => void;
  disabled?: boolean;
};

function textField(label: string, value: string, change: (value: string) => void, numeric = false) {
  return <label>{label}
    <input value={value} inputMode={numeric ? "decimal" : "text"} maxLength={numeric ? 80 : 1000}
      onChange={event => change(event.target.value)} />
  </label>;
}

function selectField<T extends string>(label: string, value: T | "", options: readonly T[], change: (value: T | "") => void) {
  return <label>{label}
    <select value={value} onChange={event => change(event.target.value as T | "")}>
      <option value="">Choose</option>
      {options.map(option => <option key={option}>{option}</option>)}
    </select>
  </label>;
}

export function SteelMemberCheckPanel({ value, onChange, disabled }: Props) {
  const [removal, setRemoval] = useState<{ form: SteelMemberCheckForm; index: number } | null>(null);
  useEffect(() => setRemoval(null), [value, disabled]);
  const edit = (patch: Partial<SteelMemberCheckForm>) => {
    setRemoval(null);
    onChange({ ...value, ...patch, calculated: false });
  };
  const editRow = (index: number, patch: Partial<SteelCheckRow>) =>
    edit({ checks: value.checks.map((row, i) => i === index ? { ...row, ...patch } : row) });
  const removeRow = (index: number) => edit({ checks: value.checks.filter((_, i) => i !== index) });
  const result = value.calculated ? evaluateSteelMemberCheck(value) : null;

  return <fieldset disabled={disabled} data-steel-member-check="true">
    <legend>Steel member utilization</legend>
    <p className="industry-note">{STRUCTURAL_ESTIMATE_LABEL}. Compare demand divided by supplied capacity independently for each action. Supply capacities for the same member, direction and method revision. Combined actions, stability and capacity derivation require separate engineering review.</p>
    <div className="industry-fields">
      {textField("Member ID", value.memberId, memberId => edit({ memberId }))}
      {textField("Section designation", value.section, section => edit({ section }))}
      {selectField("Steel family", value.family, steelMemberFamilies, family => edit({ family }))}
      {textField("Load case or combination", value.loadCase, loadCase => edit({ loadCase }))}
      {textField("Supplied method reference", value.method, method => edit({ method }))}
      {textField("Method revision", value.methodRevision, methodRevision => edit({ methodRevision }))}
    </div>
    {value.checks.map((row, index) => <fieldset key={index}>
      <legend>Steel check {index + 1}</legend>
      <div className="industry-fields">
        {textField("Check name", row.name, name => editRow(index, { name }))}
        {selectField("Action", row.action, steelActions, action => editRow(index, { action }))}
        {textField("Demand magnitude", row.demand, demand => editRow(index, { demand }), true)}
        {selectField("Demand unit", row.demandUnit, steelUnits, demandUnit => editRow(index, { demandUnit }))}
        {textField("Demand source", row.demandSource, demandSource => editRow(index, { demandSource }))}
        {textField("Supplied capacity", row.capacity, capacity => editRow(index, { capacity }), true)}
        {selectField("Capacity unit", row.capacityUnit, steelUnits, capacityUnit => editRow(index, { capacityUnit }))}
        {textField("Capacity source", row.capacitySource, capacitySource => editRow(index, { capacitySource }))}
      </div>
      {removal?.form === value && removal.index === index && !disabled
        ? <div className="industry-actions" role="group" aria-label="Confirm removal of steel check">
          <span>Remove {row.name.trim() || "steel check " + (index + 1)} and its supplied values?</span>
          <button type="button" onClick={() => removeRow(index)}>Confirm removal</button>
          <button type="button" onClick={() => setRemoval(null)}>Keep check</button>
        </div>
        : <button type="button" onClick={() => {
          if (Object.values(row).some(text => text.trim() !== "")) setRemoval({ form: value, index });
          else removeRow(index);
        }}>Remove steel check {index + 1}</button>}
    </fieldset>)}
    <div className="industry-actions">
      <button type="button" disabled={value.checks.length >= MAX_STEEL_CHECKS}
        onClick={() => edit({ checks: [...value.checks, createEmptySteelCheckRow()] })}>Add steel check</button>
      <button type="button" onClick={() => onChange({ ...value, calculated: true })}>Calculate steel utilization</button>
    </div>
    {result?.status === "needs-input" && <ul className="industry-error" role="alert">
      {result.issues.map((issue, index) => <li key={index}>{issue}</li>)}
    </ul>}
    {result?.status === "draft-unverified" && <section className="industry-result" aria-label="Steel utilization result" aria-live="polite">
      <h4>Governing {result.governingChecks.length === 1 ? "check" : "checks"} · {result.governingChecks.join(", ")}</h4>
      <p>{result.memberId} · {result.section} · {result.family} · {result.loadCase} · {result.method}, revision {result.methodRevision}</p>
      <ul>{result.checks.map(row => <li key={row.name}>
        <strong>{row.name}</strong> ({row.action}) · {row.demand} {row.demandUnit} / {row.capacity} {row.capacityUnit} ≈ {Number(row.utilization.toPrecision(8)).toString()} · {row.relation} supplied capacity
        <br />Demand source · {row.demandSource}. Capacity source · {row.capacitySource}.
      </li>)}</ul>
    </section>}
  </fieldset>;
}
