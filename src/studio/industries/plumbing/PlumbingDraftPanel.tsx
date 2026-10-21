import { useId, useState } from "react";
import type { IndustryDraftPanelProps } from "../draftPanel";
import { describeIndustryBinding, evaluateIndustryBinding } from "../sourceBinding.ts";
import { PLUMBING_SCOPE_RULE } from "./plumbingPolicy.ts";
import { PlumbingDraftResult } from "./PlumbingDraftResult.tsx";
import {
  createEmptyPlumbingBindingDraft,
  createEmptyPlumbingCatchment,
  createEmptyPlumbingDrainageRun,
  createEmptyPlumbingFixture,
  createEmptyPlumbingFlowRun,
  createEmptyPlumbingGasAppliance,
  createEmptyPlumbingGasBranch,
  createEmptyPlumbingPipeRun,
  createPlumbingSourceBinding,
  describePlumbingBindingEvidence,
  evaluatePlumbingFormBinding,
  type PlumbingBindingDraft,
  type PlumbingForm,
} from "./plumbingForm.ts";

type OperandForm = { value: string; sourceReference: string };
export function PlumbingDraftPanel({ value, onChange, disabled, source }: IndustryDraftPanelProps<PlumbingForm>) {
  const prefix = useId();
  const [bindingInputs, setBindingInputs] = useState<PlumbingBindingDraft>(createEmptyPlumbingBindingDraft());
  const [bindingError, setBindingError] = useState("");
  const binding = value.binding ?? null;
  const evaluation = evaluateIndustryBinding(binding, source);
  // Judged against the live source on every render, so a worksheet that is left open while the
  // source changes stops showing a current-looking result instead of keeping the one it captured.
  // The calculated flag lives in the form, so any edit clears it and the result disappears.
  const outcome = value.calculated ? evaluatePlumbingFormBinding(value, source) : null;
  const change = (next: PlumbingForm) => { onChange({ ...next, calculated: false }); };
  const result = outcome?.result ?? null;

  const operandFields = (id: string, label: string, operand: OperandForm, onChange: (next: OperandForm) => void) => (
    <div className="industry-fields" key={id}>
      <label htmlFor={`${prefix}-${id}-value`}>{label}<input id={`${prefix}-${id}-value`} inputMode="decimal" value={operand.value} onChange={event => onChange({ ...operand, value: event.target.value })} /></label>
      <label htmlFor={`${prefix}-${id}-ref`}>{label} source reference<input id={`${prefix}-${id}-ref`} value={operand.sourceReference} onChange={event => onChange({ ...operand, sourceReference: event.target.value })} /></label>
    </div>
  );

  const bind = () => {
    try {
      const next = createPlumbingSourceBinding(source, bindingInputs, new Date().toISOString());
      setBindingError("");
      change({ ...value, binding: next });
    } catch (error) { setBindingError(error instanceof Error ? error.message : "The source binding could not be recorded."); }
  };
  const sourceUnavailable = source.sourceRevision === null;

  return <form className="industry-form" onSubmit={event => {
    event.preventDefault();
    if (disabled) return;
    onChange({ ...value, calculated: true });
  }}>
    <p className="industry-note">Plumbing and drainage draft. Enter each measured value with the reference it came from. Nothing here sizes a pipe, selects a material or certifies a fall.</p>
    <p className="industry-note">{PLUMBING_SCOPE_RULE}</p>

    <fieldset disabled={disabled}>
      <legend>Pipe schedule and material takeoff</legend>
      <p className="industry-note">Purchased length rounds up to a whole metre. A blank fitting count or insulation length is left unknown, never counted as zero.</p>
      {value.pipeRuns.map((run, index) => {
        const fittings = run.fittings ?? { value: "", sourceReference: "" };
        const insulation = run.insulationLengthM ?? { value: "", sourceReference: "" };
        return <fieldset key={index}>
          <legend>Pipe run {index + 1}</legend>
          <div className="industry-fields">
            <label htmlFor={`${prefix}-pipe-${index}-id`}>Run id<input id={`${prefix}-pipe-${index}-id`} value={run.id} onChange={event => change({ ...value, pipeRuns: value.pipeRuns.map((entry, i) => i === index ? { ...entry, id: event.target.value } : entry) })} /></label>
            <label htmlFor={`${prefix}-pipe-${index}-material`}>Material<input id={`${prefix}-pipe-${index}-material`} value={run.material} onChange={event => change({ ...value, pipeRuns: value.pipeRuns.map((entry, i) => i === index ? { ...entry, material: event.target.value } : entry) })} /></label>
          </div>
          {operandFields(`pipe-${index}-diameter`, "Nominal diameter (mm)", run.nominalDiameterMm, next => change({ ...value, pipeRuns: value.pipeRuns.map((entry, i) => i === index ? { ...entry, nominalDiameterMm: next } : entry) }))}
          {operandFields(`pipe-${index}-length`, "Length (m)", run.lengthM, next => change({ ...value, pipeRuns: value.pipeRuns.map((entry, i) => i === index ? { ...entry, lengthM: next } : entry) }))}
          {operandFields(`pipe-${index}-fittings`, "Fitting count", fittings, next => change({ ...value, pipeRuns: value.pipeRuns.map((entry, i) => i === index ? { ...entry, fittings: next } : entry) }))}
          {operandFields(`pipe-${index}-insulation`, "Insulation length (m)", insulation, next => change({ ...value, pipeRuns: value.pipeRuns.map((entry, i) => i === index ? { ...entry, insulationLengthM: next } : entry) }))}
          <button type="button" onClick={() => change({ ...value, pipeRuns: value.pipeRuns.filter((_, i) => i !== index) })}>Remove pipe run {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.pipeRuns.length >= 100} onClick={() => change({ ...value, pipeRuns: [...value.pipeRuns, createEmptyPlumbingPipeRun()] })}>Add pipe run</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Fixture demand</legend>
      <p className="industry-note">Loading units and the simultaneous-demand factor are yours to supply and cite. A branch with any fixture missing its factor reports no demand at all.</p>
      {value.fixtures.map((fixture, index) => {
        const factor = fixture.demandFactor ?? { value: "", sourceReference: "" };
        return <fieldset key={index}>
          <legend>Fixture {index + 1}</legend>
          <div className="industry-fields">
            <label htmlFor={`${prefix}-fixture-${index}-id`}>Fixture id<input id={`${prefix}-fixture-${index}-id`} value={fixture.id} onChange={event => change({ ...value, fixtures: value.fixtures.map((entry, i) => i === index ? { ...entry, id: event.target.value } : entry) })} /></label>
            <label htmlFor={`${prefix}-fixture-${index}-branch`}>Branch<input id={`${prefix}-fixture-${index}-branch`} value={fixture.branchId} onChange={event => change({ ...value, fixtures: value.fixtures.map((entry, i) => i === index ? { ...entry, branchId: event.target.value } : entry) })} /></label>
            <label htmlFor={`${prefix}-fixture-${index}-riser`}>Riser<input id={`${prefix}-fixture-${index}-riser`} value={fixture.riserId} onChange={event => change({ ...value, fixtures: value.fixtures.map((entry, i) => i === index ? { ...entry, riserId: event.target.value } : entry) })} /></label>
          </div>
          {operandFields(`fixture-${index}-units`, "Loading units", fixture.loadingUnits, next => change({ ...value, fixtures: value.fixtures.map((entry, i) => i === index ? { ...entry, loadingUnits: next } : entry) }))}
          {operandFields(`fixture-${index}-factor`, "Simultaneous-demand factor", factor, next => change({ ...value, fixtures: value.fixtures.map((entry, i) => i === index ? { ...entry, demandFactor: next } : entry) }))}
          <button type="button" onClick={() => change({ ...value, fixtures: value.fixtures.filter((_, i) => i !== index) })}>Remove fixture {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.fixtures.length >= 200} onClick={() => change({ ...value, fixtures: [...value.fixtures, createEmptyPlumbingFixture()] })}>Add fixture</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Velocity and pressure-loss check</legend>
      <p className="industry-note">The loss per metre is a value you read from a table and cite. There is no friction factor and no default limit here.</p>
      {value.flowRuns.map((run, index) => {
        const fittings = run.fittingEquivalentLengthM ?? { value: "", sourceReference: "" };
        const limit = run.maxPressureLossKpa ?? { value: "", sourceReference: "" };
        return <fieldset key={index}>
          <legend>Flow run {index + 1}</legend>
          <div className="industry-fields">
            <label htmlFor={`${prefix}-flow-${index}-id`}>Run id<input id={`${prefix}-flow-${index}-id`} value={run.id} onChange={event => change({ ...value, flowRuns: value.flowRuns.map((entry, i) => i === index ? { ...entry, id: event.target.value } : entry) })} /></label>
          </div>
          {operandFields(`flow-${index}-flow`, "Flow (L/s)", run.flowLps, next => change({ ...value, flowRuns: value.flowRuns.map((entry, i) => i === index ? { ...entry, flowLps: next } : entry) }))}
          {operandFields(`flow-${index}-diameter`, "Internal diameter (mm)", run.internalDiameterMm, next => change({ ...value, flowRuns: value.flowRuns.map((entry, i) => i === index ? { ...entry, internalDiameterMm: next } : entry) }))}
          {operandFields(`flow-${index}-length`, "Length (m)", run.lengthM, next => change({ ...value, flowRuns: value.flowRuns.map((entry, i) => i === index ? { ...entry, lengthM: next } : entry) }))}
          {operandFields(`flow-${index}-loss`, "Pressure loss per metre (kPa/m)", run.lossPerMetreKpa, next => change({ ...value, flowRuns: value.flowRuns.map((entry, i) => i === index ? { ...entry, lossPerMetreKpa: next } : entry) }))}
          {operandFields(`flow-${index}-velocity`, "Maximum velocity (m/s)", run.maxVelocityMs, next => change({ ...value, flowRuns: value.flowRuns.map((entry, i) => i === index ? { ...entry, maxVelocityMs: next } : entry) }))}
          {operandFields(`flow-${index}-fittings`, "Fitting equivalent length (m)", fittings, next => change({ ...value, flowRuns: value.flowRuns.map((entry, i) => i === index ? { ...entry, fittingEquivalentLengthM: next } : entry) }))}
          {operandFields(`flow-${index}-losslimit`, "Maximum pressure loss (kPa)", limit, next => change({ ...value, flowRuns: value.flowRuns.map((entry, i) => i === index ? { ...entry, maxPressureLossKpa: next } : entry) }))}
          <button type="button" onClick={() => change({ ...value, flowRuns: value.flowRuns.filter((_, i) => i !== index) })}>Remove flow run {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.flowRuns.length >= 100} onClick={() => change({ ...value, flowRuns: [...value.flowRuns, createEmptyPlumbingFlowRun()] })}>Add flow run</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Drainage falls and levels</legend>
      <p className="industry-note">Invert levels are heights above the project datum. The gradient is reported as 1 in N against the minimum you supply.</p>
      {value.drainageRuns.map((run, index) => (
        <fieldset key={index}>
          <legend>Drainage run {index + 1}</legend>
          <div className="industry-fields">
            <label htmlFor={`${prefix}-drain-${index}-id`}>Run id<input id={`${prefix}-drain-${index}-id`} value={run.id} onChange={event => change({ ...value, drainageRuns: value.drainageRuns.map((entry, i) => i === index ? { ...entry, id: event.target.value } : entry) })} /></label>
            <label htmlFor={`${prefix}-drain-${index}-upstream`}>Upstream run id (optional)<input id={`${prefix}-drain-${index}-upstream`} value={run.upstreamRunId} onChange={event => change({ ...value, drainageRuns: value.drainageRuns.map((entry, i) => i === index ? { ...entry, upstreamRunId: event.target.value } : entry) })} /></label>
          </div>
          {operandFields(`drain-${index}-up`, "Upstream invert (m)", run.upstreamInvertM, next => change({ ...value, drainageRuns: value.drainageRuns.map((entry, i) => i === index ? { ...entry, upstreamInvertM: next } : entry) }))}
          {operandFields(`drain-${index}-down`, "Downstream invert (m)", run.downstreamInvertM, next => change({ ...value, drainageRuns: value.drainageRuns.map((entry, i) => i === index ? { ...entry, downstreamInvertM: next } : entry) }))}
          {operandFields(`drain-${index}-length`, "Length (m)", run.lengthM, next => change({ ...value, drainageRuns: value.drainageRuns.map((entry, i) => i === index ? { ...entry, lengthM: next } : entry) }))}
          {operandFields(`drain-${index}-gradient`, "Minimum gradient (1 in N)", run.minimumGradientOneIn, next => change({ ...value, drainageRuns: value.drainageRuns.map((entry, i) => i === index ? { ...entry, minimumGradientOneIn: next } : entry) }))}
          <button type="button" onClick={() => change({ ...value, drainageRuns: value.drainageRuns.filter((_, i) => i !== index) })}>Remove drainage run {index + 1}</button>
        </fieldset>
      ))}
      <div className="industry-actions"><button type="button" disabled={value.drainageRuns.length >= 100} onClick={() => change({ ...value, drainageRuns: [...value.drainageRuns, createEmptyPlumbingDrainageRun()] })}>Add drainage run</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Roof catchment and stormwater</legend>
      <p className="industry-note">The design rainfall intensity is yours. No return period, ARI or design storm is selected here, so the same catchment gives a different answer until you state the storm.</p>
      {operandFields("rainfall", "Design rainfall intensity (mm/h)", value.rainfallIntensityMmPerHour, next => change({ ...value, rainfallIntensityMmPerHour: next }))}
      {value.catchments.map((catchment, index) => (
        <fieldset key={index}>
          <legend>Catchment {index + 1}</legend>
          <div className="industry-fields">
            <label htmlFor={`${prefix}-catchment-${index}-id`}>Catchment id<input id={`${prefix}-catchment-${index}-id`} value={catchment.id} onChange={event => change({ ...value, catchments: value.catchments.map((entry, i) => i === index ? { ...entry, id: event.target.value } : entry) })} /></label>
            <label htmlFor={`${prefix}-catchment-${index}-outlet`}>Outlet id (optional)<input id={`${prefix}-catchment-${index}-outlet`} value={catchment.outletId} onChange={event => change({ ...value, catchments: value.catchments.map((entry, i) => i === index ? { ...entry, outletId: event.target.value } : entry) })} /></label>
          </div>
          {operandFields(`catchment-${index}-area`, "Roof area (m2)", catchment.areaM2, next => change({ ...value, catchments: value.catchments.map((entry, i) => i === index ? { ...entry, areaM2: next } : entry) }))}
          <button type="button" onClick={() => change({ ...value, catchments: value.catchments.filter((_, i) => i !== index) })}>Remove catchment {index + 1}</button>
        </fieldset>
      ))}
      <div className="industry-actions"><button type="button" disabled={value.catchments.length >= 100} onClick={() => change({ ...value, catchments: [...value.catchments, createEmptyPlumbingCatchment()] })}>Add catchment</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Gas service</legend>
      <p className="industry-note">Every design condition is yours: density, calorific value, supply pressure and reference temperature. The gas type declared at an appliance is compared with the gas type declared at the service.</p>
      <div className="industry-fields">
        <label htmlFor={`${prefix}-gas-type`}>Service gas type<input id={`${prefix}-gas-type`} value={value.gasService.gasType} onChange={event => change({ ...value, gasService: { ...value.gasService, gasType: event.target.value } })} /></label>
      </div>
      {operandFields("gas-pressure", "Supply pressure (kPa)", value.gasService.supplyPressureKpa, next => change({ ...value, gasService: { ...value.gasService, supplyPressureKpa: next } }))}
      {operandFields("gas-density", "Gas density (kg/m3)", value.gasService.gasDensityKgM3, next => change({ ...value, gasService: { ...value.gasService, gasDensityKgM3: next } }))}
      {operandFields("gas-calorific", "Reference calorific value (MJ/kg)", value.gasService.referenceCalorificValueMjKg, next => change({ ...value, gasService: { ...value.gasService, referenceCalorificValueMjKg: next } }))}
      {operandFields("gas-temperature", "Reference temperature (C)", value.gasService.referenceTemperatureC, next => change({ ...value, gasService: { ...value.gasService, referenceTemperatureC: next } }))}
      {operandFields("gas-capacity", "Declared service capacity (kW)", value.gasService.declaredCapacityKw ?? { value: "", sourceReference: "" }, next => change({ ...value, gasService: { ...value.gasService, declaredCapacityKw: next } }))}
      {value.gasBranches.map((branch, index) => {
        const fittings = branch.fittingEquivalentLengthM ?? { value: "", sourceReference: "" };
        return <fieldset key={index}>
          <legend>Gas branch {index + 1}</legend>
          <div className="industry-fields">
            <label htmlFor={`${prefix}-gas-branch-${index}-id`}>Branch id<input id={`${prefix}-gas-branch-${index}-id`} value={branch.branchId} onChange={event => change({ ...value, gasBranches: value.gasBranches.map((entry, i) => i === index ? { ...entry, branchId: event.target.value } : entry) })} /></label>
          </div>
          {operandFields(`gas-branch-${index}-diameter`, "Nominal diameter (mm)", branch.nominalDiameterMm, next => change({ ...value, gasBranches: value.gasBranches.map((entry, i) => i === index ? { ...entry, nominalDiameterMm: next } : entry) }))}
          {operandFields(`gas-branch-${index}-length`, "Length (m)", branch.lengthM, next => change({ ...value, gasBranches: value.gasBranches.map((entry, i) => i === index ? { ...entry, lengthM: next } : entry) }))}
          {operandFields(`gas-branch-${index}-loss`, "Pressure drop per metre (kPa/m)", branch.pressureDropPerMetreKpa, next => change({ ...value, gasBranches: value.gasBranches.map((entry, i) => i === index ? { ...entry, pressureDropPerMetreKpa: next } : entry) }))}
          {operandFields(`gas-branch-${index}-velocity`, "Maximum velocity (m/s)", branch.maxVelocityMs, next => change({ ...value, gasBranches: value.gasBranches.map((entry, i) => i === index ? { ...entry, maxVelocityMs: next } : entry) }))}
          {operandFields(`gas-branch-${index}-fittings`, "Fitting equivalent length (m)", fittings, next => change({ ...value, gasBranches: value.gasBranches.map((entry, i) => i === index ? { ...entry, fittingEquivalentLengthM: next } : entry) }))}
          <button type="button" onClick={() => change({ ...value, gasBranches: value.gasBranches.filter((_, i) => i !== index) })}>Remove gas branch {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.gasBranches.length >= 100} onClick={() => change({ ...value, gasBranches: [...value.gasBranches, createEmptyPlumbingGasBranch()] })}>Add gas branch</button></div>
      {value.gasAppliances.map((appliance, index) => (
        <fieldset key={index}>
          <legend>Gas appliance {index + 1}</legend>
          <div className="industry-fields">
            <label htmlFor={`${prefix}-gas-appliance-${index}-id`}>Appliance id<input id={`${prefix}-gas-appliance-${index}-id`} value={appliance.applianceId} onChange={event => change({ ...value, gasAppliances: value.gasAppliances.map((entry, i) => i === index ? { ...entry, applianceId: event.target.value } : entry) })} /></label>
            <label htmlFor={`${prefix}-gas-appliance-${index}-branch`}>Branch id<input id={`${prefix}-gas-appliance-${index}-branch`} value={appliance.branchId} onChange={event => change({ ...value, gasAppliances: value.gasAppliances.map((entry, i) => i === index ? { ...entry, branchId: event.target.value } : entry) })} /></label>
            <label htmlFor={`${prefix}-gas-appliance-${index}-type`}>Appliance gas type<input id={`${prefix}-gas-appliance-${index}-type`} value={appliance.gasType} onChange={event => change({ ...value, gasAppliances: value.gasAppliances.map((entry, i) => i === index ? { ...entry, gasType: event.target.value } : entry) })} /></label>
          </div>
          {operandFields(`gas-appliance-${index}-rating`, "Rated input (kW)", appliance.ratedInputKw, next => change({ ...value, gasAppliances: value.gasAppliances.map((entry, i) => i === index ? { ...entry, ratedInputKw: next } : entry) }))}
          {operandFields(`gas-appliance-${index}-pressure`, "Minimum supply pressure (kPa)", appliance.minimumSupplyPressureKpa, next => change({ ...value, gasAppliances: value.gasAppliances.map((entry, i) => i === index ? { ...entry, minimumSupplyPressureKpa: next } : entry) }))}
          <button type="button" onClick={() => change({ ...value, gasAppliances: value.gasAppliances.filter((_, i) => i !== index) })}>Remove gas appliance {index + 1}</button>
        </fieldset>
      ))}
      <div className="industry-actions"><button type="button" disabled={value.gasAppliances.length >= 200} onClick={() => change({ ...value, gasAppliances: [...value.gasAppliances, createEmptyPlumbingGasAppliance()] })}>Add gas appliance</button></div>
    </fieldset>

    <div className="industry-actions">
      <button type="submit">Calculate plumbing draft</button>
    </div>

    <fieldset disabled={disabled}>
      <legend>Source binding</legend>
      <p className="industry-note">{describeIndustryBinding(evaluation)}</p>
      {binding === null ? <>
        <div className="industry-fields">
          <label htmlFor={`${prefix}-binding-page`}>Source page index<input id={`${prefix}-binding-page`} inputMode="numeric" value={bindingInputs.pageIndexText} aria-describedby={`${prefix}-binding-page-hint`} onChange={event => setBindingInputs({ ...bindingInputs, pageIndexText: event.target.value })} /></label>
          <p className="industry-note" id={`${prefix}-binding-page-hint`}>Pages count from 0. Nothing is recorded until you bind.</p>
          <label htmlFor={`${prefix}-binding-evidence`}>Evidence class<select id={`${prefix}-binding-evidence`} value={bindingInputs.evidenceClass} onChange={event => setBindingInputs({ ...bindingInputs, evidenceClass: event.target.value })}>
            <option value="">Select an evidence class...</option>
            <option value="traced">Traced source geometry</option>
            <option value="dimensioned">Dimensioned source geometry</option>
            <option value="inferred">An inferred reconstruction</option>
            <option value="declared">A typed reference</option>
          </select></label>
          <label htmlFor={`${prefix}-binding-reference`}>Reference<input id={`${prefix}-binding-reference`} value={bindingInputs.reference} onChange={event => setBindingInputs({ ...bindingInputs, reference: event.target.value })} /></label>
        </div>
        <div className="industry-actions"><button type="button" onClick={bind} disabled={disabled || sourceUnavailable} aria-describedby={sourceUnavailable ? `${prefix}-binding-unavailable` : undefined}>Bind to current project source</button></div>
        {sourceUnavailable && <p className="industry-note" id={`${prefix}-binding-unavailable`}>No project source revision is open, so this worksheet cannot be bound. Enter your measurements and references manually.</p>}
        {bindingError && <p className="industry-error" role="alert">{bindingError}</p>}
      </> : <>
        <div className="industry-fields">
          <p>Reference: <strong>{binding.reference}</strong></p>
          <p>Evidence: <strong>{describePlumbingBindingEvidence(binding)}</strong></p>
          <p>Source: <strong>{binding.sourceName}</strong></p>
        </div>
        <div className="industry-actions"><button type="button" onClick={() => { setBindingError(""); change({ ...value, binding: null }); }}>Clear binding</button></div>
      </>}
    </fieldset>

    {outcome?.error && <p className="industry-error" role="alert">{outcome.error}</p>}
    {value.calculated && outcome?.evaluation.status === "stale" && <section className="industry-result" role="alert" aria-label="Withheld plumbing draft result">
      <p><strong>Result withheld</strong></p>
      <p>{describeIndustryBinding(outcome.evaluation)}</p>
      <p className="industry-note">A stale binding cannot report a result. Rebind or clear the binding, then calculate again.</p>
    </section>}
    {result && <PlumbingDraftResult result={result} />}
  </form>;
}
