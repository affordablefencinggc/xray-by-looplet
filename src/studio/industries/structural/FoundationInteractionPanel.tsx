import type { FoundationInteractionDraft } from "./foundationInteraction.ts";
import { bindFoundationInteraction, checkProjectFoundationInteraction } from "./foundationProjectBinding.ts";
import type { StructuralForm } from "./structuralForm.ts";
import { STRUCTURAL_ESTIMATE_LABEL } from "./structuralPolicy.ts";

type Props = { value: FoundationInteractionDraft; onChange: (next: FoundationInteractionDraft) => void; disabled?: boolean;
  structuralForm: StructuralForm; projectId?: string };
type TextKey = { [K in keyof FoundationInteractionDraft]-?: string extends FoundationInteractionDraft[K] ? K : never }[keyof FoundationInteractionDraft];
type ChoiceKey = "family" | "loadModel" | "reportModel" | "loadBasis" | "reportBasis" | "settlementMethod";
type SourceKey = "loadSource" | "layoutSource" | "geotechReport";
const models = ["central vertical compression", "equal axial compression", "other"] as const;
const basis = ["gross", "net"] as const;
const loadFields: (keyof FoundationInteractionDraft)[] = ["family", "memberId", "foundationId", "loadCase", "serviceLoadKn", "loadSource", "loadModel", "loadBasis"];
const cite = (source: FoundationInteractionDraft[SourceKey]) => source.reference + " (rev " + source.revision + ")";

