import { calculateStructuralForm, structuralFormSchema, type StructuralForm, type StructuralFormResult } from "./structuralForm.ts";

/**
 * S-14: the calculation record of the structural worksheet. It keeps, for each check that ran,
 * the inputs as entered with their sources, the equations and units the check uses, the
 * worksheet version and the check's own ruleset version, and the results; and a review by a
 * typed reviewer bound to a fingerprint of the inputs, so that any later change to an input puts
 * the review out of date. It describes draft arithmetic, not a design or a member check.
 */
export const STRUCTURAL_WORKSHEET_VERSION = "x-ray-structural-worksheet-1 (2026-10-28)";

const EQUATIONS: Record<string, { title: string; equations: string[]; units: string[] }> = {
  "structural-member-schedule-v1": { title: "Member schedule",
    equations: ["total length (m) = sum of member lengths (m) for each section", "order length (m) = total length rounded up to a whole metre", "mass (kg) = total length (m) x mass per metre (kg/m)"],
    units: ["length: m", "mass per metre: kg/m", "mass: kg"] },
  "structural-bar-schedule-v1": { title: "Bar schedule",
    equations: ["length for a mark (m) = bar count x cut length (m)", "order length (m) = total length for a diameter rounded up to a whole metre", "mass (kg) = total length (m) x mass per metre for that diameter (kg/m)"],
    units: ["bar diameter: mm", "length: m", "mass per metre: kg/m", "mass: kg"] },
  "structural-load-combinations-v1": { title: "Load combinations",
    equations: ["a mass case's value (kN) = mass (kg) x gravity (m/s2) / 1000 (mass x gravity is in N; 1 kN = 1000 N)", "combination value = sum of factor x case value, in the cases' common unit"],
    units: ["case values: the unit the user states for each case (one unit per combination)", "a mass case: kN (mass x gravity in N, divided by 1000)", "mass: kg", "gravity: m/s2"] },
  "structural-model-connectivity-v1": { title: "Model connectivity",
    equations: ["member length (m) = straight distance between its two node positions (m)", "a model is connected when every node can be reached from every other through members"],
    units: ["coordinates: m", "length: m"] },
};

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value !== null && typeof value === "object") return `{${Object.entries(value).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
  return JSON.stringify(value);
}

/** The four schedule and connectivity calculations share this change fingerprint (FNV-1a, 64 bit).
 * The separate specialist studies have their own results and are outside this review. */
export function structuralFingerprint(form: unknown): string {
  const {
    calculated: _calculated, review: _review, modalStudy: _modal,
    steelMemberCheck: _steel, concreteMember: _concrete, materialMethodCheck: _materials,
    connectionDemand: _connections, foundationInteraction: _foundation, retainingStages: _retaining,
    sectionRevisionLibrary: _library, loadContributions: _contributions, barDrawingComparison: _barDrawing, ...inputs
  } = structuralFormSchema.parse(form);
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(canonical(inputs))) { hash ^= BigInt(byte); hash = (hash * 0x100000001b3n) & 0xffffffffffffffffn; }
  return hash.toString(16).padStart(16, "0");
}

const hasResult = (result: StructuralFormResult) => Object.values(result).some(value => value !== null);

/** Records that the named person checked exactly these inputs. The name is typed, not a signed-in
 * identity. Throws a plain sentence when there is nothing calculable or a name or date is missing. */
export function recordStructuralReview(form: StructuralForm, reviewer: string, reviewedAt: string): StructuralForm {
  if (!hasResult(calculateStructuralForm(form))) throw Error("Enter the figures before recording a check.");
  if (reviewer.trim() === "") throw Error("Enter the reviewer's name before recording a check.");
  if (reviewedAt.trim() === "") throw Error("Enter the check date before recording a check.");
  return { ...form, review: { reviewer: reviewer.trim(), reviewedAt: reviewedAt.trim(), fingerprint: structuralFingerprint(form) } };
}

const n = (value: number | null, places = 3) => value === null ? "unknown" : String(Number(value.toFixed(places)));
const src = (reference: string) => reference.trim() ? ` [${reference.trim()}]` : "";
const blank = (value: string) => value.trim() === "";

/** A whole number of 10^-places units written as a plain decimal, trailing zeros dropped: exact, no floating point. */
function decimal(units: bigint, places: number): string {
  const negative = units < 0n, digits = (negative ? -units : units).toString().padStart(places + 1, "0");
  const whole = digits.slice(0, digits.length - places), fraction = digits.slice(digits.length - places).replace(/0+$/, "");
  return `${negative ? "-" : ""}${whole}${fraction ? `.${fraction}` : ""}`;
}
/** A mass case as the record shows it: mass x gravity in N, then / 1000 into the kN the case and its combinations use.
 * The worksheet accepts at most three decimals for each (loadCombinations.ts), so the product is exact in thousandths
 * squared, the same integers loadCombinations.ts sums. */
function massCaseLine(massKg: string, gravityMPerS2: string): string {
  const milli = (value: string) => BigInt(Math.round(Number(value) * 1000));
  const product = milli(massKg) * milli(gravityMPerS2); // N in units of 1e-6, kN in units of 1e-9
  return `mass ${massKg} kg x gravity ${gravityMPerS2} m/s2 = ${decimal(product, 6)} N = ${decimal(product, 9)} kN`;
}

export function buildStructuralCalculationRecord(form: StructuralForm, result: StructuralFormResult) {
  const parsed = structuralFormSchema.parse(form);
  const fingerprint = structuralFingerprint(parsed);
  const calculations: { ruleset: string; title: string; equations: string[]; units: string[]; inputs: string[]; results: string[] }[] = [];
  const add = (ruleset: string, inputs: string[], results: string[]) => calculations.push({ ruleset, ...EQUATIONS[ruleset], inputs, results });

  if (result.memberSchedule) add(result.memberSchedule.ruleset,
    [...parsed.sections.filter(s => !blank(s.sectionId)).map(s => `Section ${s.sectionId.trim()} (${s.description.trim()}): ${s.massKgPerM && !blank(s.massKgPerM.value) ? `mass per metre ${s.massKgPerM.value.trim()} kg/m${src(s.massKgPerM.sourceReference)}` : "mass per metre not supplied"}`),
      ...parsed.members.filter(m => !blank(m.memberId)).map(m => `Member ${m.memberId.trim()}: section ${m.sectionId.trim()}, length ${m.length.value.trim()} m${src(m.length.sourceReference)}`)],
    result.memberSchedule.bySection.map(row => `${row.sectionId}: ${row.memberCount} members, total ${n(row.totalLengthM)} m, order ${row.orderLengthM} m, mass ${row.massKg === null ? "unknown" : `${n(row.massKg)} kg`}`));
  if (result.barSchedule) add(result.barSchedule.ruleset,
    [...parsed.barLibrary.filter(b => !blank(b.diameterMm)).map(b => `Bar diameter ${b.diameterMm.trim()} mm: mass per metre ${b.massKgPerM.value.trim()} kg/m${src(b.massKgPerM.sourceReference)}`),
      ...parsed.bars.filter(b => !blank(b.mark)).map(b => `Mark ${b.mark.trim()}: ${b.count.trim()} bars of ${b.diameterMm.trim()} mm, cut length ${b.cutLength.value.trim()} m${src(b.cutLength.sourceReference)}`)],
    result.barSchedule.byDiameter.map(row => `${row.diameterMm} mm: ${row.barCount} bars, total ${n(row.totalLengthM)} m, order ${row.orderLengthM} m, mass ${row.massKg === null ? "unknown" : `${n(row.massKg)} kg`}`));
  if (result.loadCombinations) add(result.loadCombinations.ruleset,
    [...parsed.loadCases.filter(c => !blank(c.caseId)).map(c => `Case ${c.caseId.trim()} (${c.description.trim()}): ${blank(c.magnitude) ? massCaseLine(c.massKg.trim(), c.gravityMPerS2.trim()) : `${c.magnitude.trim()} ${c.unit.trim()}`}${src(c.sourceReference)}`),
      ...parsed.combinationFactors.filter(f => !blank(f.combinationId)).map(f => `Combination ${f.combinationId.trim()}: case ${f.caseId.trim()} x factor ${f.factor.value.trim()}${src(f.factor.sourceReference)}`)],
    result.loadCombinations.combinations.map(row => `${row.combinationId}: ${row.value === null ? "unknown" : `${n(row.value)} ${row.unit ?? ""}`.trim()}`));
  if (result.modelConnectivity) add(result.modelConnectivity.ruleset,
    [...parsed.modelNodes.filter(m => !blank(m.nodeId)).map(m => `Node ${m.nodeId.trim()} at (${m.x.trim()}, ${m.y.trim()}, ${m.z.trim()}) m`),
      ...parsed.modelMembers.filter(m => !blank(m.memberId)).map(m => `Member ${m.memberId.trim()}: ${m.startNodeId.trim()} to ${m.endNodeId.trim()}`)],
    [`${result.modelConnectivity.nodeCount} nodes, ${result.modelConnectivity.memberCount} members, ${result.modelConnectivity.componentCount} connected part${result.modelConnectivity.componentCount === 1 ? "" : "s"}, total member length ${n(result.modelConnectivity.totalMemberLength)} m`]);

  const review = parsed.review ?? null;
  return {
    worksheetVersion: STRUCTURAL_WORKSHEET_VERSION,
    fingerprint,
    calculations,
    review: review === null ? { status: "not-reviewed" as const, reviewer: null, reviewedAt: null }
      : { status: review.fingerprint === fingerprint ? "reviewed" as const : "review-out-of-date" as const, reviewer: review.reviewer, reviewedAt: review.reviewedAt },
  };
}
export type StructuralCalculationRecord = ReturnType<typeof buildStructuralCalculationRecord>;

/** The record as a plain ASCII text report, for download and filing. */
export function structuralReportText(record: StructuralCalculationRecord): string {
  const ascii = (line: string) => line.replace(/[^\x20-\x7e]/g, "?");
  const lines = ["Structural calculation record", "Draft arithmetic over the values supplied. Not a design, a member check or a compliance statement. No standard is encoded.",
    `Worksheet version: ${record.worksheetVersion}`, `Input fingerprint: ${record.fingerprint}`,
    record.review.status === "reviewed" ? `Reviewed by ${record.review.reviewer} on ${record.review.reviewedAt} (typed name, not a verified sign-in), against these exact inputs.`
      : record.review.status === "review-out-of-date" ? `Review out of date: ${record.review.reviewer} on ${record.review.reviewedAt} checked different inputs.` : "Not reviewed.", ""];
  for (const calc of record.calculations) {
    lines.push(`== ${calc.title}`, `Ruleset: ${calc.ruleset}`, "Inputs:", ...calc.inputs.map(line => `  ${line}`), "Equations:", ...calc.equations.map(line => `  ${line}`), "Units:", ...calc.units.map(line => `  ${line}`), "Results:", ...calc.results.map(line => `  ${line}`), "");
  }
  return lines.map(ascii).join("\n");
}
