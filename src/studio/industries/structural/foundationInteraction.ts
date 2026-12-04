import { z } from "zod";
import { STRUCTURAL_ESTIMATE_LABEL } from "./structuralPolicy.ts";

const text = z.string().max(240);
const numericText = z.string().max(32);
const sourceSchema = z.object({ reference: text, revision: text }).strict();
const loadModel = z.enum(["", "central vertical compression", "equal axial compression", "other"]);
const pressureBasis = z.enum(["", "gross", "net"]);

const foundationInputs = z.object({
  family: z.enum(["spread", "pile group"]), unitSystem: z.literal("kN, m², kPa, mm"),
  foundationId: text, memberId: text, loadCase: text, loadSource: sourceSchema, loadChecked: z.boolean(),
  serviceLoadKn: numericText, layoutSource: sourceSchema, groundCondition: text, geotechReport: sourceSchema,
  reportFoundationId: text, reportLoadCase: text, loadModel, reportModel: loadModel, supportLocator: text,
  loadBasis: pressureBasis, reportBasis: pressureBasis, areaM2: numericText, bearingLimitKpa: numericText,
  pileCount: numericText, layoutPileSpec: text, reportPileSpec: text, pileLimitKn: numericText,
  settlementLocator: text, settlementLimitLocator: text,
  settlementMethod: z.enum(["", "listed loads only", "linear between listed loads"]),
  lowerLoadKn: numericText, upperLoadKn: numericText, lowerSettlementMm: numericText,
  upperSettlementMm: numericText, settlementLimitMm: numericText,
}).strict();
const reviewText = z.string().max(1000);
export const foundationInteractionDraftSchema = foundationInputs.extend({
  calculated: z.boolean(),
  // Older supplied-data records can be opened and explicitly linked to a project's reviewed schedule.
  binding: z.object({ projectId: reviewText, fingerprint: reviewText, reviewer: reviewText, reviewedAt: reviewText,
    inputs: foundationInputs }).strict().nullable().optional(),
}).strict();

export type FoundationInteractionDraft = z.infer<typeof foundationInteractionDraftSchema>;
type Source = z.infer<typeof sourceSchema>;

export function createEmptyFoundationInteractionDraft(): FoundationInteractionDraft {
  const emptySource = () => ({ reference: "", revision: "" });
  return {
    family: "spread", unitSystem: "kN, m², kPa, mm",
    foundationId: "", memberId: "", loadCase: "", loadSource: emptySource(), loadChecked: false,
    serviceLoadKn: "", layoutSource: emptySource(), groundCondition: "", geotechReport: emptySource(),
    reportFoundationId: "", reportLoadCase: "", loadModel: "", reportModel: "", supportLocator: "",
    loadBasis: "", reportBasis: "", areaM2: "", bearingLimitKpa: "", pileCount: "", layoutPileSpec: "",
    reportPileSpec: "", pileLimitKn: "", settlementLocator: "", settlementLimitLocator: "", settlementMethod: "",
    lowerLoadKn: "", upperLoadKn: "", lowerSettlementMm: "", upperSettlementMm: "", settlementLimitMm: "", calculated: false, binding: null,
  };
}

function required(input: string, name: string) {
  const value = input.trim();
  if (!value) throw Error("Enter " + name + ".");
  return value;
}

function source(value: Source, label: string): Source {
  return { reference: required(value.reference, label + " reference"), revision: required(value.revision, label + " revision") };
}

// Keep nonnegative source quantities in thousandths. Cross products preserve comparisons at very close boundaries.
function thousandths(raw: string, label: string, positive = false): bigint {
  const value = raw.trim();
  if (!/^(?:\d{1,9}(?:\.\d{0,3})?|\.\d{1,3})$/.test(value)) {
    throw Error("Enter " + label + " in the stated units with up to nine whole and three decimal digits.");
  }
  const [whole, decimals = ""] = value.split(".");
  const units = BigInt(whole || "0") * 1000n + BigInt(decimals.padEnd(3, "0"));
  if (positive && units === 0n) throw Error(label + " must be greater than zero.");
  return units;
}

function exact(numerator: bigint, denominator: bigint): string {
  const scaled = numerator * 1_000_000n;
  if (scaled % denominator === 0n) {
    const value = scaled / denominator;
    const absolute = value < 0n ? -value : value;
    const fraction = String(absolute % 1_000_000n).padStart(6, "0").replace(/0+$/, "");
    return (value < 0n ? "-" : "") + String(absolute / 1_000_000n) + (fraction ? "." + fraction : "");
  }
  let a = numerator < 0n ? -numerator : numerator;
  let b = denominator;
  while (b > 0n) [a, b] = [b, a % b];
  return String(numerator / a) + "/" + String(denominator / a);
}

const fromMilli = (value: bigint) => exact(value, 1000n);

function againstMaximum(numerator: bigint, denominator: bigint, maxMilli: bigint) {
  const difference = maxMilli * denominator - numerator * 1000n;
  return { actual: exact(numerator, denominator), maximum: fromMilli(maxMilli),
    margin: exact(difference, denominator * 1000n),
    relation: difference > 0n ? "below" : difference < 0n ? "above" : "equal to" };
}

