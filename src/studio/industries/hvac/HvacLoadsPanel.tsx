import { useId, useState } from "react";
import { HVAC_ESTIMATE_LABEL } from "./hvacPolicy.ts";
import { createEmptyHvacLoads, createEmptyLoadElement, createEmptyLoadZone, evaluateHvacLoadsForm, type HvacLoadsForm } from "./hvacLoads.ts";

type OperandForm = { value: string; sourceReference: string };
type Zone = HvacLoadsForm["zones"][number];
const w = (value: number | null) => value === null ? "None" : `${Number(value.toFixed(1))}`;
const issueText = (issue: ReturnType<typeof evaluateHvacLoadsForm>["result"] extends infer R ? R extends { issues: (infer I)[] } ? I : never : never) =>
  issue.kind === "no-heating-temperature-difference"
    ? `Zone ${issue.zoneId}: the winter design temperature (${issue.outdoorC} C) is not below the indoor temperature (${issue.indoorC} C), so there is no heating load to work out.`
    : `Zone ${issue.zoneId}: the computed ${issue.load} load of ${w(issue.computedW)} W differs from the benchmark ${issue.benchmarkW} W by ${issue.differencePercent}%, outside the ${issue.tolerancePercent}% tolerance.`;

/** H-04: steady-state sensible loads from typed, cited inputs, with a benchmark comparison. The
 * result is shown only after Calculate and disappears on any edit, so it never outlives its inputs. */
