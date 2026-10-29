import { z } from "zod";

/**
 * H-04: steady-state sensible heating and cooling loads, zone by zone, from inputs the designer
 * types and cites. Nothing here holds weather data, U-values, air properties, gains or a standard:
 *   UA (W/K)              = sum of element area (m2) x U-value (W/m2K)
 *   heating (W)           = UA x (winter indoor - winter outdoor) + air heat capacity (J/(L.K)) x ventilation (L/s) x the same difference
 *   cooling, sensible (W) = UA x (summer outdoor - summer indoor) + air heat capacity x ventilation x that difference + internal gains + solar gains
 * Latent load, solar geometry, thermal mass, infiltration models and part-load are not included.
 */

const text = z.string().max(1000);
const operandForm = z.object({ value: z.string().max(80), sourceReference: text }).strict();
const elementForm = z.object({ elementId: text, area: operandForm, uValue: operandForm }).strict();
const zoneForm = z.object({
  zoneId: text, winterIndoorC: operandForm, summerIndoorC: operandForm,
  elements: z.array(elementForm).max(500),
  ventilationLs: operandForm, internalGainsW: operandForm, solarGainsW: operandForm,
  benchmarkHeatingW: operandForm, benchmarkCoolingW: operandForm, benchmarkTolerancePercent: operandForm,
}).strict();
export const hvacLoadsFormSchema = z.object({
  winterOutdoorC: operandForm, summerOutdoorC: operandForm, airHeatCapacity: operandForm,
  zones: z.array(zoneForm).max(200),
}).strict();
export type HvacLoadsForm = z.infer<typeof hvacLoadsFormSchema>;
type OperandForm = z.infer<typeof operandForm>;

const empty = (): OperandForm => ({ value: "", sourceReference: "" });
export const createEmptyLoadElement = (): HvacLoadsForm["zones"][number]["elements"][number] => ({ elementId: "", area: empty(), uValue: empty() });
export const createEmptyLoadZone = (): HvacLoadsForm["zones"][number] => ({ zoneId: "", winterIndoorC: empty(), summerIndoorC: empty(), elements: [createEmptyLoadElement()],
  ventilationLs: empty(), internalGainsW: empty(), solarGainsW: empty(), benchmarkHeatingW: empty(), benchmarkCoolingW: empty(), benchmarkTolerancePercent: empty() });
export const createEmptyHvacLoads = (): HvacLoadsForm => ({ winterOutdoorC: empty(), summerOutdoorC: empty(), airHeatCapacity: empty(), zones: [] });

type Cited = { value: number; sourceReference: string };
function cited(form: OperandForm, label: string, kind: "positive" | "nonnegative" | "signed"): Cited {
  const raw = form.value.trim();
  if (raw === "") throw Error(`${label}: enter the value.`);
  const pattern = kind === "signed" ? /^-?(?:\d+(?:\.\d*)?|\.\d+)$/ : /^(?:\d+(?:\.\d*)?|\.\d+)$/;
  if (!pattern.test(raw)) throw Error(`${label}: enter a plain decimal number.`);
  const value = Number(raw);
  if (!Number.isFinite(value) || Math.abs(value) > 1_000_000_000) throw Error(`${label}: the value is outside the supported range.`);
  if (kind === "positive" && !(value > 0)) throw Error(`${label}: enter a value greater than zero.`);
  const sourceReference = form.sourceReference.trim();
  if (sourceReference === "") throw Error(`${label}: enter the source reference for this value.`);
  return { value, sourceReference };
}
function optionalCited(form: OperandForm, label: string, kind: "positive" | "nonnegative"): Cited | null {
  if (form.value.trim() === "" && form.sourceReference.trim() === "") return null;
  return cited(form, label, kind);
}
const blankOperand = (form: OperandForm) => form.value.trim() === "" && form.sourceReference.trim() === "";

export type HvacLoadIssue =
  | { kind: "no-heating-temperature-difference"; zoneId: string; indoorC: number; outdoorC: number }
  | { kind: "load-differs-from-benchmark"; zoneId: string; load: "heating" | "cooling"; computedW: number; benchmarkW: number; differencePercent: number; tolerancePercent: number };

const round = (value: number, places: number) => Math.round(value * 10 ** places) / 10 ** places;

/** Nothing entered returns null. Otherwise every started row is checked strictly and the first
 * problem throws an Error with a plain sentence. */