function checkSupport(draft: FoundationInteractionDraft, load: bigint) {
  const reportLocator = required(draft.supportLocator, "the bearing or pile table location");
  const requiredModel = draft.family === "spread" ? "central vertical compression" : "equal axial compression";
  if (draft.loadModel !== requiredModel || draft.reportModel !== requiredModel) {
    throw Error("The load record and geotechnical report must both declare " + requiredModel + " for this foundation.");
  }
  if (draft.family === "spread") {
    if (!draft.loadBasis || draft.loadBasis !== draft.reportBasis) throw Error("The load and report must specify the same gross or net pressure basis.");
    const area = thousandths(draft.areaM2, "the loaded plan area", true);
    const limit = thousandths(draft.bearingLimitKpa, "the reported bearing limit", true);
    return { kind: "spread" as const, label: "Mean service bearing pressure", unit: "kPa", reportLocator, model: requiredModel,
      basis: draft.loadBasis, areaM2: fromMilli(area), expression: fromMilli(load) + " kN / " + fromMilli(area) + " m²",
      ...againstMaximum(load, area, limit) };
  }
  const count = draft.pileCount.trim();
  if (!/^\d{1,9}$/.test(count) || BigInt(count) < 1n) throw Error("Enter a positive whole pile count of up to nine digits.");
  const layoutSpec = required(draft.layoutPileSpec, "the pile designation from the layout");
  const reportSpec = required(draft.reportPileSpec, "the pile designation from the report");
  if (layoutSpec !== reportSpec) throw Error("The pile designations on the layout and in the report must match.");
  const limit = thousandths(draft.pileLimitKn, "the reported axial service limit per pile", true);
  const piles = BigInt(count);
  return { kind: "pile group" as const, label: "Equal axial service load per pile", unit: "kN", reportLocator, model: requiredModel,
    pileCount: String(piles), pileSpec: layoutSpec, expression: fromMilli(load) + " kN / " + String(piles) + " piles",
    ...againstMaximum(load, 1000n * piles, limit) };
}

function checkSettlement(draft: FoundationInteractionDraft, load: bigint) {
  const tableLocator = required(draft.settlementLocator, "the whole-foundation settlement table location");
  const limitLocator = required(draft.settlementLimitLocator, "the settlement limit location");
  const method = required(draft.settlementMethod, "the method supported by the settlement table");
  const lowerLoad = thousandths(draft.lowerLoadKn, "the lower tabulated whole-foundation load");
  const upperLoad = thousandths(draft.upperLoadKn, "the upper tabulated whole-foundation load");
  const lowerSettlement = thousandths(draft.lowerSettlementMm, "settlement at the lower load");
  const upperSettlement = thousandths(draft.upperSettlementMm, "settlement at the upper load");
  const limit = thousandths(draft.settlementLimitMm, "the reported settlement limit");
  if (upperLoad <= lowerLoad) throw Error("Tabulated loads must have two distinct values in increasing order.");
  if (upperSettlement < lowerSettlement) throw Error("This worksheet supports nondecreasing settlement magnitudes only.");
  if (load < lowerLoad || load > upperLoad) throw Error("The applied load is outside the tabulated range. Extrapolation is unavailable.");
  const endpoint = load === lowerLoad || load === upperLoad;
  if (!endpoint && method !== "linear between listed loads") throw Error("The report must permit linear interpolation for a load between its listed points.");
  const span = upperLoad - lowerLoad;
  const numerator = lowerSettlement * span + (upperSettlement - lowerSettlement) * (load - lowerLoad);
  return { tableLocator, limitLocator, method, sourceOfValue: endpoint ? "listed load" : "linear interpolation", unit: "mm",
    lowerLoadKn: fromMilli(lowerLoad), upperLoadKn: fromMilli(upperLoad), lowerSettlementMm: fromMilli(lowerSettlement),
    upperSettlementMm: fromMilli(upperSettlement), ...againstMaximum(numerator, span * 1000n, limit) };
}

function evaluate(draft: FoundationInteractionDraft) {
  const foundationId = required(draft.foundationId, "the foundation identifier from the load record");
  const memberId = required(draft.memberId, "the member or support identifier from the load record");
  const loadCase = required(draft.loadCase, "the service load case");
  const loadSource = source(draft.loadSource, "the checked load record");
  if (!draft.loadChecked) throw Error("Confirm the member, foundation and service load against the cited record.");
  const layoutSource = source(draft.layoutSource, "the foundation layout");
  const geotechReport = source(draft.geotechReport, "the geotechnical report");
  const groundCondition = required(draft.groundCondition, "the ground and water condition in the report");
  const reportId = required(draft.reportFoundationId, "the report foundation identifier");
  const reportCase = required(draft.reportLoadCase, "the report service case");
  if (foundationId !== reportId || loadCase !== reportCase) throw Error("The report must identify the same foundation and service case as the load record.");
  const load = thousandths(draft.serviceLoadKn, "the total service compression load");
  const support = checkSupport(draft, load);
  const settlement = checkSettlement(draft, load);
  return { label: STRUCTURAL_ESTIMATE_LABEL, family: draft.family, unitSystem: draft.unitSystem, foundationId, memberId, loadCase,
    loadSource, layoutSource, geotechReport, groundCondition, serviceLoadKn: fromMilli(load), support, settlement };
}

export function checkFoundationInteraction(input: unknown) {
  const parsed = foundationInteractionDraftSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Invalid foundation draft field " + (parsed.error.issues[0]?.path.join(".") || "record") + "." };
  try { return { ok: true as const, record: evaluate(parsed.data) }; }
  catch (error) { return { ok: false as const, error: error instanceof Error ? error.message : "The foundation record could not be checked." }; }
}
