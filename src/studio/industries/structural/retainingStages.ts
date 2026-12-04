import { z } from "zod";
import { STRUCTURAL_ESTIMATE_LABEL } from "./structuralPolicy.ts";

export const retainingUnitSystems = ["Metric", "Imperial"] as const;
export const retainingPhysicalUnits = {
  Metric: { elevation: "m", unitWeight: "kN/m³", pressure: "kPa" },
  Imperial: { elevation: "ft", unitWeight: "lbf/ft³", pressure: "psf" },
} as const;
export const MAX_RETAINING_STAGES = 50;
const text = z.string().max(1000);
const numeric = z.string().max(40);
const context = {
  stageId: text, stageRevision: text, datum: text, datumRevision: text, units: z.enum(["", ...retainingUnitSystems]),
};
const sideSchema = z.object({
  ...context, waterElevation: numeric, waterSource: text, waterRevision: text,
  unitWeight: numeric, weightSource: text, weightRevision: text,
}).strict();
const stageSchema = z.object({
  ...context, stageSource: text, datumSource: text, pointId: text, pointElevation: numeric,
  pointSource: text, pointRevision: text, retained: sideSchema, excavation: sideSchema,
}).strict();
export const retainingStagesFormSchema = z.object({
  stages: z.array(stageSchema).max(MAX_RETAINING_STAGES), calculated: z.boolean(),
}).strict();
export type RetainingStagesForm = z.infer<typeof retainingStagesFormSchema>;
export type RetainingStage = z.infer<typeof stageSchema>;
export type StageWaterReading = z.infer<typeof sideSchema>;
export const waterSides = ["retained", "excavation"] as const;

function emptyWaterReading(): StageWaterReading {
  return {
    stageId: "", stageRevision: "", datum: "", datumRevision: "", units: "", waterElevation: "",
    waterSource: "", waterRevision: "", unitWeight: "", weightSource: "", weightRevision: "",
  };
}

export function createEmptyRetainingStage(): RetainingStage {
  return {
    stageId: "", stageRevision: "", stageSource: "", datum: "", datumRevision: "", datumSource: "", units: "",
    pointId: "", pointElevation: "", pointSource: "", pointRevision: "", retained: emptyWaterReading(), excavation: emptyWaterReading(),
  };
}

export function createEmptyRetainingStagesForm(): RetainingStagesForm {
  return { stages: [createEmptyRetainingStage()], calculated: false };
}

const required = (label: string) => text.trim().min(1, "Enter " + label + ".");
const elevation = (label: string) => numeric.trim().regex(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/, "Enter " + label + " as a signed decimal elevation.");
const suppliedContext = {
  stageId: required("the stage ID"), stageRevision: required("the stage revision"), datum: required("the elevation datum"),
  datumRevision: required("the datum revision"), units: z.enum(retainingUnitSystems, { error: "Choose the supplied unit system." }),
};
const suppliedSide = sideSchema.extend({
  ...suppliedContext, waterElevation: elevation("the observed water level"), waterSource: required("the water observation source"),
  waterRevision: required("the water observation revision"),
  unitWeight: z.string().max(40, "Use at most 40 characters for water unit weight.").trim()
    .regex(/^(?:\d+(?:\.\d*)?|\.\d+)$/, "Enter the supplied water unit weight as a decimal.")
    .refine(value => Number(value) > 0, "Water unit weight must be positive."),
  weightSource: required("the water unit weight source"), weightRevision: required("the water unit weight revision"),
});
const linkLabels = { stageId: "stage ID", stageRevision: "stage revision", datum: "datum", datumRevision: "datum revision", units: "unit system" } as const;
const links = ["stageId", "stageRevision", "datum", "datumRevision", "units"] as const;
const suppliedStage = stageSchema.extend({
  ...suppliedContext, stageSource: required("the stage source"), datumSource: required("the datum source"),
  pointId: required("the reference point"), pointElevation: elevation("the reference point"),
  pointSource: required("the point elevation source"), pointRevision: required("the point elevation revision"),
  retained: suppliedSide, excavation: suppliedSide,
}).superRefine((stage, ctx) => {
  for (const side of waterSides) {
    for (const key of links) {
      if (stage[side][key] !== stage[key]) {
        ctx.addIssue({ code: "custom", path: [side, key], message: "Observation " + linkLabels[key] + " must match the declared stage (" + stage[key] + ")." });
      }
    }
  }
});
const suppliedStages = retainingStagesFormSchema.extend({
  stages: z.array(suppliedStage).min(1, "Add a stage to calculate.").max(MAX_RETAINING_STAGES),
}).superRefine(({ stages }, ctx) => {
  const seen = new Set<string>();
  stages.forEach((stage, index) => {
    const id = JSON.stringify([stage.stageId, stage.stageRevision]);
    if (seen.has(id)) ctx.addIssue({ code: "custom", path: ["stages", index], message: "This stage ID and revision are already present." });
    seen.add(id);
  });
});

// Use a common power of ten for all five operands in a stage, so differences at
// large absolute elevations and comparisons of almost equal pressures stay exact.
function scaledDecimal(raw: string, places: number) {
  const [whole, decimal = ""] = raw.replace(/^[+-]/, "").split(".");
  const magnitude = BigInt((whole || "0") + decimal.padEnd(places, "0"));
  return raw.startsWith("-") ? -magnitude : magnitude;
}

function calculateStage(stage: z.infer<typeof suppliedStage>) {
  const operands = [stage.pointElevation, stage.retained.waterElevation, stage.retained.unitWeight, stage.excavation.waterElevation, stage.excavation.unitWeight];
  const places = Math.max(...operands.map(raw => raw.split(".")[1]?.length ?? 0));
  const scale = 10n ** BigInt(places);
  const pressureScale = scale * scale;
  const point = scaledDecimal(stage.pointElevation, places);
  const sidePressure = (side: z.infer<typeof suppliedSide>) => {
    const water = scaledDecimal(side.waterElevation, places);
    const head = water > point ? water - point : 0n;
    const rawPressure = head * scaledDecimal(side.unitWeight, places);
    return { rawPressure, result: { ...side, head: Number(head) / Number(scale), pressure: Number(rawPressure) / Number(pressureScale) } };
  };
  const retained = sidePressure(stage.retained);
  const excavation = sidePressure(stage.excavation);
  const difference = retained.rawPressure - excavation.rawPressure;
  return {
    ...stage, physicalUnits: retainingPhysicalUnits[stage.units], retained: retained.result, excavation: excavation.result,
    differential: Number(difference) / Number(pressureScale),
    higherSide: difference > 0n ? "retained" : difference < 0n ? "excavation" : "equal",
  };
}

export function evaluateRetainingStages(input: unknown) {
  const parsed = suppliedStages.safeParse(input);
  if (!parsed.success) {
    const issues = parsed.error.issues.map(issue => {
      const [, index, side] = issue.path;
      const stageLabel = typeof index === "number" ? "Stage " + (index + 1) + ". " : "";
      const sideLabel = side === "retained" ? "Retained side. " : side === "excavation" ? "Excavation side. " : "";
      return stageLabel + sideLabel + issue.message;
    });
    return { status: "needs-input" as const, issues };
  }
  return {
    status: "draft-unverified" as const, estimateLabel: STRUCTURAL_ESTIMATE_LABEL, verifiedQuoteEligible: false as const,
    ruleset: "retaining-staged-hydrostatic-point-pressure-v1" as const, stages: parsed.data.stages.map(calculateStage),
  };
}
