// T-08 analysis probe (2026-11-06; run: node --experimental-strip-types --no-warnings analysis/t08-probe.ts): which duplicate-line patterns does the current detector hold for review?
import { createUnverifiedCalibration } from "../../../../src/studio/calibration.ts";
import { createDefaultJob } from "../../../../src/studio/domain.ts";
import { useStudio } from "../../../../src/studio/store.ts";
import { verifiedPlanRuntime } from "../../../../src/studio/testPlanRuntime.ts";
import { computeTakeoffTotals, listTakeoffMeasurements } from "../../../../src/studio/takeoffItems.ts";

function freshStore() {
  const job = createDefaultJob("2026-11-06T00:00:00.000Z");
  job.documents[0] = { ...job.documents[0], id: "doc-test", pageCount: 3, source: "web", sha256: "a".repeat(64) };
  job.activeDocumentId = "doc-test";
  job.calibrations = [0, 1, 2].map((sheet) => ({ ...createUnverifiedCalibration(sheet), coordinateSpace: "source-page-v1" as const }));
  useStudio.setState({ job, ...verifiedPlanRuntime(job), sheet: 0, currentCalibration: job.calibrations[0], scaleM: 1, calibrationCapture: null, calibrationError: null, traceError: null, takeoffItemError: null, pending: [], markups: [], selectedRunId: null, tool: "none", projectWriteStale: false, persistenceRecoveryBlocked: false });
  useStudio.getState().ingestCalibrationCandidate({ id: "declared", source: "declared", metresPerUnit: 0.5, confidence: 0.95, provenance: { method: "test", evidence: "probe", documentId: "doc-test", sourceSha256: "a".repeat(64) } } as never);
  useStudio.getState().lockCurrentCalibration();
}
function drawRun(points: { x: number; y: number }[]) { useStudio.getState().setTool("length"); useStudio.setState({ pending: points }); useStudio.getState().commitPending(); }
function probe(label: string, a: { x: number; y: number }[], b: { x: number; y: number }[], sameItem = true) {
  freshStore();
  const f = useStudio.getState().addTakeoffItem({ name: "Fence", kind: "length" })!;
  const g = sameItem ? f : useStudio.getState().addTakeoffItem({ name: "Gate line", kind: "length" })!;
  drawRun(a); drawRun(b);
  const [l, r] = useStudio.getState().job.runs;
  useStudio.getState().assignTakeoffItem("run", l.id, f); useStudio.getState().assignTakeoffItem("run", r.id, g);
  const job = useStudio.getState().job, totals = computeTakeoffTotals(job, listTakeoffMeasurements(job, { sourceReady: true }));
  const fence = totals.items.find((i) => i.item.name === "Fence")!;
  console.log(`${label.padEnd(66)} held pairs ${totals.overlapPairs.length}; Fence total ${fence.quantity.toFixed(3)} m`);
}
// page units: 1 unit = 0.5 m. A 40-unit run is 20 m.
probe("exactly the same run twice", [{ x: 0, y: 0 }, { x: 40, y: 0 }], [{ x: 0, y: 0 }, { x: 40, y: 0 }]);
probe("same run twice, second one 1e-9 units off", [{ x: 0, y: 0 }, { x: 40, y: 0 }], [{ x: 0, y: 1e-9 }, { x: 40, y: 1e-9 }]);
probe("same run twice, second one 0.01 unit (5 mm) off", [{ x: 0, y: 0 }, { x: 40, y: 0 }], [{ x: 0, y: 0.01 }, { x: 40, y: 0.01 }]);
probe("same run twice, second one 0.1 unit (5 cm) off", [{ x: 0, y: 0 }, { x: 40, y: 0 }], [{ x: 0, y: 0.1 }, { x: 40, y: 0.1 }]);
probe("same run twice, second one 0.2 unit tilted (end 0.2 off)", [{ x: 0, y: 0 }, { x: 40, y: 0 }], [{ x: 0, y: 0 }, { x: 40, y: 0.2 }]);
probe("same run in two ITEMS (Fence and Gate line), identical", [{ x: 0, y: 0 }, { x: 40, y: 0 }], [{ x: 0, y: 0 }, { x: 40, y: 0 }], false);
probe("two sides of a fence 2 m apart (4 units), parallel", [{ x: 0, y: 0 }, { x: 40, y: 0 }], [{ x: 0, y: 4 }, { x: 40, y: 4 }]);