export function HvacLoadsPanel({ value, onChange, disabled }: { value: HvacLoadsForm | undefined; onChange: (next: HvacLoadsForm) => void; disabled: boolean }) {
  const prefix = useId();
  const loads = value ?? createEmptyHvacLoads();
  const [shown, setShown] = useState(false);
  const change = (next: HvacLoadsForm) => { setShown(false); onChange(next); };
  const evaluation = shown ? evaluateHvacLoadsForm(loads) : null;
  const setZone = (index: number, patch: Partial<Zone>) => change({ ...loads, zones: loads.zones.map((zone, i) => i === index ? { ...zone, ...patch } : zone) });
  const operand = (id: string, label: string, current: OperandForm, set: (next: OperandForm) => void) => <div className="industry-fields" key={id}>
    <label htmlFor={`${prefix}-${id}-v`}>{label}<input id={`${prefix}-${id}-v`} inputMode="decimal" value={current.value} onChange={e => set({ ...current, value: e.target.value })} /></label>
    <label htmlFor={`${prefix}-${id}-r`}>{label} source reference<input id={`${prefix}-${id}-r`} value={current.sourceReference} onChange={e => set({ ...current, sourceReference: e.target.value })} /></label>
  </div>;
  const result = evaluation?.result ?? null;

  return <section className="hvac-loads" aria-label="Heating and cooling loads">
    <h3>Heating and cooling loads</h3>
    <p className="industry-note">{HVAC_ESTIMATE_LABEL}. Steady-state sensible loads from the design temperatures, U-values, areas, airflow and gains you enter and cite. No weather data, U-value, air property or standard is built in.</p>
    <fieldset disabled={disabled}><legend>Weather input and air property</legend>
      {operand("winter", "Winter outdoor design temperature (C)", loads.winterOutdoorC, next => change({ ...loads, winterOutdoorC: next }))}
      {operand("summer", "Summer outdoor design temperature (C)", loads.summerOutdoorC, next => change({ ...loads, summerOutdoorC: next }))}
      {operand("air", "Air heat capacity (J per litre per K)", loads.airHeatCapacity, next => change({ ...loads, airHeatCapacity: next }))}
    </fieldset>
    {loads.zones.map((zone, zi) => <fieldset key={zi} disabled={disabled}><legend>Load zone {zi + 1}</legend>
      <label htmlFor={`${prefix}-z${zi}`}>Load zone {zi + 1} name<input id={`${prefix}-z${zi}`} value={zone.zoneId} onChange={e => setZone(zi, { zoneId: e.target.value })} /></label>
      {operand(`z${zi}-wi`, `Load zone ${zi + 1} winter indoor (C)`, zone.winterIndoorC, next => setZone(zi, { winterIndoorC: next }))}
      {operand(`z${zi}-si`, `Load zone ${zi + 1} summer indoor (C)`, zone.summerIndoorC, next => setZone(zi, { summerIndoorC: next }))}
      {zone.elements.map((element, ei) => <fieldset key={ei}><legend>Load zone {zi + 1} element {ei + 1}</legend>
        <label htmlFor={`${prefix}-z${zi}e${ei}`}>Load zone {zi + 1} element {ei + 1} name<input id={`${prefix}-z${zi}e${ei}`} value={element.elementId} onChange={e => setZone(zi, { elements: zone.elements.map((x, j) => j === ei ? { ...x, elementId: e.target.value } : x) })} /></label>
        {operand(`z${zi}e${ei}-a`, `Load zone ${zi + 1} element ${ei + 1} area (m2)`, element.area, next => setZone(zi, { elements: zone.elements.map((x, j) => j === ei ? { ...x, area: next } : x) }))}
        {operand(`z${zi}e${ei}-u`, `Load zone ${zi + 1} element ${ei + 1} U-value (W/m2K)`, element.uValue, next => setZone(zi, { elements: zone.elements.map((x, j) => j === ei ? { ...x, uValue: next } : x) }))}
        <button type="button" onClick={() => setZone(zi, { elements: zone.elements.filter((_, j) => j !== ei) })}>Remove load zone {zi + 1} element {ei + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={zone.elements.length >= 500} onClick={() => setZone(zi, { elements: [...zone.elements, createEmptyLoadElement()] })}>Add element to load zone {zi + 1}</button></div>
      {operand(`z${zi}-v`, `Load zone ${zi + 1} ventilation (L/s, optional)`, zone.ventilationLs, next => setZone(zi, { ventilationLs: next }))}
      {operand(`z${zi}-ig`, `Load zone ${zi + 1} internal gains (W, optional)`, zone.internalGainsW, next => setZone(zi, { internalGainsW: next }))}
      {operand(`z${zi}-sg`, `Load zone ${zi + 1} solar gains (W, optional)`, zone.solarGainsW, next => setZone(zi, { solarGainsW: next }))}
      {operand(`z${zi}-bh`, `Load zone ${zi + 1} benchmark heating (W, optional)`, zone.benchmarkHeatingW, next => setZone(zi, { benchmarkHeatingW: next }))}
      {operand(`z${zi}-bc`, `Load zone ${zi + 1} benchmark cooling (W, optional)`, zone.benchmarkCoolingW, next => setZone(zi, { benchmarkCoolingW: next }))}
      {operand(`z${zi}-bt`, `Load zone ${zi + 1} benchmark tolerance (%)`, zone.benchmarkTolerancePercent, next => setZone(zi, { benchmarkTolerancePercent: next }))}
      <button type="button" onClick={() => change({ ...loads, zones: loads.zones.filter((_, i) => i !== zi) })}>Remove load zone {zi + 1}</button>
    </fieldset>)}
    <div className="industry-actions">
      <button type="button" disabled={disabled || loads.zones.length >= 200} onClick={() => change({ ...loads, zones: [...loads.zones, createEmptyLoadZone()] })}>Add load zone</button>
      <button type="button" disabled={disabled} onClick={() => setShown(true)}>Calculate loads</button>
    </div>
    {evaluation?.error && <p role="alert" className="industry-error">{evaluation.error}</p>}
    {result && <section className="industry-result" aria-label="Heating and cooling load result">
      <p><strong>{HVAC_ESTIMATE_LABEL}</strong></p>
      <p className="industry-note">Weather input: winter {result.weather.winterOutdoorC} C, summer {result.weather.summerOutdoorC} C ({result.weather.source}). Air heat capacity {result.airHeatCapacity.value} J/(L.K) ({result.airHeatCapacity.source}).</p>
      <div className="industry-table-wrap" role="region" tabIndex={0} aria-label="Zone loads, scroll horizontally"><table style={{ whiteSpace: "nowrap" }}><caption>Sensible loads per zone (W)</caption>
        <thead><tr><th>Zone</th><th>UA (W/K)</th><th>Heating dT (K)</th><th>Heating fabric</th><th>Heating ventilation</th><th>Heating total</th><th>Cooling dT (K)</th><th>Cooling fabric</th><th>Cooling ventilation</th><th>Gains</th><th>Cooling total</th></tr></thead>
        <tbody>{result.zones.map(zone => <tr key={zone.zoneId}><th>{zone.zoneId}</th><td>{w(zone.uaWPerK)}</td>
          <td>{zone.heating ? w(zone.heating.deltaK) : "None"}</td><td>{zone.heating ? w(zone.heating.fabricW) : "None"}</td><td>{zone.heating ? w(zone.heating.ventilationW) : "None"}</td><td>{zone.heating ? w(zone.heating.totalW) : "None"}</td>
          <td>{w(zone.cooling.deltaK)}</td><td>{w(zone.cooling.fabricW)}</td><td>{w(zone.cooling.ventilationW)}</td><td>{w(zone.cooling.internalW + zone.cooling.solarW)}</td><td>{w(zone.cooling.totalW)}</td></tr>)}</tbody>
        <tfoot><tr><th>Total</th><td></td><td></td><td></td><td></td><td>{w(result.totals.heatingW)}</td><td></td><td></td><td></td><td></td><td>{w(result.totals.coolingW)}</td></tr></tfoot>
      </table></div>
      {result.zones.some(zone => zone.benchmark) && <div className="industry-table-wrap" role="region" tabIndex={0} aria-label="Benchmark comparison, scroll horizontally"><table style={{ whiteSpace: "nowrap" }}><caption>Against the benchmark</caption>
        <thead><tr><th>Zone</th><th>Load</th><th>Computed (W)</th><th>Benchmark (W)</th><th>Difference</th><th>Tolerance</th><th>Result</th><th>Benchmark source</th></tr></thead>
        <tbody>{result.zones.flatMap(zone => zone.benchmark ? (["heating", "cooling"] as const).filter(load => zone.benchmark![load].status !== "not-checked").map(load => { const c = zone.benchmark![load]; return <tr key={`${zone.zoneId}-${load}`}><th>{zone.zoneId}</th><td>{load === "heating" ? "Heating" : "Cooling"}</td><td>{w(c.computedW)}</td><td>{c.benchmarkW}</td><td>{c.differencePercent === null ? "" : `${Number(c.differencePercent.toFixed(2))}%`}</td><td>{zone.benchmark!.tolerancePercent === null ? "Not stated" : `${zone.benchmark!.tolerancePercent}% (${zone.benchmark!.toleranceSourceReference})`}</td><td>{{ matches: "Matches", differs: "Differs", "not-comparable": "Not comparable" }[c.status as "matches" | "differs" | "not-comparable"]}</td><td>{c.sourceReference}</td></tr>; }) : [])}</tbody>
      </table></div>}
      {result.issues.length ? <ul>{result.issues.map((issue, i) => <li key={i}>{issueText(issue)}</li>)}</ul> : <p className="industry-note">No issues reported by this check.</p>}
      <p className="industry-note">{result.formula}. Not included: {result.exclusions.join(", ")}.</p>
    </section>}
  </section>;
}
