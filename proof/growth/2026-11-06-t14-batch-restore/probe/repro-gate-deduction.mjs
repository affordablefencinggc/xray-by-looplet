// T-14 probe: delete a gate (alone, or inside a group) and undo it. Does the gate's run get its net length back?
// Run: node --experimental-strip-types proof/growth/2026-11-06-t14-batch-restore/probe/repro-gate-deduction.mjs
import { createUnverifiedCalibration } from "../../../../src/studio/calibration.ts";
import { createDefaultJob } from "../../../../src/studio/domain.ts";
import { useStudio } from "../../../../src/studio/store.ts";
import { verifiedPlanRuntime } from "../../../../src/studio/testPlanRuntime.ts";
import { listTakeoffMeasurements } from "../../../../src/studio/takeoffItems.ts";

const SHA = "d".repeat(64);
const S = () => useStudio.getState();
function fresh() {
  const job = createDefaultJob("2026-09-04T00:00:00.000Z");
  job.documents[0] = { ...job.documents[0], id: "doc-test", pageCount: 1, source: "web", sha256: SHA };
  job.activeDocumentId = "doc-test";
  job.calibrations = [{ ...createUnverifiedCalibration(0), coordinateSpace: "source-page-v1" }];
  useStudio.setState({
    job, ...verifiedPlanRuntime(job), sheet: 0, currentCalibration: job.calibrations[0], scaleM: 1, calibrationError: null, traceError: null,
    takeoffItemError: null, historyNote: null, pending: [], markups: [], selectedRunId: null, selectedGateId: null, selectedAreaId: null,
    selectedVertexIndex: null, multiSelectedIds: [], tool: "none", traceUndoStack: [], traceRedoStack: [],
  });
  S().ingestCalibrationCandidate({ id: "declared", source: "declared", metresPerUnit: 0.5, confidence: 0.95, provenance: { method: "test", evidence: "Supplied for this test.", documentId: "doc-test", sourceSha256: SHA } });
  S().lockCurrentCalibration();
  S().setTool("length"); S().addPoint({ x: 0, y: 0 }); S().addPoint({ x: 100, y: 0 }); S().commitPending(); S().setTool("none");
  S().selectRun(S().job.runs[0].id); S().setTool("count"); S().addPoint({ x: 50, y: 0 }); S().setTool("none"); S().clearSelection();
  useStudio.setState({ traceUndoStack: [], traceRedoStack: [] });
}
const show = (label) => {
  const run = S().job.runs[0]; const m = listTakeoffMeasurements(S().job, { sourceReady: true }).find((x) => x.entityType === "run");
  console.log(label.padEnd(34), JSON.stringify({ gates: S().job.gates.length, stored: [run.lengthM, run.grossLengthM, run.gateDeductionM, run.netLengthM], counted: m.quantity, reason: m.reason }));
};

fresh(); show("start (50 m run, one 1 m gate)");
S().removeGate(S().job.gates[0].id); show("single removeGate");
S().undoTrace(); show("undo single removeGate");

fresh(); S().toggleMultiSelect(S().job.gates[0].id); S().removeSelection(); show("group delete (the gate only)");
S().undoTrace(); show("undo group delete");
S().redoTrace(); show("redo group delete");

fresh(); S().selectGate(S().job.gates[0].id); S().removeSelection(); show("Delete with the gate selected");
S().undoTrace(); show("undo");
