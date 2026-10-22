import { z } from "zod";
import { pipeScheduleInputSchema, calculatePipeScheduleDraft } from "./pipeSchedule.ts";
import { fixtureDemandInputSchema, calculateFixtureDemandDraft } from "./fixtureDemand.ts";
import { pipeFlowCheckInputSchema, calculatePipeFlowCheckDraft } from "./pipeFlowCheck.ts";
import { drainageFallsInputSchema, checkDrainageFallsDraft } from "./drainageFalls.ts";
import { roofCatchmentInputSchema, calculateRoofCatchmentDraft } from "./roofCatchment.ts";
import { plumbingNetworkInputSchema, checkPlumbingNetworkDraft } from "./networkConnectivity.ts";
import { gasSupplyInputSchema, calculateGasSupplyDraft } from "./gasSupply.ts";
import { processServiceInputSchema, calculateProcessServiceDraft } from "./processService.ts";
import { referenceCaseInputSchema, checkReferenceCaseDraft } from "./referenceCase.ts";
import { outletCapacityInputSchema, checkOutletCapacityDraft } from "./outletCapacity.ts";
import { supportSpacingInputSchema, calculateSupportSpacingDraft } from "./supportSpacing.ts";
import { scheduleConsistencyInputSchema, checkScheduleConsistencyDraft } from "./scheduleConsistency.ts";

export const name = "calculate_draft_plumbing";

export const description = "Run one draft plumbing or drainage calculation over explicitly supplied values and the reference each value came from. Choose the calculation, then supply only that calculation's own inputs as fields next to the calculation name, not inside another object. The calculations are: pipe-schedule (pipe runs by material and nominal diameter, with a purchased order length that rounds UP to a whole metre), fixture-demand (loading units and a simultaneous-demand factor per branch and riser), pipe-flow-check (velocity and pressure loss against the designer's own limits), drainage-falls (fall, gradient and junction levels against a supplied minimum gradient), roof-catchment (design flow per catchment and outlet from a supplied design rainfall intensity), network-connectivity (duplicate ids, unknown nodes, self loops and disconnected components), gas-supply (a gas service's design conditions, branches and appliances, and the gas type declared at each appliance), process-service (a fluid's design conditions against each branch material and consumer), reference-case (a computed flow and head loss against a supplied published reference case), outlet-capacity (the flow into each outlet against its stated capacity) and support-spacing (the support count a run needs at the spacing used, with bare pipe, insulation and supports kept as separate quantities). Use only values and references actually supplied by the user or read from project evidence; never invent a value, a reference, a demand factor, a rainfall intensity, a density, a capacity, a limit or a reference case. An unsupplied value is reported as unknown and is never a zero, and a value with no source reference is refused. The result is always draft arithmetic over the supplied operands and is never a verified takeoff, a sizing, a compliance statement or an eligible quote, even when every input is present and a bound source is current. No project changes, saved drafts, prices, orders, schedules, specifications or approvals. A missing required input must be requested, not defaulted.";

/** Facts about the plumbing engines that an explanation must not have to infer.
 * Each calculation reports an unknown value as null, never as zero, and none of them
 * carries a default for anything the practitioner has to supply. */
export const plumbingContract = {
  unknownRule: "An unsupplied value is reported as null, never as zero and never as a missing zero-length run. A value with no source reference is refused rather than calculated.",
  orderLengthRule: "A purchased pipe order length rounds UP to a whole metre per material and nominal diameter group, and never down. The order length is a purchasing figure and is not a measured length.",
  demandRule: "A branch or riser demand is reported only where every fixture on it carries a supplied simultaneous-demand factor. A branch missing a factor reports no demand at all, because a partial demand is a false number.",
  pressureRule: "A branch or run whose fittings loss is not supplied has an unknown pressure, so the pressure at the far end is unknown rather than the straight run's pressure.",
  designConditionRule: "Every gas, fluid, rainfall, density, capacity, gravity and limit value is the practitioner's and is cited. No engine carries a default property, a standard table or a selected design storm.",
  draftRule: "Every result is draft arithmetic with status draft-unverified and verifiedQuoteEligible false, whatever the inputs say. A current source binding never turns a result into verified evidence.",
  referenceCaseRule: "A reference case is always the practitioner's, with its own source. The engine compares against it within the tolerance the practitioner states; it never fetches a case and it never contains one.",
} as const;

