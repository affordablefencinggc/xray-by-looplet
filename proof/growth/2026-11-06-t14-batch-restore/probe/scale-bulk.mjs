// T-14 probe: how long do the batch steps take with thousands of measurements? (node, real store and real pure functions)
// Run: node --experimental-strip-types proof/growth/2026-11-06-t14-batch-restore/probe/scale-bulk.mjs [counts, comma separated]
import { createUnverifiedCalibration } from "../../../../src/studio/calibration.ts";
import { createDefaultJob } from "../../../../src/studio/domain.ts";
import { useStudio } from "../../../../src/studio/store.ts";
import { verifiedPlanRuntime } from "../../../../src/studio/testPlanRuntime.ts";
import { computeTakeoffTotals, listTakeoffMeasurements } from "../../../../src/studio/takeoffItems.ts";
import { previewBulkAssign } from "../../../../src/studio/takeoffBulk.ts";
import { previewBulkAssignCounted } from "../../../../src/studio/takeoffBulkCounted.ts";

const SHA = "d".repeat(64);
const S = () => useStudio.getState();
const counts = (process.argv[2] ?? "1000,3000,5000,10000").split(",").map(Number);
const ms = (f) => { const t = performance.now(); const r = f(); return [Math.round(performance.now() - t), r]; };

for (const n of counts) {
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
  S().setTool("marker"); S().addPoint({ x: 1, y: 1 }); S().setTool("none");
  const seed = S().job.annotations[0];
  const annotations = Array.from({ length: n }, (_, i) => ({ ...seed, id: `marker-${i}`, label: `Marker ${i}`, points: [{ x: 1 + (i % 100) * 7, y: 1 + Math.floor(i / 100) * 7 }] }));
  useStudio.setState({ job: { ...S().job, annotations } });
  S().addTakeoffItem({ name: "Posts", kind: "count" }); S().addTakeoffItem({ name: "Spare", kind: "count" });
  if (!S().job.takeoffItems) { console.log(JSON.stringify({ measurements: n, refused: S().takeoffItemError })); continue; }
  const [posts, spare] = S().job.takeoffItems.map((i) => i.id);
  useStudio.setState({ traceUndoStack: [], traceRedoStack: [] });
  const [tList, list] = ms(() => listTakeoffMeasurements(S().job, { sourceReady: true }));
  const targets = list.map((m) => ({ entityType: m.entityType, entityId: m.entityId }));
  const [tTotals] = ms(() => computeTakeoffTotals(S().job, list));
  const [tPreview, preview] = ms(() => previewBulkAssign(S().job.takeoffItems, list, targets, posts));
  const [tCounted, counted] = ms(() => previewBulkAssignCounted({ job: S().job, measurements: list, totals: computeTakeoffTotals(S().job, list), sourceReady: true }, targets, posts));
  const [tAssign, ok] = ms(() => S().bulkAssignTakeoff(targets, posts));
  const real = computeTakeoffTotals(S().job, listTakeoffMeasurements(S().job, { sourceReady: true })).items.find((t) => t.item.id === posts);
  const realAfter = [real.quantity, real.countedMeasurements, real.overlapHeld];
  const [tMove] = ms(() => S().bulkAssignTakeoff(targets, spare));
  const [tUndo] = ms(() => S().undoTrace());
  const [tUndo2] = ms(() => S().undoTrace());
  const [tRedo] = ms(() => S().redoTrace());
  const after = listTakeoffMeasurements(S().job, { sourceReady: true }).filter((m) => m.itemId === spare).length;
  console.log(JSON.stringify({ measurements: n, ms: { list: tList, totals: tTotals, preview: tPreview, countedPreview: tCounted, assignAll: tAssign, moveAll: tMove, undo: tUndo, undoAgain: tUndo2, redo: tRedo }, ok, previewChanged: preview.changed, countedAfter: counted.itemTotals.map((t) => [t.before, t.after]), takeoffAfterApply_quantity_counted_held: realAfter, itemLine: counted.itemTotals[0]?.name.slice(0, 160), spareAfterRedo: after }));
}