export function calculateHvacLoadsForm(input: unknown) {
  const form = hvacLoadsFormSchema.parse(input);
  const started = !blankOperand(form.winterOutdoorC) || !blankOperand(form.summerOutdoorC) || !blankOperand(form.airHeatCapacity) || form.zones.length > 0;
  if (!started) return null;
  if (form.zones.length === 0) throw Error("Loads: add a zone.");
  const winter = cited(form.winterOutdoorC, "Winter outdoor design temperature", "signed");
  const summer = cited(form.summerOutdoorC, "Summer outdoor design temperature", "signed");
  const capacity = cited(form.airHeatCapacity, "Air heat capacity", "positive");
  const issues: HvacLoadIssue[] = [];

  const zones = form.zones.map((zone, zoneIndex) => {
    const label = `Zone ${zoneIndex + 1}`;
    const zoneId = zone.zoneId.trim();
    if (zoneId === "") throw Error(`${label}: enter the zone name.`);
    const winterIndoor = cited(zone.winterIndoorC, `${label} winter indoor temperature`, "signed");
    const summerIndoor = cited(zone.summerIndoorC, `${label} summer indoor temperature`, "signed");
    const elements = zone.elements.filter(element => !(element.elementId.trim() === "" && blankOperand(element.area) && blankOperand(element.uValue))).map((element, index) => {
      const elementLabel = `${label} element ${index + 1}`;
      if (element.elementId.trim() === "") throw Error(`${elementLabel}: enter the element name.`);
      return { elementId: element.elementId.trim(), area: cited(element.area, `${elementLabel} area`, "positive"), uValue: cited(element.uValue, `${elementLabel} U-value`, "positive") };
    });
    if (elements.length === 0) throw Error(`${label}: add at least one wall, roof, floor or window.`);
    const ventilation = optionalCited(zone.ventilationLs, `${label} ventilation`, "nonnegative");
    const internal = optionalCited(zone.internalGainsW, `${label} internal gains`, "nonnegative");
    const solar = optionalCited(zone.solarGainsW, `${label} solar gains`, "nonnegative");
    const ua = elements.reduce((sum, element) => sum + element.area.value * element.uValue.value, 0);
    const airPerK = capacity.value * (ventilation?.value ?? 0);

    const heatingDelta = winterIndoor.value - winter.value;
    let heating: { deltaK: number; fabricW: number; ventilationW: number; totalW: number } | null = null;
    if (heatingDelta > 0) {
      const fabricW = round(ua * heatingDelta, 6), ventilationW = round(airPerK * heatingDelta, 6);
      heating = { deltaK: round(heatingDelta, 6), fabricW, ventilationW, totalW: round(fabricW + ventilationW, 6) };
    } else issues.push({ kind: "no-heating-temperature-difference", zoneId, indoorC: winterIndoor.value, outdoorC: winter.value });

    const coolingDelta = summer.value - summerIndoor.value;
    const fabricC = round(ua * coolingDelta, 6), ventilationC = round(airPerK * coolingDelta, 6);
    const cooling = { deltaK: round(coolingDelta, 6), fabricW: fabricC, ventilationW: ventilationC, internalW: internal?.value ?? 0, solarW: solar?.value ?? 0,
      totalW: round(fabricC + ventilationC + (internal?.value ?? 0) + (solar?.value ?? 0), 6) };

    // The benchmark: a case the designer cites, with its tolerance. Not comparable without one. Each
    // comparison carries its own benchmark's source, so a cooling row never borrows the heating citation.
    const benchHeating = optionalCited(zone.benchmarkHeatingW, `${label} benchmark heating`, "positive");
    const benchCooling = optionalCited(zone.benchmarkCoolingW, `${label} benchmark cooling`, "positive");
    const tolerance = optionalCited(zone.benchmarkTolerancePercent, `${label} benchmark tolerance`, "positive");
    const compare = (load: "heating" | "cooling", computed: number | null, bench: Cited | null) => {
      if (bench === null) return { computedW: computed, benchmarkW: null, differencePercent: null, status: "not-checked" as const, sourceReference: null };
      if (tolerance === null || computed === null) return { computedW: computed, benchmarkW: bench.value, differencePercent: null, status: "not-comparable" as const, sourceReference: bench.sourceReference };
      const differencePercent = Math.abs(computed - bench.value) / bench.value * 100;
      const within = differencePercent <= tolerance.value + 1e-9;
      if (!within) issues.push({ kind: "load-differs-from-benchmark", zoneId, load, computedW: computed, benchmarkW: bench.value, differencePercent: round(differencePercent, 2), tolerancePercent: tolerance.value });
      return { computedW: computed, benchmarkW: bench.value, differencePercent, status: within ? "matches" as const : "differs" as const, sourceReference: bench.sourceReference };
    };
    const benchmark = benchHeating === null && benchCooling === null ? null : {
      heating: compare("heating", heating?.totalW ?? null, benchHeating),
      cooling: compare("cooling", cooling.totalW, benchCooling),
      tolerancePercent: tolerance?.value ?? null,
      toleranceSourceReference: tolerance?.sourceReference ?? null,
    };
    return { zoneId, uaWPerK: round(ua, 6), heating, cooling, ventilationStated: ventilation !== null, benchmark,
      elements: elements.map(element => ({ elementId: element.elementId, areaM2: element.area.value, uValue: element.uValue.value, uaWPerK: round(element.area.value * element.uValue.value, 6), source: element.uValue.sourceReference })) };
  });

  const heatingKnown = zones.every(zone => zone.heating !== null);
  return {
    status: "draft-unverified" as const,
    weather: { winterOutdoorC: winter.value, summerOutdoorC: summer.value, source: winter.sourceReference === summer.sourceReference ? winter.sourceReference : `${winter.sourceReference}; ${summer.sourceReference}` },
    airHeatCapacity: { value: capacity.value, source: capacity.sourceReference },
    zones,
    totals: { heatingW: heatingKnown ? round(zones.reduce((sum, zone) => sum + zone.heating!.totalW, 0), 6) : null, coolingW: round(zones.reduce((sum, zone) => sum + zone.cooling.totalW, 0), 6) },
    issues,
    formula: "heating = (sum of U x A + air heat capacity x ventilation) x (indoor - outdoor); sensible cooling = (sum of U x A + air heat capacity x ventilation) x (outdoor - indoor) + internal gains + solar gains",
    exclusions: ["latent load", "solar geometry and shading", "thermal mass and time lag", "infiltration models", "part-load and diversity", "any standard's design conditions"] as const,
  };
}

export function evaluateHvacLoadsForm(form: unknown): { result: ReturnType<typeof calculateHvacLoadsForm>; error: string } {
  try { return { result: calculateHvacLoadsForm(form), error: "" }; }
  catch (failure) { return { result: null, error: failure instanceof Error ? failure.message : "The loads could not be calculated." }; }
}
