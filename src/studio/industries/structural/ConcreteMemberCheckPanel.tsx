import { checkConcreteMember, type ConcreteMemberDraft } from "./concreteMemberCheck.ts";
import { STRUCTURAL_ESTIMATE_LABEL } from "./structuralPolicy.ts";

type Props = { value: ConcreteMemberDraft; onChange: (value: ConcreteMemberDraft) => void; disabled?: boolean };
type SourceKey = "reinforcementSource" | "serviceSource" | "detailSource" | "criteriaSource";
type InputKey = "memberId" | "loadCase" | "stage" | "method" | "barMark" | "barCount" | "barAreaMm2" | "requiredAreaMm2" |
  "serviceValueMm" | "serviceLimitMm" | "detailMark" | "detailValueMm" | "detailLimitMm" |
  "tendonMark" | "tendonCount" | "initialPerTendonKn" | "lossPerTendonKn";
type Source = ConcreteMemberDraft[SourceKey];

const cite = (source: Source) => source.reference + " (rev " + source.revision + ")";

export function ConcreteMemberCheckPanel({ value, onChange, disabled = false }: Props) {
  const result = value.calculated ? checkConcreteMember(value) : null;
  function change(patch: Partial<ConcreteMemberDraft>) {
    if (!disabled) onChange({ ...value, ...patch, calculated: false });
  }
  function field(key: InputKey, label: string, mode: "text" | "decimal" | "numeric" = "text") {
    return <label>{label}<input value={value[key]} data-s07-field={key} inputMode={mode}
      maxLength={mode === "text" ? 240 : 32} onChange={event => change({ [key]: event.target.value })} /></label>;
  }
  function reference(key: SourceKey, label: string) {
    return <div className="industry-fields">
      <label>{label} reference<input value={value[key].reference} maxLength={240} data-s07-field={key + ".reference"}
        onChange={event => change({ [key]: { ...value[key], reference: event.target.value } })} /></label>
      <label>{label} revision<input value={value[key].revision} maxLength={240} data-s07-field={key + ".revision"}
        onChange={event => change({ [key]: { ...value[key], revision: event.target.value } })} /></label>
    </div>;
  }
  function choice<K extends "family" | "serviceMeasure" | "detailMeasure" | "detailDirection">(
    key: K, label: string, options: readonly ConcreteMemberDraft[K][],
  ) {
    return <label>{label}<select value={value[key]} data-s07-field={key} onChange={event => {
      const option = options.find(candidate => candidate === event.target.value);
      if (option !== undefined) change({ [key]: option });
    }}>{options.map(option => <option value={option} key={option}>{option[0].toUpperCase() + option.slice(1)}</option>)}</select></label>;
  }

  return <section data-concrete-member-check="true" aria-label="Concrete member check">
    <h3>Concrete member check</h3>
    <fieldset disabled={disabled}>
      <legend>Reinforced or prestressed member</legend>
      <p className="industry-note">{STRUCTURAL_ESTIMATE_LABEL}. Compare one member and stage against the limits in your records.</p>
      <div className="industry-fields">
        {choice("family", "Concrete case", ["reinforced", "prestressed"])}
        {field("memberId", "Member identifier")}{field("loadCase", "Load case")}{field("stage", "Member stage")}
        {field("method", "Supplied method or calculation reference")}
      </div>
      <fieldset>
        <legend>Reinforcement schedule</legend>
        {reference("reinforcementSource", "Schedule")}
        {value.family === "prestressed" && <label><input type="checkbox" checked={value.includePassiveBars}
          data-s07-field="includePassiveBars" onChange={event => change({ includePassiveBars: event.target.checked })} /> Include a passive bar group</label>}
        {(value.family === "reinforced" || value.includePassiveBars) && <div className="industry-fields">
          {field("barMark", "Bar mark")}{field("barCount", "Bar count", "numeric")}
          {field("barAreaMm2", "Area per bar (mm²)", "decimal")}{field("requiredAreaMm2", "Required group area from criteria (mm²)", "decimal")}
        </div>}
        {value.family === "prestressed" && <div className="industry-fields">
          {field("tendonMark", "Tendon mark")}{field("tendonCount", "Tendon count", "numeric")}
          {field("initialPerTendonKn", "Initial force per tendon from schedule (kN)", "decimal")}
          {field("lossPerTendonKn", "Loss per tendon from service calculation (kN)", "decimal")}
        </div>}
      </fieldset>
      <fieldset>
        <legend>Serviceability</legend>
        {reference("serviceSource", "Service calculation")}
        <div className="industry-fields">
          {choice("serviceMeasure", "Service measure", ["deflection", "crack width"])}
          {field("serviceValueMm", "Calculated magnitude (mm)", "decimal")}
          {field("serviceLimitMm", "Maximum from criteria (mm)", "decimal")}
        </div>
      </fieldset>
      <fieldset>
        <legend>Detailing</legend>
        {reference("detailSource", "Detail drawing")}
        <div className="industry-fields">
          {field("detailMark", "Detail mark or location")}{choice("detailMeasure", "Detail dimension", ["cover", "spacing", "lap"])}
          {field("detailValueMm", "Dimension on drawing (mm)", "decimal")}
          {choice("detailDirection", "Supplied bound", ["minimum", "maximum"])}
          {field("detailLimitMm", "Bound from criteria (mm)", "decimal")}
        </div>
      </fieldset>
      {reference("criteriaSource", "Design criteria")}
      <div className="industry-actions"><button type="button" onClick={() => onChange({ ...value, calculated: true })}>Check concrete record</button></div>
    </fieldset>
    {result && !result.ok && <p className="industry-error" role="alert">{result.error}</p>}
    {result?.ok && <section className="industry-result" aria-label="Concrete member check result" data-s07-result="true">
      <h4>{result.record.memberId} · {result.record.loadCase} · {result.record.stage}</h4>
      <p>{result.record.label}. Supplied method is {result.record.method}.</p>
      {result.record.comparisons.map(row => <div key={row.label}>
        <h5>{row.label} · {row.mark}</h5>
        <p>{row.calculation} = {row.actual} {row.unit}. This is {row.relation} the supplied {row.direction} of {row.bound} {row.unit}.
          {" "}Margin ({row.direction === "minimum" ? "actual minus minimum" : "maximum minus actual"}) is {row.margin} {row.unit}.</p>
        <p className="industry-note">Actual from {cite(row.actualSource)}. Bound from {cite(row.boundSource)}.</p>
      </div>)}
      {result.record.prestress && <div>
        <h5>Effective prestress · {result.record.prestress.mark}</h5>
        <p>{result.record.prestress.count} tendons × ({result.record.prestress.initialPerTendonKn} − {result.record.prestress.lossPerTendonKn}) kN
          {" "}= {result.record.prestress.effectiveTotalKn} kN, at {result.record.prestress.effectivePerTendonKn} kN per tendon.</p>
        <p className="industry-note">Count and initial force from {cite(result.record.prestress.scheduleSource)}.
          {" "}Loss from {cite(result.record.prestress.lossSource)}.</p>
      </div>}
    </section>}
  </section>;
}
