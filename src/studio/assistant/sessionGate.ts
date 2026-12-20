import {
  evaluateProjectGates,
  evaluateToolGateEnforcement,
  type GateEvaluationInput,
  type GateRejectionPacket,
} from "./gateEngine.ts";

export type StudioGateSnapshot = {
  job: {
    id: string;
    revision: number;
    documents: GateEvaluationInput["job"] extends infer J
      ? J extends { documents: infer D }
        ? D
        : never
      : never;
    calibrations: GateEvaluationInput["job"] extends infer J
      ? J extends { calibrations: infer C }
        ? C
        : never
      : never;
    runs: GateEvaluationInput["job"] extends infer J
      ? J extends { runs: infer R }
        ? R
        : never
      : never;
  };
  persistenceHydrated: boolean;
  persistenceRecoveryBlocked: boolean;
  persistenceError: string | null;
};

/**
 * Pure, unit-testable domain-gate middleware for live `connectAppMcp({ evaluateGate })` sessions.
 * Evaluates G0..G5 straight from real persisted project stores and returns a structured
 * `GateRejectionPacket` whenever a governed tool violates a blocking gate (G0, G4, G5).
 */
export function createLiveGateEvaluator(
  getSnapshot: () => StudioGateSnapshot | null,
  getStorage?: () => Storage | null,
): (toolName: string, args: Record<string, unknown>) => GateRejectionPacket | null {
  return (toolName, args) => {
    const snap = getSnapshot();
    const storage =
      getStorage !== undefined
        ? getStorage()
        : typeof localStorage !== "undefined"
          ? localStorage
          : null;
    const rawId = typeof snap?.job?.id === "string" ? snap.job.id.trim() : "";
    const vector = evaluateProjectGates({
      projectId: rawId,
      projectRevision: snap?.job?.revision ?? 0,
      persistenceHydrated: Boolean(snap && rawId && snap.persistenceHydrated),
      persistenceRecoveryBlocked: !snap || !rawId ? true : snap.persistenceRecoveryBlocked,
      persistenceError: snap ? snap.persistenceError : "Workspace state snapshot is unavailable.",
      job: snap?.job ?? null,
      storage,
    });
    return evaluateToolGateEnforcement(toolName, args, vector);
  };
}
