import { useEffect, useState } from "react";
import { STRUCTURAL_ESTIMATE_LABEL } from "./structuralPolicy.ts";
import {
  createEmptyRetainingStage, evaluateRetainingStages, MAX_RETAINING_STAGES, retainingPhysicalUnits,
  retainingUnitSystems, waterSides, type RetainingStage, type RetainingStagesForm, type StageWaterReading,
} from "./retainingStages.ts";

type Props = { value: RetainingStagesForm; onChange: (value: RetainingStagesForm) => void; disabled?: boolean };
const sideLabels = { retained: "Retained side", excavation: "Excavation side" };
const linkFields = ["stageId", "stageRevision", "datum", "datumRevision", "units"] as const;
const display = (n: number) => Number(n.toPrecision(9)).toString();

function field(label: string, value: string, change: (value: string) => void, numeric = false) {
  return <label>{label}<input value={value} maxLength={numeric ? 40 : 1000} inputMode={numeric ? "decimal" : "text"}
    onChange={event => change(event.target.value)} /></label>;
}

function units(label: string, selected: StageWaterReading["units"], change: (unit: StageWaterReading["units"]) => void) {
  return <label>{label}<select value={selected} onChange={event => change(event.target.value as StageWaterReading["units"])}>
    <option value="">Choose</option>
    {retainingUnitSystems.map(unit => <option key={unit} value={unit}>{unit} ({retainingPhysicalUnits[unit].elevation}, {retainingPhysicalUnits[unit].unitWeight}, {retainingPhysicalUnits[unit].pressure})</option>)}
  </select></label>;
}

function hasInputs(stage: RetainingStage) {
  const { retained, excavation, ...fields } = stage;
  return [...Object.values(fields), ...Object.values(retained), ...Object.values(excavation)].some(value => value.trim() !== "");
}

