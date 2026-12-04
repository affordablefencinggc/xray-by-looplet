import { useId } from "react";
import { ScrollableTable } from "../../ScrollableTable.tsx";
import { bindConnectionDemand, evaluateConnectionDemand } from "./connectionDemand.ts";
import { connectionDetailOptions, connectionForceUnits, createEmptyConnectionDemandForm, createEmptyConnectionForce, type ConnectionDemandForm } from "./connectionDemandForm.ts";
import type { StructuralForm } from "./structuralForm.ts";
import { STRUCTURAL_ESTIMATE_LABEL } from "./structuralPolicy.ts";

type Props = {
  value: ConnectionDemandForm; onChange: (value: ConnectionDemandForm) => void; disabled?: boolean;
  structuralForm: StructuralForm; projectId?: string;
};
export function StructuralConnectionDemandPanel({ value, onChange, disabled = false, structuralForm, projectId }: Props) {
  const prefix = useId(), context = { projectId, structuralForm };
  const result = value.calculated ? evaluateConnectionDemand(value, context) : null;
  const change = (patch: Partial<ConnectionDemandForm>) => onChange({ ...value, ...patch, calculated: false });
  const field = (key: string, label: string, current: string, set: (text: string) => void, numeric = false) =>
    <label htmlFor={`${prefix}-${key}`}>{label}
      <input id={`${prefix}-${key}`} maxLength={numeric ? 80 : 1000} inputMode={numeric ? "decimal" : "text"}
        value={current} onChange={event => set(event.target.value)} />
    </label>;
  const selectRecord = (label: string, key: "memberId" | "caseId", ids: string[]) => {
    const options = [...new Set(ids.map(id => id.trim()).filter(Boolean))];
    return <label htmlFor={`${prefix}-${key}`}>{label}
      <select id={`${prefix}-${key}`} value={value[key]} onChange={event => change({ [key]: event.target.value })}>
        <option value="">Select from the worksheet</option>
        {value[key] && !options.includes(value[key]) && <option value={value[key]}>{value[key]} (missing from worksheet)</option>}
        {options.map(id => <option value={id} key={id}>{id}</option>)}
      </select>
    </label>;
  };
  const bind = () => {
    const attempt = bindConnectionDemand(value, context);
    onChange(attempt.ok ? attempt.value : { ...value, calculated: true });
  };
  const removeForce = (index: number) => {
    if (Object.values(value.forces[index]).some(text => text.trim()) && !window.confirm(`Remove force ${index + 1} and its source reference?`)) return;
    change({ forces: value.forces.filter((_, i) => index !== i) });
  };

  return <section className="industry-form" aria-label="Connection forces" data-structural-connection-demand>
    <h3>Connection forces</h3>
    <p className="industry-note">{STRUCTURAL_ESTIMATE_LABEL}. Link supplied forces to a member and load case on this project's checked structural worksheet. Each force comes from its own cited record.</p>
    <fieldset disabled={disabled}>
      <legend>Connection and reviewed inputs</legend>
      <div className="industry-fields">
        <label htmlFor={`${prefix}-kind`}>Detail type
          <select id={`${prefix}-kind`} value={value.detailKind} onChange={event => change({ detailKind: event.target.value })}>
            <option value="">Select detail type</option>
            {connectionDetailOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        {field("detail", "Detail identifier", value.detailId, text => change({ detailId: text }))}
        {selectRecord("Member", "memberId", structuralForm.members.map(member => member.memberId))}
        {selectRecord("Load case", "caseId", structuralForm.loadCases.map(load => load.caseId))}
      </div>
      {field("direction", "Direction and sign convention", value.directionBasis, text => change({ directionBasis: text }))}
      {value.forces.map((force, index) => {
        const id = index + 1;
        const edit = (key: keyof typeof force, text: string) => change({ forces: value.forces.map((entry, i) => i === index ? { ...entry, [key]: text } : entry) });
        return <fieldset key={index}>
          <legend>Force {id}</legend>
          <div className="industry-fields">
            {field(`f-${id}`, `Force ${id} component`, force.component, text => edit("component", text))}
            {field(`v-${id}`, `Force ${id} signed value`, force.value, text => edit("value", text), true)}
            <label htmlFor={`${prefix}-u-${id}`}>Force {id} unit
              <select id={`${prefix}-u-${id}`} value={force.unit} onChange={event => edit("unit", event.target.value)}>
                <option value="">Select force unit</option>
                {connectionForceUnits.map(unit => <option value={unit} key={unit}>{unit}</option>)}
              </select>
            </label>
            {field(`s-${id}`, `Force ${id} source reference`, force.sourceReference, text => edit("sourceReference", text))}
            {field(`rev-${id}`, `Force ${id} source revision or date`, force.sourceRevision, text => edit("sourceRevision", text))}
          </div>
          {value.forces.length > 1 && <button type="button" onClick={() => removeForce(index)}>Remove force {id}</button>}
        </fieldset>;
      })}
      <div className="industry-actions">
        <button type="button" disabled={value.forces.length >= 12} onClick={() => change({ forces: [...value.forces, createEmptyConnectionForce()] })}>Add force component</button>
        <button type="button" data-connection-bind onClick={bind}>Bind to reviewed schedule</button>
        {value.binding && <button type="button" onClick={() => {
          if (window.confirm("Clear the entered connection forces and their link to start a new record?")) onChange(createEmptyConnectionDemandForm());
        }}>Start new record</button>}
      </div>
    </fieldset>
    {result && !result.ok && <p className="industry-error" role="alert" data-connection-error>{result.error}</p>}
    {result?.ok && <section className="industry-result" aria-label="Bound connection forces" data-connection-result>
      <h4>Bound forces for {result.detailId}</h4>
      <p>Member {result.member.memberId}, section {result.member.sectionId}, length {result.member.length.value} m from {result.member.length.sourceReference}.</p>
      <p>Load case {result.loadCase.caseId} ({result.loadCase.description}) from {result.loadCase.sourceReference}. {result.loadCase.magnitude.trim()
        ? `Case magnitude ${result.loadCase.magnitude} ${result.loadCase.unit}.`
        : `Case inputs ${result.loadCase.massKg} kg and ${result.loadCase.gravityMPerS2} m/s², with the case expressed in kN.`}</p>
      <p>{result.directionBasis}</p>
      <ScrollableTable wrapClass="industry-table-wrap" hintClass="industry-scroll-hint" label="Supplied connection force components"><table>
        <caption>Signed forces from the cited demand records</caption>
        <thead><tr><th>Component</th><th>Force</th><th>Source</th><th>Revision or date</th></tr></thead>
        <tbody>{result.forces.map(force => <tr key={force.component}><th scope="row">{force.component}</th><td>{force.value} {force.unit}</td>
          <td>{force.sourceReference}</td><td>{force.sourceRevision}</td></tr>)}</tbody>
      </table></ScrollableTable>
      <p className="industry-note">Worksheet reviewed by {result.review.reviewer} on {result.review.reviewedAt} (typed record). Project {result.projectId}, worksheet fingerprint {result.review.fingerprint}.</p>
    </section>}
  </section>;
}
