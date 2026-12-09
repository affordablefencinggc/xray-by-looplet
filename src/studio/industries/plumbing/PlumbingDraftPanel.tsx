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
  createEmptyPlumbingOutlet,
  createEmptyPlumbingOutletCatchment,
  createEmptyPlumbingPipeRun,
  createEmptyPlumbingProcessBranch,
  createEmptyPlumbingProcessConsumer,
  createEmptyPlumbingReferenceCase,
  createEmptyPlumbingScheduleFixture,
  createEmptyPlumbingScheduleNode,
  createEmptyPlumbingSchedulePipe,
  createEmptyPlumbingScheduleRiser,
  createEmptyPlumbingScheduleRun,
  createEmptyPlumbingSupportRun,
  createPlumbingSourceBinding,
  describePlumbingBindingEvidence,
  evaluatePlumbingFormBinding,
  type PlumbingBindingDraft,
  type PlumbingForm,
} from "./plumbingForm.ts";

type OperandForm = { value: string; sourceReference: string };
export function PlumbingDraftPanel({ value, onChange, disabled, source }: IndustryDraftPanelProps<PlumbingForm>) {
  const prefix = useId();
  const [jurisdiction, setJurisdiction] = useState<"AU" | "NZ">("AU");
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
    <section className="industry-result" aria-label="Plumbing standards and authority reference" data-jurisdiction-reference={jurisdiction}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
        <strong>Standards &amp; local authority reference (draft aid only)</strong>
        <div role="group" aria-label="Plumbing jurisdiction reference" style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
          <button type="button" aria-pressed={jurisdiction === "AU"} onClick={() => setJurisdiction("AU")} style={{ background: jurisdiction === "AU" ? "var(--color-navy, #26221c)" : "var(--color-header, #f3ece0)", color: jurisdiction === "AU" ? "var(--color-on-navy, #faf8f3)" : "var(--color-ink, #1c1812)" }}>Australia (NCC PCA / AS/NZS 3500)</button>
          <button type="button" aria-pressed={jurisdiction === "NZ"} onClick={() => setJurisdiction("NZ")} style={{ background: jurisdiction === "NZ" ? "var(--color-navy, #26221c)" : "var(--color-header, #f3ece0)", color: jurisdiction === "NZ" ? "var(--color-on-navy, #faf8f3)" : "var(--color-ink, #1c1812)" }}>New Zealand (NZBC G12-G13-E1 / PGDB)</button>
        </div>
      </div>
      {jurisdiction === "AU" ? (
        <p className="industry-note">Australia reference basis: NCC 2022 Volume Three PCA (Australia), AS/NZS 3500.1-.4:2025 (Australia/New Zealand, noting state :2021 transition), AS 1432:2004 (Australia), and AS/NZS 5601.1:2022 (Australia/New Zealand). Local authority pathway: State Plumbing Regulator, Local Council, and Water Authority hydraulic sign-off and inspection records; nothing here certifies an installation.</p>
      ) : (
        <p className="industry-note">New Zealand reference basis: NZBC Clauses G12/AS1 &amp; G12/AS3, G13/AS1 &amp; G13/AS3, and E1/AS1 &amp; E1/AS2 (New Zealand, 2022/current), AS/NZS 3500.1-.4:2025 (Australia/New Zealand, with NZBC modifications), AS/NZS 5601.1:2022 (Australia/New Zealand), and Gas (Safety and Measurement) Regulations 2010 (New Zealand). Local authority pathway: PGDB CoC/GSC licensed practitioner records, Building Consent Authority (BCA) inspections, and Council 3-Waters connection sign-off; nothing here certifies an installation.</p>
      )}
    </section>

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

    <fieldset disabled={disabled}>
      <legend>Process service</legend>
      <p className="industry-note">The fluid, the supply pressure and temperature and the fluid density are yours to supply and cite. A branch with no fitting equivalent length has an unknown fittings loss, so its pressure is unknown rather than zero.</p>
      <div className="industry-fields">
        <label htmlFor={`${prefix}-process-fluid`}>Service fluid<input id={`${prefix}-process-fluid`} value={value.processService.fluid} onChange={event => change({ ...value, processService: { ...value.processService, fluid: event.target.value } })} /></label>
      </div>
      {operandFields("process-pressure", "Supply pressure (kPa)", value.processService.supplyPressureKpa, next => change({ ...value, processService: { ...value.processService, supplyPressureKpa: next } }))}
      {operandFields("process-temperature", "Supply temperature (C)", value.processService.supplyTemperatureC, next => change({ ...value, processService: { ...value.processService, supplyTemperatureC: next } }))}
      {operandFields("process-density", "Fluid density (kg/m3)", value.processService.densityKgM3, next => change({ ...value, processService: { ...value.processService, densityKgM3: next } }))}
      {operandFields("process-capacity", "Declared service capacity (m3/h)", value.processService.declaredCapacityM3PerHour ?? { value: "", sourceReference: "" }, next => change({ ...value, processService: { ...value.processService, declaredCapacityM3PerHour: next } }))}
      {value.processBranches.map((branch, index) => {
        const fittings = branch.fittingEquivalentLengthM ?? { value: "", sourceReference: "" };
        return <fieldset key={index}>
          <legend>Process branch {index + 1}</legend>
          <div className="industry-fields">
            <label htmlFor={`${prefix}-process-branch-${index}-id`}>Branch id<input id={`${prefix}-process-branch-${index}-id`} value={branch.branchId} onChange={event => change({ ...value, processBranches: value.processBranches.map((entry, i) => i === index ? { ...entry, branchId: event.target.value } : entry) })} /></label>
            <label htmlFor={`${prefix}-process-branch-${index}-material`}>Material<input id={`${prefix}-process-branch-${index}-material`} value={branch.material} onChange={event => change({ ...value, processBranches: value.processBranches.map((entry, i) => i === index ? { ...entry, material: event.target.value } : entry) })} /></label>
          </div>
          {operandFields(`process-branch-${index}-diameter`, "Nominal diameter (mm)", branch.nominalDiameterMm, next => change({ ...value, processBranches: value.processBranches.map((entry, i) => i === index ? { ...entry, nominalDiameterMm: next } : entry) }))}
          {operandFields(`process-branch-${index}-length`, "Length (m)", branch.lengthM, next => change({ ...value, processBranches: value.processBranches.map((entry, i) => i === index ? { ...entry, lengthM: next } : entry) }))}
          {operandFields(`process-branch-${index}-loss`, "Pressure drop per metre (kPa/m)", branch.pressureDropPerMetreKpa, next => change({ ...value, processBranches: value.processBranches.map((entry, i) => i === index ? { ...entry, pressureDropPerMetreKpa: next } : entry) }))}
          {operandFields(`process-branch-${index}-fittings`, "Fitting equivalent length (m)", fittings, next => change({ ...value, processBranches: value.processBranches.map((entry, i) => i === index ? { ...entry, fittingEquivalentLengthM: next } : entry) }))}
          {operandFields(`process-branch-${index}-velocity`, "Maximum velocity (m/s)", branch.maxVelocityMs, next => change({ ...value, processBranches: value.processBranches.map((entry, i) => i === index ? { ...entry, maxVelocityMs: next } : entry) }))}
          {operandFields(`process-branch-${index}-pressure`, "Allowable pressure (kPa)", branch.maxPressureKpa, next => change({ ...value, processBranches: value.processBranches.map((entry, i) => i === index ? { ...entry, maxPressureKpa: next } : entry) }))}
          {operandFields(`process-branch-${index}-temperature`, "Allowable temperature (C)", branch.maxTemperatureC, next => change({ ...value, processBranches: value.processBranches.map((entry, i) => i === index ? { ...entry, maxTemperatureC: next } : entry) }))}
          <button type="button" onClick={() => change({ ...value, processBranches: value.processBranches.filter((_, i) => i !== index) })}>Remove process branch {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.processBranches.length >= 100} onClick={() => change({ ...value, processBranches: [...value.processBranches, createEmptyPlumbingProcessBranch()] })}>Add process branch</button></div>
      {value.processConsumers.map((consumer, index) => (
        <fieldset key={index}>
          <legend>Process consumer {index + 1}</legend>
          <div className="industry-fields">
            <label htmlFor={`${prefix}-process-consumer-${index}-id`}>Consumer id<input id={`${prefix}-process-consumer-${index}-id`} value={consumer.consumerId} onChange={event => change({ ...value, processConsumers: value.processConsumers.map((entry, i) => i === index ? { ...entry, consumerId: event.target.value } : entry) })} /></label>
            <label htmlFor={`${prefix}-process-consumer-${index}-branch`}>Branch id<input id={`${prefix}-process-consumer-${index}-branch`} value={consumer.branchId} onChange={event => change({ ...value, processConsumers: value.processConsumers.map((entry, i) => i === index ? { ...entry, branchId: event.target.value } : entry) })} /></label>
            <label htmlFor={`${prefix}-process-consumer-${index}-fluid`}>Fluid<input id={`${prefix}-process-consumer-${index}-fluid`} value={consumer.fluid} onChange={event => change({ ...value, processConsumers: value.processConsumers.map((entry, i) => i === index ? { ...entry, fluid: event.target.value } : entry) })} /></label>
          </div>
          {operandFields(`process-consumer-${index}-demand`, "Demand (m3/h)", consumer.demandM3PerHour, next => change({ ...value, processConsumers: value.processConsumers.map((entry, i) => i === index ? { ...entry, demandM3PerHour: next } : entry) }))}
          {operandFields(`process-consumer-${index}-pressure`, "Minimum supply pressure (kPa)", consumer.minSupplyPressureKpa, next => change({ ...value, processConsumers: value.processConsumers.map((entry, i) => i === index ? { ...entry, minSupplyPressureKpa: next } : entry) }))}
          {operandFields(`process-consumer-${index}-maxpressure`, "Allowable pressure (kPa)", consumer.maxPressureKpa, next => change({ ...value, processConsumers: value.processConsumers.map((entry, i) => i === index ? { ...entry, maxPressureKpa: next } : entry) }))}
          {operandFields(`process-consumer-${index}-temperature`, "Allowable temperature (C)", consumer.maxTemperatureC, next => change({ ...value, processConsumers: value.processConsumers.map((entry, i) => i === index ? { ...entry, maxTemperatureC: next } : entry) }))}
          <button type="button" onClick={() => change({ ...value, processConsumers: value.processConsumers.filter((_, i) => i !== index) })}>Remove process consumer {index + 1}</button>
        </fieldset>
      ))}
      <div className="industry-actions"><button type="button" disabled={value.processConsumers.length >= 200} onClick={() => change({ ...value, processConsumers: [...value.processConsumers, createEmptyPlumbingProcessConsumer()] })}>Add process consumer</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Reference case</legend>
      <p className="industry-note">The case, its published figures, the fluid density, the gravity and both tolerances are yours: no case is fetched and no tolerance is assumed. The engine's own computed figures are compared with the published ones.</p>
      {value.referenceCases.map((entry, index) => (
        <fieldset key={index}>
          <legend>Reference case {index + 1}</legend>
          <div className="industry-fields">
            <label htmlFor={`${prefix}-reference-${index}-id`}>Case id<input id={`${prefix}-reference-${index}-id`} value={entry.caseId} onChange={event => change({ ...value, referenceCases: value.referenceCases.map((row, i) => i === index ? { ...row, caseId: event.target.value } : row) })} /></label>
            <label htmlFor={`${prefix}-reference-${index}-description`}>Description<input id={`${prefix}-reference-${index}-description`} value={entry.description} onChange={event => change({ ...value, referenceCases: value.referenceCases.map((row, i) => i === index ? { ...row, description: event.target.value } : row) })} /></label>
          </div>
          {operandFields(`reference-${index}-density`, "Fluid density (kg/m3)", entry.conditions.fluidDensityKgM3, next => change({ ...value, referenceCases: value.referenceCases.map((row, i) => i === index ? { ...row, conditions: { ...row.conditions, fluidDensityKgM3: next } } : row) }))}
          {operandFields(`reference-${index}-gravity`, "Gravity (m/s2)", entry.conditions.gravityMPerS2, next => change({ ...value, referenceCases: value.referenceCases.map((row, i) => i === index ? { ...row, conditions: { ...row.conditions, gravityMPerS2: next } } : row) }))}
          {operandFields(`reference-${index}-computedflow`, "Computed flow (L/s)", entry.computed.flowLps, next => change({ ...value, referenceCases: value.referenceCases.map((row, i) => i === index ? { ...row, computed: { ...row.computed, flowLps: next } } : row) }))}
          {operandFields(`reference-${index}-computeddrop`, "Computed pressure drop (kPa)", entry.computed.pressureDropKpa, next => change({ ...value, referenceCases: value.referenceCases.map((row, i) => i === index ? { ...row, computed: { ...row.computed, pressureDropKpa: next } } : row) }))}
          {operandFields(`reference-${index}-caseflow`, "Reference flow (L/s)", entry.reference.flowLps, next => change({ ...value, referenceCases: value.referenceCases.map((row, i) => i === index ? { ...row, reference: { ...row.reference, flowLps: next } } : row) }))}
          {operandFields(`reference-${index}-headloss`, "Reference head loss (m)", entry.reference.headLossM, next => change({ ...value, referenceCases: value.referenceCases.map((row, i) => i === index ? { ...row, reference: { ...row.reference, headLossM: next } } : row) }))}
          {operandFields(`reference-${index}-operating`, "Reference operating point (L/s)", entry.reference.operatingPointLps, next => change({ ...value, referenceCases: value.referenceCases.map((row, i) => i === index ? { ...row, reference: { ...row.reference, operatingPointLps: next } } : row) }))}
          {operandFields(`reference-${index}-flowtolerance`, "Flow tolerance (%)", entry.tolerance.flowLpsPercent, next => change({ ...value, referenceCases: value.referenceCases.map((row, i) => i === index ? { ...row, tolerance: { ...row.tolerance, flowLpsPercent: next } } : row) }))}
          {operandFields(`reference-${index}-headtolerance`, "Head loss tolerance (%)", entry.tolerance.headLossMPercent, next => change({ ...value, referenceCases: value.referenceCases.map((row, i) => i === index ? { ...row, tolerance: { ...row.tolerance, headLossMPercent: next } } : row) }))}
          <button type="button" onClick={() => change({ ...value, referenceCases: value.referenceCases.filter((_, i) => i !== index) })}>Remove reference case {index + 1}</button>
        </fieldset>
      ))}
      <div className="industry-actions"><button type="button" disabled={value.referenceCases.length >= 100} onClick={() => change({ ...value, referenceCases: [...value.referenceCases, createEmptyPlumbingReferenceCase()] })}>Add reference case</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Outlet capacity</legend>
      <p className="industry-note">The design rainfall intensity and every outlet capacity are yours. No design storm, return period or ARI is chosen here, and no outlet capacity is looked up.</p>
      {operandFields("outlet-rainfall", "Design rainfall intensity (mm/h)", value.outletRainfallIntensityMmPerHour, next => change({ ...value, outletRainfallIntensityMmPerHour: next }))}
      {value.outlets.map((outlet, index) => (
        <fieldset key={index}>
          <legend>Outlet {index + 1}</legend>
          <div className="industry-fields">
            <label htmlFor={`${prefix}-outlet-${index}-id`}>Outlet id<input id={`${prefix}-outlet-${index}-id`} value={outlet.outletId} onChange={event => change({ ...value, outlets: value.outlets.map((entry, i) => i === index ? { ...entry, outletId: event.target.value } : entry) })} /></label>
          </div>
          {operandFields(`outlet-${index}-capacity`, "Outlet capacity (m3/s)", outlet.capacityM3PerSecond, next => change({ ...value, outlets: value.outlets.map((entry, i) => i === index ? { ...entry, capacityM3PerSecond: next } : entry) }))}
          {outlet.catchments.map((catchment, catchmentIndex) => (
            <fieldset key={catchmentIndex}>
              <legend>Outlet {index + 1} catchment {catchmentIndex + 1}</legend>
              <div className="industry-fields">
                <label htmlFor={`${prefix}-outlet-${index}-catchment-${catchmentIndex}-id`}>Catchment id<input id={`${prefix}-outlet-${index}-catchment-${catchmentIndex}-id`} value={catchment.catchmentId} onChange={event => change({ ...value, outlets: value.outlets.map((entry, i) => i === index ? { ...entry, catchments: entry.catchments.map((row, j) => j === catchmentIndex ? { ...row, catchmentId: event.target.value } : row) } : entry) })} /></label>
              </div>
              {operandFields(`outlet-${index}-catchment-${catchmentIndex}-area`, "Catchment area (m2)", catchment.areaM2, next => change({ ...value, outlets: value.outlets.map((entry, i) => i === index ? { ...entry, catchments: entry.catchments.map((row, j) => j === catchmentIndex ? { ...row, areaM2: next } : row) } : entry) }))}
              <button type="button" onClick={() => change({ ...value, outlets: value.outlets.map((entry, i) => i === index ? { ...entry, catchments: entry.catchments.filter((_, j) => j !== catchmentIndex) } : entry) })}>Remove catchment {catchmentIndex + 1}</button>
            </fieldset>
          ))}
          <div className="industry-actions"><button type="button" disabled={outlet.catchments.length >= 100} onClick={() => change({ ...value, outlets: value.outlets.map((entry, i) => i === index ? { ...entry, catchments: [...entry.catchments, createEmptyPlumbingOutletCatchment()] } : entry) })}>Add catchment</button></div>
          <button type="button" onClick={() => change({ ...value, outlets: value.outlets.filter((_, i) => i !== index) })}>Remove outlet {index + 1}</button>
        </fieldset>
      ))}
      <div className="industry-actions"><button type="button" disabled={value.outlets.length >= 100} onClick={() => change({ ...value, outlets: [...value.outlets, createEmptyPlumbingOutlet()] })}>Add outlet</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Support spacing</legend>
      <p className="industry-note">No support spacing table is read here. The maximum spacing the material allows, the spacing you select, the insulation length and the designed support count are all yours, and a run with neither spacing stays unknown.</p>
      {value.supportRuns.map((run, index) => {
        const maximum = run.maxSupportSpacingM ?? { value: "", sourceReference: "" };
        const selected = run.selectedSupportSpacingM ?? { value: "", sourceReference: "" };
        const insulation = run.insulationLengthM ?? { value: "", sourceReference: "" };
        const count = run.supportCount ?? { value: "", sourceReference: "" };
        return <fieldset key={index}>
          <legend>Support run {index + 1}</legend>
          <div className="industry-fields">
            <label htmlFor={`${prefix}-support-${index}-id`}>Run id<input id={`${prefix}-support-${index}-id`} value={run.runId} onChange={event => change({ ...value, supportRuns: value.supportRuns.map((entry, i) => i === index ? { ...entry, runId: event.target.value } : entry) })} /></label>
            <label htmlFor={`${prefix}-support-${index}-material`}>Material<input id={`${prefix}-support-${index}-material`} value={run.material} onChange={event => change({ ...value, supportRuns: value.supportRuns.map((entry, i) => i === index ? { ...entry, material: event.target.value } : entry) })} /></label>
          </div>
          {operandFields(`support-${index}-diameter`, "Nominal diameter (mm)", run.nominalDiameterMm, next => change({ ...value, supportRuns: value.supportRuns.map((entry, i) => i === index ? { ...entry, nominalDiameterMm: next } : entry) }))}
          {operandFields(`support-${index}-length`, "Run length (m)", run.lengthM, next => change({ ...value, supportRuns: value.supportRuns.map((entry, i) => i === index ? { ...entry, lengthM: next } : entry) }))}
          {operandFields(`support-${index}-maximum`, "Maximum support spacing (m)", maximum, next => change({ ...value, supportRuns: value.supportRuns.map((entry, i) => i === index ? { ...entry, maxSupportSpacingM: next } : entry) }))}
          {operandFields(`support-${index}-selected`, "Selected support spacing (m)", selected, next => change({ ...value, supportRuns: value.supportRuns.map((entry, i) => i === index ? { ...entry, selectedSupportSpacingM: next } : entry) }))}
          {operandFields(`support-${index}-bare`, "Bare pipe length (m)", run.barePipeLengthM, next => change({ ...value, supportRuns: value.supportRuns.map((entry, i) => i === index ? { ...entry, barePipeLengthM: next } : entry) }))}
          {operandFields(`support-${index}-insulation`, "Insulation length (m)", insulation, next => change({ ...value, supportRuns: value.supportRuns.map((entry, i) => i === index ? { ...entry, insulationLengthM: next } : entry) }))}
          {operandFields(`support-${index}-count`, "Designed support count", count, next => change({ ...value, supportRuns: value.supportRuns.map((entry, i) => i === index ? { ...entry, supportCount: next } : entry) }))}
          <button type="button" onClick={() => change({ ...value, supportRuns: value.supportRuns.filter((_, i) => i !== index) })}>Remove support run {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.supportRuns.length >= 100} onClick={() => change({ ...value, supportRuns: [...value.supportRuns, createEmptyPlumbingSupportRun()] })}>Add support run</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Schedule consistency</legend>
      <p className="industry-note">The riser schedule, the fixture schedule, the takeoff and the schematic have to agree with each other. Every one of them is yours to enter: nothing here draws a schematic, reads a riser table or works out a connectivity. An insulation length you do not supply stays unknown, never zero.</p>
      {value.scheduleRisers.map((riser, index) => {
        const insulation = riser.insulationLengthM ?? { value: "", sourceReference: "" };
        return <fieldset key={index}>
          <legend>Schedule riser {index + 1}</legend>
          <div className="industry-fields">
            <label htmlFor={`${prefix}-schedule-riser-${index}-id`}>Riser id<input id={`${prefix}-schedule-riser-${index}-id`} value={riser.riserId} onChange={event => change({ ...value, scheduleRisers: value.scheduleRisers.map((entry, i) => i === index ? { ...entry, riserId: event.target.value } : entry) })} /></label>
            <label htmlFor={`${prefix}-schedule-riser-${index}-service`}>Service<input id={`${prefix}-schedule-riser-${index}-service`} value={riser.service} onChange={event => change({ ...value, scheduleRisers: value.scheduleRisers.map((entry, i) => i === index ? { ...entry, service: event.target.value } : entry) })} /></label>
            <label htmlFor={`${prefix}-schedule-riser-${index}-branch`}>Branch id<input id={`${prefix}-schedule-riser-${index}-branch`} value={riser.branchId} onChange={event => change({ ...value, scheduleRisers: value.scheduleRisers.map((entry, i) => i === index ? { ...entry, branchId: event.target.value } : entry) })} /></label>
            <label htmlFor={`${prefix}-schedule-riser-${index}-node`}>Schematic node id<input id={`${prefix}-schedule-riser-${index}-node`} value={riser.nodeId} onChange={event => change({ ...value, scheduleRisers: value.scheduleRisers.map((entry, i) => i === index ? { ...entry, nodeId: event.target.value } : entry) })} /></label>
          </div>
          {operandFields(`schedule-riser-${index}-diameter`, "Nominal diameter (mm)", riser.nominalDiameterMm, next => change({ ...value, scheduleRisers: value.scheduleRisers.map((entry, i) => i === index ? { ...entry, nominalDiameterMm: next } : entry) }))}
          {operandFields(`schedule-riser-${index}-insulation`, "Insulation length (m)", insulation, next => change({ ...value, scheduleRisers: value.scheduleRisers.map((entry, i) => i === index ? { ...entry, insulationLengthM: next } : entry) }))}
          <button type="button" onClick={() => change({ ...value, scheduleRisers: value.scheduleRisers.filter((_, i) => i !== index) })}>Remove schedule riser {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.scheduleRisers.length >= 100} onClick={() => change({ ...value, scheduleRisers: [...value.scheduleRisers, createEmptyPlumbingScheduleRiser()] })}>Add schedule riser</button></div>
      {value.scheduleFixtures.map((fixture, index) => (
        <fieldset key={index}>
          <legend>Schedule fixture {index + 1}</legend>
          <div className="industry-fields">
            <label htmlFor={`${prefix}-schedule-fixture-${index}-id`}>Fixture id<input id={`${prefix}-schedule-fixture-${index}-id`} value={fixture.fixtureId} onChange={event => change({ ...value, scheduleFixtures: value.scheduleFixtures.map((entry, i) => i === index ? { ...entry, fixtureId: event.target.value } : entry) })} /></label>
            <label htmlFor={`${prefix}-schedule-fixture-${index}-riser`}>Riser id<input id={`${prefix}-schedule-fixture-${index}-riser`} value={fixture.riserId} onChange={event => change({ ...value, scheduleFixtures: value.scheduleFixtures.map((entry, i) => i === index ? { ...entry, riserId: event.target.value } : entry) })} /></label>
            <label htmlFor={`${prefix}-schedule-fixture-${index}-branch`}>Branch id<input id={`${prefix}-schedule-fixture-${index}-branch`} value={fixture.branchId} onChange={event => change({ ...value, scheduleFixtures: value.scheduleFixtures.map((entry, i) => i === index ? { ...entry, branchId: event.target.value } : entry) })} /></label>
          </div>
          {operandFields(`schedule-fixture-${index}-units`, "Loading units", fixture.loadingUnits, next => change({ ...value, scheduleFixtures: value.scheduleFixtures.map((entry, i) => i === index ? { ...entry, loadingUnits: next } : entry) }))}
          <button type="button" onClick={() => change({ ...value, scheduleFixtures: value.scheduleFixtures.filter((_, i) => i !== index) })}>Remove schedule fixture {index + 1}</button>
        </fieldset>
      ))}
      <div className="industry-actions"><button type="button" disabled={value.scheduleFixtures.length >= 200} onClick={() => change({ ...value, scheduleFixtures: [...value.scheduleFixtures, createEmptyPlumbingScheduleFixture()] })}>Add schedule fixture</button></div>
      {value.scheduleRuns.map((run, index) => (
        <fieldset key={index}>
          <legend>Schedule run {index + 1}</legend>
          <div className="industry-fields">
            <label htmlFor={`${prefix}-schedule-run-${index}-id`}>Run id<input id={`${prefix}-schedule-run-${index}-id`} value={run.runId} onChange={event => change({ ...value, scheduleRuns: value.scheduleRuns.map((entry, i) => i === index ? { ...entry, runId: event.target.value } : entry) })} /></label>
            <label htmlFor={`${prefix}-schedule-run-${index}-riser`}>Riser id<input id={`${prefix}-schedule-run-${index}-riser`} value={run.riserId} onChange={event => change({ ...value, scheduleRuns: value.scheduleRuns.map((entry, i) => i === index ? { ...entry, riserId: event.target.value } : entry) })} /></label>
            <label htmlFor={`${prefix}-schedule-run-${index}-material`}>Material<input id={`${prefix}-schedule-run-${index}-material`} value={run.material} onChange={event => change({ ...value, scheduleRuns: value.scheduleRuns.map((entry, i) => i === index ? { ...entry, material: event.target.value } : entry) })} /></label>
          </div>
          {operandFields(`schedule-run-${index}-diameter`, "Nominal diameter (mm)", run.nominalDiameterMm, next => change({ ...value, scheduleRuns: value.scheduleRuns.map((entry, i) => i === index ? { ...entry, nominalDiameterMm: next } : entry) }))}
          {operandFields(`schedule-run-${index}-length`, "Length (m)", run.lengthM, next => change({ ...value, scheduleRuns: value.scheduleRuns.map((entry, i) => i === index ? { ...entry, lengthM: next } : entry) }))}
          <button type="button" onClick={() => change({ ...value, scheduleRuns: value.scheduleRuns.filter((_, i) => i !== index) })}>Remove schedule run {index + 1}</button>
        </fieldset>
      ))}
      <div className="industry-actions"><button type="button" disabled={value.scheduleRuns.length >= 100} onClick={() => change({ ...value, scheduleRuns: [...value.scheduleRuns, createEmptyPlumbingScheduleRun()] })}>Add schedule run</button></div>
      {value.scheduleSchematic.nodes.map((node, index) => (
        <fieldset key={index}>
          <legend>Schematic node {index + 1}</legend>
          <div className="industry-fields">
            <label htmlFor={`${prefix}-schedule-node-${index}-id`}>Node id<input id={`${prefix}-schedule-node-${index}-id`} value={node.nodeId} onChange={event => change({ ...value, scheduleSchematic: { ...value.scheduleSchematic, nodes: value.scheduleSchematic.nodes.map((entry, i) => i === index ? { ...entry, nodeId: event.target.value } : entry) } })} /></label>
          </div>
          <button type="button" onClick={() => change({ ...value, scheduleSchematic: { ...value.scheduleSchematic, nodes: value.scheduleSchematic.nodes.filter((_, i) => i !== index) } })}>Remove schematic node {index + 1}</button>
        </fieldset>
      ))}
      <div className="industry-actions"><button type="button" disabled={value.scheduleSchematic.nodes.length >= 100} onClick={() => change({ ...value, scheduleSchematic: { ...value.scheduleSchematic, nodes: [...value.scheduleSchematic.nodes, createEmptyPlumbingScheduleNode()] } })}>Add schematic node</button></div>
      {value.scheduleSchematic.pipes.map((pipe, index) => (
        <fieldset key={index}>
          <legend>Schematic pipe {index + 1}</legend>
          <div className="industry-fields">
            <label htmlFor={`${prefix}-schedule-pipe-${index}-id`}>Pipe id<input id={`${prefix}-schedule-pipe-${index}-id`} value={pipe.pipeId} onChange={event => change({ ...value, scheduleSchematic: { ...value.scheduleSchematic, pipes: value.scheduleSchematic.pipes.map((entry, i) => i === index ? { ...entry, pipeId: event.target.value } : entry) } })} /></label>
            <label htmlFor={`${prefix}-schedule-pipe-${index}-from`}>From node id<input id={`${prefix}-schedule-pipe-${index}-from`} value={pipe.fromNodeId} onChange={event => change({ ...value, scheduleSchematic: { ...value.scheduleSchematic, pipes: value.scheduleSchematic.pipes.map((entry, i) => i === index ? { ...entry, fromNodeId: event.target.value } : entry) } })} /></label>
            <label htmlFor={`${prefix}-schedule-pipe-${index}-to`}>To node id<input id={`${prefix}-schedule-pipe-${index}-to`} value={pipe.toNodeId} onChange={event => change({ ...value, scheduleSchematic: { ...value.scheduleSchematic, pipes: value.scheduleSchematic.pipes.map((entry, i) => i === index ? { ...entry, toNodeId: event.target.value } : entry) } })} /></label>
          </div>
          <button type="button" onClick={() => change({ ...value, scheduleSchematic: { ...value.scheduleSchematic, pipes: value.scheduleSchematic.pipes.filter((_, i) => i !== index) } })}>Remove schematic pipe {index + 1}</button>
        </fieldset>
      ))}
      <div className="industry-actions"><button type="button" disabled={value.scheduleSchematic.pipes.length >= 100} onClick={() => change({ ...value, scheduleSchematic: { ...value.scheduleSchematic, pipes: [...value.scheduleSchematic.pipes, createEmptyPlumbingSchedulePipe()] } })}>Add schematic pipe</button></div>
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
