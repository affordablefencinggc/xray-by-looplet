// T-14 probe: does the bulk-assign preview total equal the total the takeoff shows after Apply, when two chosen runs overlap?
// Run: node --experimental-strip-types proof/growth/2026-11-06-t14-batch-restore/probe/preview-vs-actual.mjs
import { createUnverifiedCalibration } from "../../../../src/studio/calibration.ts";
import { createDefaultJob } from "../../../../src/studio/domain.ts";
import { useStudio } from "../../../../src/studio/store.ts";
import { verifiedPlanRuntime } from "../../../../src/studio/testPlanRuntime.ts";
import { computeTakeoffTotals, listTakeoffMeasurements } from "../../../../src/studio/takeoffItems.ts";
import { previewBulkAssign } from "../../../../src/studio/takeoffBulk.ts";

const SHA = "d".repeat(64);
const S = () => useStudio.getState();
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
const run = (a, b) => { S().setTool("length"); S().addPoint({ x: a[0], y: a[1] }); S().addPoint({ x: b[0], y: b[1] }); S().commitPending(); S().setTool("none"); };
run([0, 0], [100, 0]); run([50, 0], [150, 0]); run([0, 40], [100, 40]);
S().addTakeoffItem({ name: "Fence", kind: "length" });
const item = S().job.takeoffItems[0].id;
const list = () => listTakeoffMeasurements(S().job, { sourceReady: true });
const targets = list().map((m) => ({ entityType: m.entityType, entityId: m.entityId }));
console.log("measurements:", list().map((m) => `${m.label} ${m.quantity} m`).join("; "));
const preview = previewBulkAssign(S().job.takeoffItems, list(), targets, item);
console.log("preview says:", JSON.stringify(preview.itemTotals));
S().bulkAssignTakeoff(targets, item);
const totals = computeTakeoffTotals(S().job, list());
const t = totals.items[0];
console.log("after Apply the takeoff shows:", JSON.stringify({ quantity: t.quantity, counted: t.countedMeasurements, overlapHeld: t.overlapHeld, overlapHeldQuantity: t.overlapHeldQuantity, overlapExcluded: t.overlapExcluded }));
