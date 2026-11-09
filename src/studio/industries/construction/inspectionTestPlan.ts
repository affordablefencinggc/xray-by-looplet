import { z } from "zod";

export const ITP_LABEL = "Draft inspection record — release is a recorded claim, not a verified inspection";

const text = z.string().trim().min(1);
const timestamp = z.string().datetime({ offset: true });

const releaseSchema = z.object({ releasedBy: text, releasedAt: timestamp }).strict();

const stepSchema = z.object({
  stepId: text,
  description: text,
  // hold: nothing after it may start until released. witness and surveillance never block.
  kind: z.enum(["hold", "witness", "surveillance"]),
  // When the step was carried out. Absent means not yet done.
  completedAt: timestamp.optional(),
  completedBy: text.optional(),
  release: releaseSchema.optional(),
}).strict().superRefine((step, context) => {
  if (step.completedAt && !step.completedBy) {
    context.addIssue({ code: "custom", path: ["completedBy"], message: "A completed step needs a named person." });
  }
  if (step.release && step.kind !== "hold") {
    context.addIssue({ code: "custom", path: ["release"], message: "Only a hold point can carry a release." });
  }
});

export const itpInputSchema = z.object({
  planId: text,
  // Who may release a hold point. Supplied by the project; this function names no default authority.
  authorisedReleasers: z.array(text).min(1),
  steps: z.array(stepSchema).min(1),
}).strict();

export type ItpIssue =
  | { kind: "duplicate-step-id"; stepId: string }
  | { kind: "step-done-past-unreleased-hold"; stepId: string; holdStepId: string }
  | { kind: "release-by-unauthorised-person"; stepId: string; releasedBy: string }
  | { kind: "released-before-completed"; stepId: string }
  | { kind: "released-but-not-completed-hold-is-open"; stepId: string }
  | { kind: "step-completed-before-previous-hold-release"; stepId: string; holdStepId: string };

// Timestamps carry their own offset, so two times are compared as moments. Comparing the text would put 10:00+10:00
// (which is 00:00 UTC) after 05:00Z.
const moment = (value: string) => Date.parse(value);

/**
 * Walks steps in order. A hold point blocks every later step until it has been completed and
 * released by a person on the supplied list. A later step recorded as done while an earlier hold
 * is unreleased (or released after the later step began) is reported, not silently accepted.
 * Names are matched as exact text.
 */
export function checkInspectionTestPlan(input: unknown) {
  const parsed = itpInputSchema.parse(input);
  const issues: ItpIssue[] = [];
  const allowed = new Set(parsed.authorisedReleasers);

  const seen = new Set<string>();
  // The first hold that is not effectively released. Its release (if any) is on the hold itself, so once it is set no later step
  // can lift it; a later released hold does not clear it and a later unreleased hold does not take over from it.
  let openHold: string | null = null;
  // The hold whose counted release is the LATEST moment so far (not the last hold in the plan: a later hold can be released sooner than an earlier one),
  // and when it was released, for work recorded before that release.
  let releasedHold: string | null = null;
  let releasedHoldAt: string | null = null;

  for (const step of parsed.steps) {
    if (seen.has(step.stepId)) {
      issues.push({ kind: "duplicate-step-id", stepId: step.stepId });
      continue;
    }
    seen.add(step.stepId);

    if (step.completedAt && openHold !== null) {
      issues.push({ kind: "step-done-past-unreleased-hold", stepId: step.stepId, holdStepId: openHold });
    } else if (step.completedAt && releasedHold !== null && releasedHoldAt !== null && moment(step.completedAt) < moment(releasedHoldAt)) {
      issues.push({ kind: "step-completed-before-previous-hold-release", stepId: step.stepId, holdStepId: releasedHold });
    }

    if (step.kind === "hold") {
      const released = step.release !== undefined;
      if (released && !allowed.has(step.release!.releasedBy)) {
        issues.push({ kind: "release-by-unauthorised-person", stepId: step.stepId, releasedBy: step.release!.releasedBy });
      }
      if (released && !step.completedAt) issues.push({ kind: "released-but-not-completed-hold-is-open", stepId: step.stepId });
      if (released && step.completedAt && moment(step.release!.releasedAt) < moment(step.completedAt)) {
        issues.push({ kind: "released-before-completed", stepId: step.stepId });
      }
      // An unauthorised or premature release does not lift the hold.
      const effective = released && !!step.completedAt && allowed.has(step.release!.releasedBy) && moment(step.release!.releasedAt) >= moment(step.completedAt);
      if (effective) {
        if (releasedHoldAt === null || moment(step.release!.releasedAt) > moment(releasedHoldAt)) {
          releasedHold = step.stepId;
          releasedHoldAt = step.release!.releasedAt;
        }
      } else if (openHold === null) {
        openHold = step.stepId;
      }
    }
  }

  const holds = parsed.steps.filter((step) => step.kind === "hold");
  return {
    status: "draft-unverified" as const,
    label: ITP_LABEL,
    ruleset: "construction-inspection-test-plan-v1" as const,
    planId: parsed.planId,
    stepCount: seen.size,
    holdCount: holds.length,
    // The first hold that is not effectively released: work past it is not allowed.
    blockedAtHold: openHold,
    issues,
  };
}
