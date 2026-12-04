import { useId } from "react";
import { ScrollableTable } from "../../ScrollableTable.tsx";
import { createEmptyModalFloor, evaluateModalStudy, MODAL_SPECTRUM_MAX_CHARS, type ModalStudyForm } from "./modalStudy.ts";
import { STRUCTURAL_ESTIMATE_LABEL } from "./structuralPolicy.ts";
import { checkModalAssetScope, structuralAssetOptions } from "./structuralSolverScope.ts";

type Props = { value: ModalStudyForm; onChange: (value: ModalStudyForm) => void; disabled?: boolean };
const show = (value: number) => Number(value.toPrecision(7)).toString();

export function StructuralModalStudyPanel({ value, onChange, disabled = false }: Props) {
  const prefix = useId();
  const scope = checkModalAssetScope(value.assetType);
  const result = value.calculated ? evaluateModalStudy(value) : null;
  const change = (patch: Partial<ModalStudyForm>) => onChange({ ...value, ...patch, calculated: false });
  const removeSecondFloor = () => {
    const populated = Object.values(value.floors[1]).some(text => text.trim());
    if (populated && !window.confirm("Remove floor 2 and its entered mass, stiffness and sources?")) return;
    change({ floors: value.floors.slice(0, 1) });
  };
  const field = (key: string, label: string, current: string, set: (text: string) => void, numeric = false) =>
    <label htmlFor={`${prefix}-${key}`}>{label}
      <input id={`${prefix}-${key}`} value={current} inputMode={numeric ? "decimal" : "text"}
        maxLength={numeric ? 80 : 1000} onChange={event => set(event.target.value)} />
    </label>;

  return <section className="industry-form" aria-label="Modal study" data-structural-modal-study>
    <h3>Modal study</h3>
    <p className="industry-note">{STRUCTURAL_ESTIMATE_LABEL}. One horizontal displacement per floor, a fixed base and linear storey springs.</p>
    <fieldset disabled={disabled}>
      <legend>Model and hazard assumptions</legend>
      <label htmlFor={`${prefix}-asset`}>Asset type
        <select id={`${prefix}-asset`} data-modal-asset value={value.assetType}
          onChange={event => change({ assetType: event.target.value })}>
          <option value="">Select asset type</option>
          {structuralAssetOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      {!scope.supported && value.assetType && !result && <p className="industry-error" role="status" data-modal-error>{scope.reason}</p>}
      {value.floors.map((floor, index) => {
        const number = index + 1;
        const edit = (key: keyof typeof floor, text: string) => change({
          floors: value.floors.map((entry, i) => i === index ? { ...entry, [key]: text } : entry),
        });
        return <fieldset key={index}>
          <legend>Floor {number}{number === 1 ? " above the base" : " above floor 1"}</legend>
          <div className="industry-fields">
            {field(`m${number}`, `Floor ${number} mass (kg)`, floor.massKg, text => edit("massKg", text), true)}
            {field(`mr${number}`, `Floor ${number} mass source`, floor.massSource, text => edit("massSource", text))}
            {field(`k${number}`, `Storey ${number} stiffness (kN/m)`, floor.stiffnessKnPerM, text => edit("stiffnessKnPerM", text), true)}
            {field(`kr${number}`, `Storey ${number} stiffness source`, floor.stiffnessSource, text => edit("stiffnessSource", text))}
          </div>
        </fieldset>;
      })}
      <div className="industry-actions">
        {value.floors.length === 1
          ? <button type="button" onClick={() => change({ floors: [...value.floors, createEmptyModalFloor()] })}>Add second floor</button>
          : <button type="button" onClick={removeSecondFloor}>Remove second floor</button>}
      </div>
      <div className="industry-fields">
        {field("damping", "Damping (% of critical)", value.dampingPercent, text => change({ dampingPercent: text }), true)}
        {field("damping-ref", "Damping source", value.dampingSource, text => change({ dampingSource: text }))}
        {field("hazard", "Hazard assumptions", value.hazardAssumptions, text => change({ hazardAssumptions: text }))}
        {field("hazard-ref", "Hazard source", value.hazardSource, text => change({ hazardSource: text }))}
      </div>
      <details>
        <summary>Supplied acceleration spectrum (optional)</summary>
        <p className="industry-note">Use a spectrum supplied for this hazard and study damping. Enter increasing periods in seconds and ordinates in m/s². The lookup interpolates between points.</p>
        <label htmlFor={`${prefix}-table`}>Spectrum CSV
          <textarea id={`${prefix}-table`} rows={4} maxLength={MODAL_SPECTRUM_MAX_CHARS} value={value.spectrumCsv}
            placeholder="period_s,acceleration_m_s2" onChange={event => change({ spectrumCsv: event.target.value })} />
        </label>
        <div className="industry-fields">
          {field("table-ref", "Spectrum source", value.spectrumSource, text => change({ spectrumSource: text }))}
          {field("table-edition", "Spectrum edition", value.spectrumEdition, text => change({ spectrumEdition: text }))}
          {field("table-damping", "Spectrum damping (% of critical)", value.spectrumDampingPercent, text => change({ spectrumDampingPercent: text }), true)}
        </div>
      </details>
      <div className="industry-actions"><button type="button" data-modal-calculate onClick={() => onChange({ ...value, calculated: true })}>Calculate modes</button></div>
    </fieldset>
    {result && !result.ok && <p className="industry-error" role="alert" data-modal-error>{result.error}</p>}
    {result?.ok && <section className="industry-result" aria-label="Calculated modes" data-modal-result>
      <h4>Calculated modes</h4>
      <p>The study uses {show(result.dampingPercent)}% critical damping from {result.dampingSource}. The hazard assumption is “{result.hazardAssumptions}” from {result.hazardSource}.</p>
      {result.spectrum && <p>{result.spectrum.source} ({result.spectrum.edition}) supplies {result.spectrum.points.length} spectrum points at {show(result.spectrum.dampingPercent)}% critical damping.</p>}
      <ScrollableTable wrapClass="industry-table-wrap" hintClass="industry-scroll-hint" label="Modal properties and relative floor displacements"><table>
        <caption>Natural periods and frequencies with relative floor displacements</caption>
        <thead><tr><th>Mode</th><th>Period (s)</th><th>Natural (Hz)</th><th>Damped (Hz)</th><th>Shape, floor 1 to roof</th><th>Spectrum (m/s²)</th></tr></thead>
        <tbody>{result.modes.map((mode, index) => <tr key={index} data-modal-mode={index + 1}>
          <th scope="row">{index + 1}</th><td>{show(mode.periodS)}</td><td>{show(mode.frequencyHz)}</td><td>{show(mode.dampedFrequencyHz)}</td>
          <td>{mode.shape.map(show).join(", ")}</td><td>{mode.spectralAcceleration !== null ? show(mode.spectralAcceleration)
            : mode.spectrumCoverage === "outside-table" ? "Outside supplied period range" : "No spectrum supplied"}</td>
        </tr>)}</tbody>
      </table></ScrollableTable>
      <p className="industry-note">Each shape starts at floor 1 and is scaled to a largest absolute displacement of 1. Spectrum lookup uses the undamped natural period. Solver {result.solverId}.</p>
    </section>}
  </section>;
}
