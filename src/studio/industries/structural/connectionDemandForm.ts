import { z } from "zod";

const text = z.string().max(1000);
const force = z.object({
  component: text, value: z.string().max(80), unit: text, sourceReference: text, sourceRevision: text,
}).strict();
const demand = z.object({
  detailKind: text, detailId: text, memberId: text, caseId: text, directionBasis: text,
  forces: z.array(force).min(1).max(12),
}).strict();
export const connectionDemandFormSchema = demand.extend({
  binding: z.object({
    projectId: text, fingerprint: text, reviewer: text, reviewedAt: text, demand,
  }).strict().nullable(),
  calculated: z.boolean(),
}).strict();

export type ConnectionDemandForm = z.infer<typeof connectionDemandFormSchema>;
export const connectionDetailOptions = [
  { value: "connection", label: "Connection" }, { value: "base-plate", label: "Base plate" }, { value: "anchor", label: "Anchor" },
] as const;
export const connectionForceUnits = ["N", "kN", "MN", "lbf", "kip"] as const;
export const createEmptyConnectionForce = (): ConnectionDemandForm["forces"][number] => ({
  component: "", value: "", unit: "", sourceReference: "", sourceRevision: "",
});
export const createEmptyConnectionDemandForm = (): ConnectionDemandForm => ({
  detailKind: "", detailId: "", memberId: "", caseId: "", directionBasis: "",
  forces: [createEmptyConnectionForce()], binding: null, calculated: false,
});
