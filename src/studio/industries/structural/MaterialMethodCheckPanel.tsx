import { STRUCTURAL_ESTIMATE_LABEL } from "./structuralPolicy.ts";
import {
  createEmptyMaterialMethodRecord, evaluateMaterialMethodCheck, materialEquations, materialQuantities, materialUnits,
  memberMaterials, type MaterialMethodCheckForm, type MaterialMethodRecord, type MemberMaterial,
} from "./materialMethodCheck.ts";

type Props = { value: MaterialMethodCheckForm; onChange: (value: MaterialMethodCheckForm) => void; disabled?: boolean };
const conditions: Record<MemberMaterial, string> = {
  Timber: "Timber grade and service condition",
  Masonry: "Masonry units, mortar and assembly",
  Composite: "Constituents and connection basis",
};

function choice<T extends string>(label: string, value: T | "", options: readonly T[], change: (value: T | "") => void) {
  return <label>{label}
    <select value={value} onChange={e => change(e.target.value as T | "")}>
      <option value="">Choose</option>
      {options.map(option => <option key={option}>{option}</option>)}
    </select>
  </label>;
}

const displayRatio = (value: number) => Number(value.toPrecision(8)).toString();

export function MaterialMethodCheckPanel({ value, onChange, disabled }: Props) {
  const material = value.material;
  const record = (material && value.records[material]) || createEmptyMaterialMethodRecord();
  const change = (patch: Partial<MaterialMethodRecord>) => {
    if (!material || disabled) return;
    onChange({ ...value, records: { ...value.records, [material]: { ...record, calculated: false, ...patch } } });
  };
  const input = (key: keyof Omit<MaterialMethodRecord, "calculated">, label: string, numeric = false) => <label>{label}
    <input value={record[key]} onChange={e => change({ [key]: e.target.value })}
      maxLength={numeric ? 80 : 1000} inputMode={numeric ? "decimal" : "text"} />
  </label>;
  const result = record.calculated ? evaluateMaterialMethodCheck(value) : null;

  return <fieldset disabled={disabled} data-material-method-check="true">
    <legend>Timber, masonry and composite checks</legend>
    <p className="industry-note">{STRUCTURAL_ESTIMATE_LABEL}. Record the method and limits that apply to each material. A licensed structural engineer must review the method and its applicability.</p>
    <div className="industry-fields">
      {choice("Material", material, memberMaterials, next => onChange({ ...value, material: next }))}
    </div>
    {material && <>
      <fieldset>
        <legend>{material} method</legend>
        <div className="industry-fields">
          {input("memberId", "Member ID")}
          {input("loadCase", "Load case or combination")}
          {input("condition", conditions[material])}
          {input("method", "Declared method")}
          {input("methodIssuer", "Method issuer or author")}
          {input("methodRevision", "Method edition or revision")}
          {input("methodSource", "Method source")}
          <label>Method limitations for this member
            <textarea value={record.limitations} maxLength={1000} rows={2} onChange={e => change({ limitations: e.target.value })} />
          </label>
        </div>
      </fieldset>
      <fieldset>
        <legend>Supplied check</legend>
        <div className="industry-fields">
          {choice("Capacity equation", record.equation, materialEquations, equation => change({ equation }))}
          {choice("Quantity type", record.quantity, materialQuantities, quantity => change({ quantity }))}
          {input("demand", "Demand magnitude", true)}
          {choice("Demand unit", record.demandUnit, materialUnits, demandUnit => change({ demandUnit }))}
          {input("demandSource", "Demand source")}
          {input("capacity", "Supplied capacity", true)}
          {choice("Capacity unit", record.capacityUnit, materialUnits, capacityUnit => change({ capacityUnit }))}
          {input("capacitySource", "Capacity source")}
          {(record.equation === "Capacity times supplied factor" || record.factor || record.factorSource) && <>
            {input("factor", "Capacity factor", true)}
            {input("factorSource", "Capacity factor source")}
          </>}
        </div>
      </fieldset>
      <div className="industry-actions"><button type="button" onClick={() => change({ calculated: true })}>Calculate material check</button></div>
    </>}
    {result?.status === "needs-input" && <ul role="alert" className="industry-error">
      {result.issues.map((issue, i) => <li key={i}>{issue}</li>)}
    </ul>}
    {result?.status === "draft-unverified" && <section className="industry-result" data-material-method-result="true" aria-label="Material method result" aria-live="polite">
      <h4>{result.material} · {result.memberId} · {result.loadCase}</h4>
      <p><strong>Declared method</strong> · {result.method} · {result.methodIssuer} · revision {result.methodRevision} · {result.methodSource}</p>
      <p><strong>{conditions[result.material]}</strong> · {result.condition}</p>
      <p><strong>Method limitations</strong> · <span style={{ whiteSpace: "pre-wrap" }}>{result.limitations}</span></p>
      <p><strong>{result.equation}</strong> · {result.capacity.value} {result.capacity.unit}
        {result.factor && <> × {result.factor.value} ≈ {displayRatio(result.effectiveCapacity)} {result.capacity.unit}</>}
      </p>
      <p><strong>Utilization</strong> · {result.demand.value} {result.demand.unit} / (
        {result.capacity.value} {result.capacity.unit}{result.factor && <> × {result.factor.value}</>}) ≈ {displayRatio(result.utilization)} · {result.relation} capacity</p>
      <p>Demand source · {result.demand.source}. Capacity source · {result.capacity.source}.
        {result.factor && <> Factor source · {result.factor.source}.</>}</p>
    </section>}
  </fieldset>;
}