export function FoundationInteractionPanel({ value, onChange, disabled = false, projectId, structuralForm }: Props) {
  const context = { projectId, structuralForm };
  const result = value.calculated ? checkProjectFoundationInteraction(value, context) : null;
  function edit(patch: Partial<FoundationInteractionDraft>) {
    if (disabled) return;
    const checkAgain = loadFields.some(key => Object.hasOwn(patch, key));
    onChange({ ...value, ...patch, ...(checkAgain ? { loadChecked: false } : {}), binding: null, calculated: false });
  }
  function bind() {
    if (disabled) return;
    const attempt = bindFoundationInteraction(value, context);
    onChange(attempt.ok ? attempt.value : { ...value, calculated: true, binding: null });
  }
  function scheduleField(key: "memberId" | "loadCase", label: string, choices: string[]) {
    const options = [...new Set(choices.map(entry => entry.trim()).filter(Boolean))];
    return <label>{label}<select data-s10-field={key} value={value[key]} onChange={event => edit({ [key]: event.target.value })}>
      <option value="">Select from the project worksheet</option>
      {value[key] && !options.includes(value[key]) && <option value={value[key]}>{value[key]} (missing from worksheet)</option>}
      {options.map(entry => <option key={entry} value={entry}>{entry}</option>)}
    </select></label>;
  }
  function field(key: TextKey, label: string, mode: "text" | "decimal" | "numeric" = "text") {
    return <label>{label}<input value={value[key]} inputMode={mode} maxLength={mode === "text" ? 240 : 32}
      data-s10-field={key} onChange={event => edit({ [key]: event.target.value })} /></label>;
  }
  function source(key: SourceKey, label: string) {
    return <div className="industry-fields">{(["reference", "revision"] as const).map(part =>
      <label key={part}>{label} {part}<input value={value[key][part]} maxLength={240} data-s10-field={key + "." + part}
        onChange={event => edit({ [key]: { ...value[key], [part]: event.target.value } })} /></label>)}</div>;
  }
  function choice<K extends ChoiceKey>(key: K, label: string, options: readonly FoundationInteractionDraft[K][]) {
    return <label>{label}<select value={value[key]} data-s10-field={key} onChange={event => {
      const matched = options.find(option => option === event.target.value);
      if (matched === undefined) return;
      edit(key === "family" ? { [key]: matched, loadModel: "", reportModel: "" } : { [key]: matched });
    }}>
      {key !== "family" && <option value="" disabled>Select the recorded value</option>}
      {options.map(option => <option value={option} key={option}>{option[0].toUpperCase() + option.slice(1)}</option>)}
    </select></label>;
  }

  return <section data-foundation-interaction="true" aria-label="Foundation and soil interaction">
    <h3>Foundation and soil interaction</h3>
    <p className="industry-note">{STRUCTURAL_ESTIMATE_LABEL}. Compare a declared service case with its geotechnical report.</p>
    <fieldset disabled={disabled}>
      <legend>Foundation and checked load</legend>
      <div className="industry-fields">
        {choice("family", "Foundation type", ["spread", "pile group"])}
        {field("foundationId", "Foundation identifier from load record")}
        {scheduleField("memberId", "Member or support on project schedule", structuralForm.members.map(member => member.memberId))}
        {scheduleField("loadCase", "Service case on project schedule", structuralForm.loadCases.map(load => load.caseId))}
        {field("serviceLoadKn", "Whole-foundation service compression (kN)", "decimal")}
        {choice("loadModel", "Load assumption from load record", models)}
      </div>
      {source("loadSource", "Load record")}{source("layoutSource", "Foundation layout")}
      <p className="industry-note">Use the scheduled force case whose cited record assigns the compression load to this foundation.</p>
      <fieldset>
        <legend>Geotechnical report</legend>
        {source("geotechReport", "Report")}
        <div className="industry-fields">
          {field("reportFoundationId", "Foundation identifier in report")}{field("reportLoadCase", "Applicable service case in report")}
          {field("groundCondition", "Site stratum and water condition in report")}{choice("reportModel", "Load assumption covered by report", models)}
          {field("supportLocator", "Bearing or pile table location")}
        </div>
      </fieldset>
      <fieldset>
        <legend>{value.family === "spread" ? "Spread footing bearing" : "Pile group assumptions"}</legend>
        {value.family === "spread" ? <div className="industry-fields">
          {choice("loadBasis", "Applied pressure basis", basis)}{choice("reportBasis", "Report pressure basis", basis)}
          {field("areaM2", "Loaded plan area from layout (m²)", "decimal")}{field("bearingLimitKpa", "Service bearing limit from report (kPa)", "decimal")}
        </div> : <div className="industry-fields">
          {field("pileCount", "Identical piles on layout", "numeric")}{field("layoutPileSpec", "Pile designation and toe condition on layout")}
          {field("reportPileSpec", "Pile designation and toe condition in report")}{field("pileLimitKn", "Reported axial service limit per pile (kN)", "decimal")}
        </div>}
      </fieldset>
      <fieldset>
        <legend>Whole-foundation settlement</legend>
        <div className="industry-fields">
          {field("settlementLocator", "Whole-foundation load and settlement table location")}
          {choice("settlementMethod", "Method allowed by report", ["listed loads only", "linear between listed loads"])}
          {field("lowerLoadKn", "Lower total load (kN)", "decimal")}{field("lowerSettlementMm", "Settlement at lower load (mm)", "decimal")}
          {field("upperLoadKn", "Upper total load (kN)", "decimal")}{field("upperSettlementMm", "Settlement at upper load (mm)", "decimal")}
          {field("settlementLimitLocator", "Settlement limit location in report")}{field("settlementLimitMm", "Recorded settlement limit (mm)", "decimal")}
        </div>
      </fieldset>
      <label><input type="checkbox" checked={value.loadChecked} data-s10-field="loadChecked"
        onChange={event => edit({ loadChecked: event.target.checked })} /> I checked this foundation, member and service load against the cited record.</label>
      <div className="industry-actions"><button type="button" data-s10-bind onClick={bind}>Check foundation record</button></div>
    </fieldset>
    {result && !result.ok && <p className="industry-error" role="alert">{result.error}</p>}
    {result?.ok && <section className="industry-result" data-s10-result="true" aria-label="Foundation interaction result">
      <h4>{result.record.foundationId} · {result.record.memberId} · {result.record.loadCase}</h4>
      <p>Project schedule review by {result.link.reviewer} on {result.link.reviewedAt}. Input fingerprint {result.link.fingerprint}.
        {" "}Member section {result.link.section}. Scheduled load source {result.link.scheduledSource} in {result.link.scheduledUnit}.</p>
      <p>{result.record.label}. Service load from {cite(result.record.loadSource)}. Layout from {cite(result.record.layoutSource)}.</p>
      <p>Geotechnical report {cite(result.record.geotechReport)}. The recorded ground condition is {result.record.groundCondition}.</p>
      <h5>{result.record.support.label}</h5>
      <p>{result.record.support.expression} = {result.record.support.actual} {result.record.support.unit}. This is {result.record.support.relation} the
        {" "}reported maximum of {result.record.support.maximum} {result.record.support.unit}. Margin (maximum minus result) is {result.record.support.margin} {result.record.support.unit}.</p>
      <p className="industry-note">Report location {result.record.support.reportLocator}. Assumption is {result.record.support.model}.
        {" "}{result.record.support.kind === "spread" ? "Pressure basis is " + result.record.support.basis + "." : "Pile designation is " + result.record.support.pileSpec + "."}</p>
      <h5>Whole-foundation settlement</h5>
      <p>{result.record.settlement.lowerLoadKn} kN at {result.record.settlement.lowerSettlementMm} mm and {result.record.settlement.upperLoadKn} kN
        {" "}at {result.record.settlement.upperSettlementMm} mm. For {result.record.serviceLoadKn} kN, {result.record.settlement.sourceOfValue} gives
        {" "}{result.record.settlement.actual} mm. This is {result.record.settlement.relation} the reported maximum of {result.record.settlement.maximum} mm.
        {" "}Margin (maximum minus result) is {result.record.settlement.margin} mm.</p>
      {result.record.settlement.sourceOfValue === "linear interpolation" && <p>
        {result.record.settlement.lowerSettlementMm} + ({result.record.serviceLoadKn} − {result.record.settlement.lowerLoadKn}) /
        {" "}({result.record.settlement.upperLoadKn} − {result.record.settlement.lowerLoadKn}) × ({result.record.settlement.upperSettlementMm} − {result.record.settlement.lowerSettlementMm})
        {" "}= {result.record.settlement.actual} mm.</p>}
      <p className="industry-note">Settlement source location is {result.record.settlement.tableLocator}. Method is {result.record.settlement.method}. Limit from {result.record.settlement.limitLocator}.</p>
    </section>}
  </section>;
}