const plumbingCalculationInputSchema = z.discriminatedUnion("calculation", [
  z.object({ calculation: z.literal("pipe-schedule"), input: pipeScheduleInputSchema }).strict(),
  z.object({ calculation: z.literal("fixture-demand"), input: fixtureDemandInputSchema }).strict(),
  z.object({ calculation: z.literal("pipe-flow-check"), input: pipeFlowCheckInputSchema }).strict(),
  z.object({ calculation: z.literal("drainage-falls"), input: drainageFallsInputSchema }).strict(),
  z.object({ calculation: z.literal("roof-catchment"), input: roofCatchmentInputSchema }).strict(),
  z.object({ calculation: z.literal("network-connectivity"), input: plumbingNetworkInputSchema }).strict(),
  z.object({ calculation: z.literal("gas-supply"), input: gasSupplyInputSchema }).strict(),
  z.object({ calculation: z.literal("process-service"), input: processServiceInputSchema }).strict(),
  z.object({ calculation: z.literal("reference-case"), input: referenceCaseInputSchema }).strict(),
  z.object({ calculation: z.literal("outlet-capacity"), input: outletCapacityInputSchema }).strict(),
  z.object({ calculation: z.literal("support-spacing"), input: supportSpacingInputSchema }).strict(),
  z.object({ calculation: z.literal("schedule-consistency"), input: scheduleConsistencyInputSchema }).strict(),
]);

type JsonObject = Record<string, unknown>;

/**
 * The strict boundary nests each calculation's fields under `input`. The assistant's request
 * validator bounds every tool declaration to 16 levels, and the registration wrapper adds two
 * more, so the published schema lifts those fields up beside `calculation`. Only the published
 * shape is flattened; `execute` puts the fields back under `input` before the strict parse, so
 * every engine still validates exactly what it did.
 */
function flattenForPublishing(schema: JsonObject): JsonObject {
  const branches = schema.oneOf as JsonObject[];
  return {
    ...schema,
    oneOf: branches.map((branch) => {
      const properties = branch.properties as { calculation: unknown; input: JsonObject };
      const inner = properties.input;
      return {
        ...branch,
        properties: { calculation: properties.calculation, ...(inner.properties as JsonObject) },
        required: ["calculation", ...((inner.required as string[] | undefined) ?? [])],
      };
    }),
  };
}

// Generated from the same strict boundary used at execution, so the schema the model
// sees is the schema the engine parses with, with only the wrapper level removed.
export const inputSchema = flattenForPublishing(z.toJSONSchema(plumbingCalculationInputSchema, { io: "input" }) as JsonObject);

export function execute(input: unknown) {
  // A nested `input` object is not accepted: the engines are strict, so it is refused as an unknown key.
  const { calculation: requested, ...fields } = z.object({ calculation: z.string() }).passthrough().parse(input);
  const parsed = plumbingCalculationInputSchema.parse({ calculation: requested, input: fields });
  const calculation = parsed.calculation;
  const result = {
    "pipe-schedule": () => calculatePipeScheduleDraft(parsed.input),
    "fixture-demand": () => calculateFixtureDemandDraft(parsed.input),
    "pipe-flow-check": () => calculatePipeFlowCheckDraft(parsed.input),
    "drainage-falls": () => checkDrainageFallsDraft(parsed.input),
    "roof-catchment": () => calculateRoofCatchmentDraft(parsed.input),
    "network-connectivity": () => checkPlumbingNetworkDraft(parsed.input),
    "gas-supply": () => calculateGasSupplyDraft(parsed.input),
    "process-service": () => calculateProcessServiceDraft(parsed.input),
    "reference-case": () => checkReferenceCaseDraft(parsed.input),
    "outlet-capacity": () => checkOutletCapacityDraft(parsed.input),
    "support-spacing": () => calculateSupportSpacingDraft(parsed.input),
    "schedule-consistency": () => checkScheduleConsistencyDraft(parsed.input),
  }[calculation]();
  return { calculation, ...result, plumbingContract };
}