export function RetainingStagesPanel({ value, onChange, disabled }: Props) {
  const [removal, setRemoval] = useState<{ form: RetainingStagesForm; index: number } | null>(null);
  useEffect(() => setRemoval(null), [value, disabled]);
  const edit = (stages: RetainingStage[]) => { setRemoval(null); onChange({ stages, calculated: false }); };
  const editStage = (index: number, patch: Partial<RetainingStage>) =>
    edit(value.stages.map((stage, i) => i === index ? { ...stage, ...patch } : stage));
  const remove = (index: number) => edit(value.stages.filter((_, i) => index !== i));
  const result = value.calculated ? evaluateRetainingStages(value) : null;

  return <fieldset disabled={disabled} data-retaining-stages="true">
    <legend>Staged groundwater pressure</legend>
    <p className="industry-note">{STRUCTURAL_ESTIMATE_LABEL}. Compare hydrostatic gauge pressure at one point on both sides of a retaining structure. Each observation must use the declared stage, datum and units. Soil loads, seepage, total force and excavation stability require separate analysis.</p>
    {value.stages.map((stage, index) => {
      const set = (patch: Partial<RetainingStage>) => editStage(index, patch);
      return <fieldset key={index}>
        <legend>Groundwater stage {index + 1}</legend>
        <div className="industry-fields">
          {field("Stage ID", stage.stageId, stageId => set({ stageId }))}
          {field("Stage revision", stage.stageRevision, stageRevision => set({ stageRevision }))}
          {field("Stage source", stage.stageSource, stageSource => set({ stageSource }))}
          {units("Stage unit system", stage.units, next => set({ units: next }))}
          {field("Elevation datum", stage.datum, datum => set({ datum }))}
          {field("Datum revision", stage.datumRevision, datumRevision => set({ datumRevision }))}
          {field("Datum source", stage.datumSource, datumSource => set({ datumSource }))}
          {field("Reference point ID", stage.pointId, pointId => set({ pointId }))}
          {field("Reference point elevation", stage.pointElevation, pointElevation => set({ pointElevation }), true)}
          {field("Point elevation source", stage.pointSource, pointSource => set({ pointSource }))}
          {field("Point elevation revision", stage.pointRevision, pointRevision => set({ pointRevision }))}
        </div>
        {waterSides.map(side => {
          const reading = stage[side];
          const revise = (patch: Partial<StageWaterReading>) => set({ [side]: { ...reading, ...patch } });
          const canLink = linkFields.every(key => stage[key].trim() && !reading[key].trim());
          return <fieldset key={side}>
            <legend>{sideLabels[side]} water observation</legend>
            <div className="industry-fields">
              {field("Observed water elevation", reading.waterElevation, waterElevation => revise({ waterElevation }), true)}
              {field("Water observation source", reading.waterSource, waterSource => revise({ waterSource }))}
              {field("Water observation revision", reading.waterRevision, waterRevision => revise({ waterRevision }))}
              {field("Water unit weight", reading.unitWeight, unitWeight => revise({ unitWeight }), true)}
              {field("Unit weight source", reading.weightSource, weightSource => revise({ weightSource }))}
              {field("Unit weight revision", reading.weightRevision, weightRevision => revise({ weightRevision }))}
            </div>
            <details>
              <summary>Observation stage, datum and units</summary>
              {canLink && <button type="button" onClick={() => revise({
                stageId: stage.stageId, stageRevision: stage.stageRevision, datum: stage.datum, datumRevision: stage.datumRevision, units: stage.units,
              })}>Use declared stage, datum and units for this observation</button>}
              <div className="industry-fields">
                {field("Observation stage ID", reading.stageId, stageId => revise({ stageId }))}
                {field("Observation stage revision", reading.stageRevision, stageRevision => revise({ stageRevision }))}
                {field("Observation datum", reading.datum, datum => revise({ datum }))}
                {field("Observation datum revision", reading.datumRevision, datumRevision => revise({ datumRevision }))}
                {units("Observation unit system", reading.units, next => revise({ units: next }))}
              </div>
            </details>
          </fieldset>;
        })}
        {removal?.form === value && removal.index === index && !disabled
          ? <div className="industry-actions" role="group" aria-label="Confirm removal of groundwater stage">
            <span>Remove {stage.stageId.trim() || "groundwater stage " + (index + 1)} and both observations?</span>
            <button type="button" onClick={() => remove(index)}>Confirm stage removal</button>
            <button type="button" onClick={() => setRemoval(null)}>Keep stage</button>
          </div>
          : <button type="button" onClick={() => {
            if (hasInputs(stage)) setRemoval({ form: value, index });
            else remove(index);
          }}>Remove groundwater stage {index + 1}</button>}
      </fieldset>;
    })}
    <div className="industry-actions">
      <button type="button" disabled={value.stages.length >= MAX_RETAINING_STAGES}
        onClick={() => edit([...value.stages, createEmptyRetainingStage()])}>Add groundwater stage</button>
      <button type="button" onClick={() => onChange({ ...value, calculated: true })}>Calculate staged pressures</button>
    </div>
    {result?.status === "needs-input" && <ul className="industry-error" role="alert">
      {result.issues.map((issue, index) => <li key={index}>{issue}</li>)}
    </ul>}
    {result?.status === "draft-unverified" && <section className="industry-result" aria-label="Staged groundwater results" aria-live="polite">
      {result.stages.map((stage, index) => <article key={index} data-retaining-stage-result="true">
        <h4>{stage.stageId} · revision {stage.stageRevision} · {stage.pointId}</h4>
        <p>Stage source · {stage.stageSource}. Datum · {stage.datum}, revision {stage.datumRevision}, {stage.datumSource}.</p>
        <p>Point elevation · {stage.pointElevation} {stage.physicalUnits.elevation}, {stage.pointSource}, revision {stage.pointRevision}.</p>
        {waterSides.map(side => {
          const reading = stage[side];
          return <p key={side}>
            <strong>{sideLabels[side]}</strong> · water elevation {reading.waterElevation} {stage.physicalUnits.elevation}, {reading.waterSource}, revision {reading.waterRevision}.
            {" "}Water unit weight {reading.unitWeight} {stage.physicalUnits.unitWeight}, {reading.weightSource}, revision {reading.weightRevision}.
            {" "}Head {display(reading.head)} {stage.physicalUnits.elevation} × unit weight = {display(reading.pressure)} {stage.physicalUnits.pressure}.
          </p>;
        })}
        <p><strong>Retained minus excavation</strong> · {display(stage.retained.pressure)} − {display(stage.excavation.pressure)} ≈ {display(stage.differential)} {stage.physicalUnits.pressure}.
          {" "}{stage.higherSide === "equal" ? "Equal point pressures." : sideLabels[stage.higherSide === "retained" ? "retained" : "excavation"] + " has the higher point pressure."}</p>
      </article>)}
    </section>}
  </fieldset>;
}
