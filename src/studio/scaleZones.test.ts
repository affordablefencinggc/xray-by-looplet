import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  calibrationSchema,
  createScaleCalibrationCandidate,
  createUnverifiedCalibration,
  lockCalibration,
} from "./calibration.ts";
import { createDefaultJob, parseFencingJob, type FencingJob } from "./domain.ts";
import {
  createCalibratedScaleZone,
  createNtsScaleZone,
  resolveMeasurementScaleZone,
  scaleZoneBoxSchema,
  validateBackedUpScaleZones,
} from "./scaleZones.ts";
import { saveFencingJob, loadFencingJob } from "./persistence.ts";
import { captureProjectBackup, emptyBackupRecords, parseProjectBackup, validateProjectBackup, type BackupCapturePort } from "./projectBackup.ts";
import { inspectPlanBytes } from "./documents.ts";
import { changeSourceArea } from "./sourceAreaChanges.ts";
import { useStudio } from "./store.ts";
import { listTakeoffMeasurements } from "./takeoffItems.ts";
import { verifiedPlanRuntime } from "./testPlanRuntime.ts";

const SHA_A = "a".repeat(64);
const BOUNDS = { x: 0, y: 0, width: 1000, height: 800 };

function createMultiScaleJob(): FencingJob {
  const job = createDefaultJob("2026-12-15T00:00:00.000Z");
  job.documents[0] = {
    ...job.documents[0],
    id: "doc-multi",
    name: "MultiScale.pdf",
    kind: "pdf",
    pageCount: 2,
    source: "web",
    sha256: SHA_A,
  };
  job.activeDocumentId = "doc-multi";
  job.calibrations = [0, 1].map((sheet) => ({
    ...createUnverifiedCalibration(sheet),
    coordinateSpace: "source-page-v1" as const,
  }));
  return job;
}

function resetStore(job = createMultiScaleJob()) {
  useStudio.setState({
    job,
    ...verifiedPlanRuntime(job),
    sheet: 0,
    currentCalibration: job.calibrations[0]!,
    scaleM: 1,
    calibrationCapture: null,
    calibrationError: null,
    traceError: null,
    pending: [],
    markups: [],
    selectedRunId: null,
    selectedAreaId: null,
    selectedGateId: null,
    traceUndoStack: [],
    traceRedoStack: [],
    tool: "none",
    sourcePageBounds: {},
    persistenceHydrated: true,
    persistenceRecoveryBlocked: false,
    projectWriteStale: false,
  });
}

describe("scaleZones schema & resolution (#249)", () => {
  it("rejects degenerate or out-of-range zone boxes and keeps sheet-level Calibration backward-compatible", () => {
    assert.throws(() => scaleZoneBoxSchema.parse({ x0: 0.5, y0: 0.2, x1: 0.5, y1: 0.8 }), /x1 > x0/);
    assert.throws(() => scaleZoneBoxSchema.parse({ x0: 0.6, y0: 0.2, x1: 0.4, y1: 0.8 }), /x1 > x0/);
    assert.throws(() => scaleZoneBoxSchema.parse({ x0: 0.1, y0: 0.8, x1: 0.4, y1: 0.5 }), /y1 > y0/);
    assert.throws(() => scaleZoneBoxSchema.parse({ x0: -0.01, y0: 0, x1: 0.5, y1: 0.5 }));
    assert.throws(() => scaleZoneBoxSchema.parse({ x0: 0, y0: 0, x1: 1.05, y1: 0.5 }));

    // Legacy Calibration without scaleZones parses identically with no extra fields injected.
    const legacy = createUnverifiedCalibration(0);
    assert.equal(legacy.scaleZones, undefined);
    assert.equal(legacy.calibrationRevision, undefined);
    assert.deepEqual(calibrationSchema.parse(legacy), legacy);
  });

  it("enforces sheet and pageRotationDeg match on calibration.scaleZones", () => {
    const zone = createNtsScaleZone({
      id: "nts-rot",
      label: "Detail C",
      sheet: 0,
      documentId: "doc-multi",
      sourceSha256: SHA_A,
      pageRotationDeg: 90,
      box: { x0: 0.5, y0: 0.5, x1: 1, y1: 1 },
    });
    assert.throws(() =>
      calibrationSchema.parse({
        ...createUnverifiedCalibration(0),
        pageRotationDeg: 0,
        scaleZones: [zone],
      }),
      /orientation/,
    );
    const valid = calibrationSchema.parse({
      ...createUnverifiedCalibration(0),
      pageRotationDeg: 90,
      scaleZones: [zone],
    });
    assert.equal(valid.scaleZones?.length, 1);
  });

  it("resolves calibrated zones, NTS blocks, nested zones, and outside-zone sheet fallback", () => {
    const planZone = createCalibratedScaleZone({
      id: "z-plan",
      label: "Main plan 1:100",
      sheet: 0,
      documentId: "doc-multi",
      sourceSha256: SHA_A,
      pageRotationDeg: 0,
      box: { x0: 0, y0: 0, x1: 0.6, y1: 1 },
      metresPerUnit: 0.035,
      evidenceKind: "printed-scale",
      printedDenominator: 100,
      evidence: "Printed 1:100",
      calibrationRevision: 2,
    });
    const detailZone = createCalibratedScaleZone({
      id: "z-detail",
      label: "Inset detail 1:20",
      sheet: 0,
      documentId: "doc-multi",
      sourceSha256: SHA_A,
      pageRotationDeg: 0,
      box: { x0: 0.05, y0: 0.05, x1: 0.25, y1: 0.25 },
      metresPerUnit: 0.007,
      evidenceKind: "printed-scale",
      printedDenominator: 20,
      evidence: "Printed 1:20",
      calibrationRevision: 3,
    });
    const ntsZone = createNtsScaleZone({
      id: "z-nts",
      label: "Diagram 3",
      sheet: 0,
      documentId: "doc-multi",
      sourceSha256: SHA_A,
      pageRotationDeg: 0,
      box: { x0: 0.65, y0: 0.1, x1: 0.95, y1: 0.5 },
      reason: "Not to scale schematic",
      calibrationRevision: 4,
    });
    const zones = [planZone, detailZone, ntsZone];

    // Inside nested detail zone -> picks smallest calibrated zone
    const inDetail = resolveMeasurementScaleZone({
      points: [{ x: 100, y: 100 }, { x: 200, y: 100 }],
      zones,
      sheet: 0,
      documentId: "doc-multi",
      sourceSha256: SHA_A,
      pageRotationDeg: 0,
      bounds: BOUNDS,
    });
    assert.equal(inDetail.status, "calibrated-zone");
    if (inDetail.status === "calibrated-zone") {
      assert.equal(inDetail.zone.id, "z-detail");
      assert.equal(inDetail.zone.calibrationRevision, 3);
    }

    // Inside main plan zone outside detail -> picks plan zone
    const inPlan = resolveMeasurementScaleZone({
      points: [{ x: 400, y: 400 }, { x: 500, y: 400 }],
      zones,
      sheet: 0,
      documentId: "doc-multi",
      sourceSha256: SHA_A,
      pageRotationDeg: 0,
      bounds: BOUNDS,
    });
    assert.equal(inPlan.status, "calibrated-zone");
    if (inPlan.status === "calibrated-zone") assert.equal(inPlan.zone.id, "z-plan");

    // Inside NTS zone -> blocked fail-closed
    const inNts = resolveMeasurementScaleZone({
      points: [{ x: 700, y: 200 }, { x: 900, y: 200 }],
      zones,
      sheet: 0,
      documentId: "doc-multi",
      sourceSha256: SHA_A,
      pageRotationDeg: 0,
      bounds: BOUNDS,
    });
    assert.equal(inNts.status, "nts-blocked");
    if (inNts.status === "nts-blocked") assert.match(inNts.message, /Not to Scale \(NTS\).*Diagram 3/);

    // Outside any zone -> sheet fallback
    const outside = resolveMeasurementScaleZone({
      points: [{ x: 700, y: 700 }, { x: 900, y: 700 }],
      zones,
      sheet: 0,
      documentId: "doc-multi",
      sourceSha256: SHA_A,
      pageRotationDeg: 0,
      bounds: BOUNDS,
    });
    assert.equal(outside.status, "sheet-fallback");
  });
});

describe("store scale zone persistence, undo/redo, and NTS guard (#249)", () => {
  beforeEach(() => resetStore());

  it("blocks length, area, and perimeter measurements inside NTS zones and records zoneId + calibrationRevision on calibrated-zone measurements", () => {
    const store = useStudio.getState();
    store.setSourcePageBounds(0, BOUNDS);

    // Calibrate left half (0..0.5) at 0.02 m/unit and mark right half (0.5..1) as NTS.
    const calZone = store.addScaleZone({
      label: "Left detail 1:50",
      box: { x0: 0, y0: 0, x1: 0.45, y1: 1 },
      metresPerUnit: 0.02,
      evidenceKind: "printed-scale",
      printedDenominator: 50,
      evidence: "Detail A printed 1:50",
    });
    assert.ok(calZone);
    const ntsZone = store.addNtsScaleZone({
      label: "Right diagram",
      box: { x0: 0.55, y0: 0, x1: 1, y1: 1 },
      reason: "Schematic detail NTS",
    });
    assert.ok(ntsZone);

    // Measure a 100-unit run in the calibrated zone (sheet calibration itself is still unlocked!)
    useStudio.getState().setTool("length");
    useStudio.getState().addPoint({ x: 100, y: 100 });
    useStudio.getState().addPoint({ x: 200, y: 100 });
    useStudio.getState().commitPending();

    let state = useStudio.getState();
    assert.equal(state.traceError, null);
    assert.equal(state.job.runs.length, 1);
    assert.ok(Math.abs(state.job.runs[0]!.lengthM - 2.0) < 1e-9, "100 units * 0.02 m/unit = 2.0 m");
    const runMarkup = state.markups.find((m) => m.id === state.job.runs[0]!.id);
    assert.equal(runMarkup?.zoneId, calZone!.id);
    assert.equal(runMarkup?.calibrationRevision, calZone!.calibrationRevision);
    assert.equal(state.currentCalibration.measurementZoneBindings?.[0]?.zoneId, calZone!.id);
    assert.equal(state.currentCalibration.measurementZoneBindings?.[0]?.calibrationRevision, calZone!.calibrationRevision);

    // Measure an area (which also derives perimeter) in the calibrated zone
    useStudio.getState().setTool("area");
    useStudio.getState().addPoint({ x: 100, y: 200 });
    useStudio.getState().addPoint({ x: 200, y: 200 });
    useStudio.getState().addPoint({ x: 200, y: 300 });
    useStudio.getState().addPoint({ x: 100, y: 300 });
    useStudio.getState().commitPending();

    state = useStudio.getState();
    assert.equal(state.traceError, null);
    const areaMarkup = state.markups.find((m) => m.kind === "area");
    assert.ok(areaMarkup);
    assert.ok(Math.abs(areaMarkup!.value - 4.0) < 1e-9, "100x100 * 0.02^2 = 4.0 m2");
    assert.equal(areaMarkup?.zoneId, calZone!.id);
    const areaBindings = state.currentCalibration.measurementZoneBindings?.filter(
      (b) => b.entityId === areaMarkup!.id,
    );
    assert.deepEqual(areaBindings?.map((b) => b.entityType).sort(), ["area", "perimeter"]);

    // Attempt measurement inside NTS zone -> MUST fail closed and add zero runs/annotations
    useStudio.getState().setTool("length");
    useStudio.getState().addPoint({ x: 700, y: 100 });
    state = useStudio.getState();
    assert.match(state.calibrationError ?? "", /Not to Scale \(NTS\).*Right diagram/);
    assert.equal(state.pending.length, 0);
    assert.equal(state.job.runs.length, 1);

    // Persist through saveFencingJob / loadFencingJob (localStorage reload)
    const storageMap = new Map<string, string>();
    const storage = {
      getItem: (k: string) => storageMap.get(k) ?? null,
      setItem: (k: string, v: string) => { storageMap.set(k, v); },
      removeItem: (k: string) => { storageMap.delete(k); },
    };
    const saved = saveFencingJob(state.job, storage);
    assert.equal(saved.ok, true);
    const reloaded = loadFencingJob(storage);
    assert.equal(reloaded.error, null);
    assert.equal(reloaded.job?.calibrations[0]?.scaleZones?.length, 2);
    assert.equal(reloaded.job?.calibrations[0]?.measurementZoneBindings?.length, 3);
    assert.doesNotThrow(() => parseFencingJob(reloaded.job));

    // Undo / redo removes and restores the area + its zone binding
    useStudio.getState().undoTrace();
    assert.equal(useStudio.getState().job.annotations?.length ?? 0, 0);
    assert.equal(useStudio.getState().currentCalibration.measurementZoneBindings?.length, 1);
    useStudio.getState().redoTrace();
    assert.equal(useStudio.getState().job.annotations?.length ?? 0, 1);
    assert.equal(useStudio.getState().currentCalibration.measurementZoneBindings?.length, 3);
  });

  it("validates scale zones inside projectBackup export/import", async () => {
    const plan = await inspectPlanBytes({
      name: "Plan.svg",
      bytes: new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 800"><rect width="1000" height="800"/></svg>'),
      source: "web",
    });
    const job = createDefaultJob("2026-12-15T00:00:00.000Z");
    job.documents = [plan.revision];
    job.activeDocumentId = plan.revision.id;
    job.calibrations = [{
      ...createUnverifiedCalibration(0),
      coordinateSpace: "source-page-v1",
      calibrationRevision: 2,
      scaleZones: [
        createNtsScaleZone({
          id: "nts-1",
          label: "Detail NTS",
          sheet: 0,
          documentId: plan.revision.id,
          sourceSha256: plan.revision.sha256!,
          pageRotationDeg: 0,
          box: { x0: 0.6, y0: 0.6, x1: 1, y1: 1 },
        }),
      ],
    }];
    const records = emptyBackupRecords();
    const port: BackupCapturePort = {
      records: async () => structuredClone(records),
      currentJob: () => job,
      plan: async (projectId) => ({ ...plan.binary, projectId, bytes: new Uint8Array(plan.binary.bytes).buffer }),
      photo: async () => null,
    };
    const backup = await captureProjectBackup(job, "Scale zone backup", port);
    assert.deepEqual(await parseProjectBackup(JSON.stringify(backup)), backup);

    const bad = structuredClone(backup);
    bad.job.calibrations[0]!.scaleZones![0]!.sourceSha256 = "f".repeat(64);
    await assert.rejects(validateProjectBackup(bad), /Scale zone.*does not match a verified source drawing/);

    assert.throws(
      () => validateBackedUpScaleZones(bad.job.calibrations, bad.job.documents),
      /does not match a verified source drawing/,
    );
  });

  it("recalculates run, area, perimeter, sketch, and marker inside a calibrated zone via listTakeoffMeasurements on an unlocked sheet and on a differently locked sheet", () => {
    const store = useStudio.getState();
    store.setSourcePageBounds(0, BOUNDS);

    const calZone = store.addScaleZone({
      label: "Detail 1:50",
      box: { x0: 0, y0: 0, x1: 0.45, y1: 1 },
      metresPerUnit: 0.02,
      evidenceKind: "printed-scale",
      printedDenominator: 50,
      evidence: "Detail printed 1:50",
    });
    assert.ok(calZone);

    // 1. Run (100 units * 0.02 = 2.0 m)
    useStudio.getState().setTool("length");
    useStudio.getState().addPoint({ x: 100, y: 100 });
    useStudio.getState().addPoint({ x: 200, y: 100 });
    useStudio.getState().commitPending();

    // 2. Area + Perimeter (100x100 at 0.02 -> 4.0 m2 area, 8.0 m perimeter)
    useStudio.getState().setTool("area");
    useStudio.getState().addPoint({ x: 100, y: 200 });
    useStudio.getState().addPoint({ x: 200, y: 200 });
    useStudio.getState().addPoint({ x: 200, y: 300 });
    useStudio.getState().addPoint({ x: 100, y: 300 });
    useStudio.getState().commitPending();
    const areaAnnotation = useStudio.getState().job.annotations!.find((a) => a.kind === "area")!;
    const areaClassified = useStudio.getState().updateSourceArea(areaAnnotation.id, areaAnnotation.measurement?.revision ?? 0, {
      kind: "basis",
      label: "Room Area",
      measurement: { entityType: "room-area", roofSlope: null, holes: [], revision: areaAnnotation.measurement?.revision ?? 0 },
    });
    assert.equal(areaClassified, true);

    // 3. Sketch (150 units * 0.02 = 3.0 m)
    useStudio.getState().setTool("sketch");
    useStudio.getState().addPoint({ x: 100, y: 350 });
    useStudio.getState().addPoint({ x: 250, y: 350 });
    useStudio.getState().commitPending();

    // 4. Marker (inside calibrated zone on unlocked sheet)
    useStudio.getState().setTool("marker");
    useStudio.getState().addPoint({ x: 150, y: 400 });

    let state = useStudio.getState();
    assert.equal(state.calibrationError, null);
    assert.equal(state.traceError, null);

    const assertAllZoneMeasurements = (job: FencingJob) => {
      const measurements = listTakeoffMeasurements(job, { sourceReady: true });
      const byType = (t: string) => measurements.find((m) => m.entityType === t);

      const runM = byType("run");
      assert.ok(runM && Math.abs((runM.quantity ?? 0) - 2.0) < 1e-9, `run=${runM?.quantity} reason=${runM?.reason}`);
      assert.equal(runM.reason, null);
      assert.equal(runM.zoneId, calZone!.id);
      assert.equal(runM.zoneLabel, calZone!.label);
      assert.equal(runM.calibrationRevision, calZone!.calibrationRevision);

      const areaM = byType("area");
      assert.ok(areaM && Math.abs((areaM.quantity ?? 0) - 4.0) < 1e-9, `area=${areaM?.quantity} reason=${areaM?.reason}`);
      assert.equal(areaM.reason, null);
      assert.equal(areaM.zoneId, calZone!.id);
      assert.equal(areaM.zoneLabel, calZone!.label);
      assert.equal(areaM.calibrationRevision, calZone!.calibrationRevision);

      const perimeterM = byType("perimeter");
      assert.ok(perimeterM && Math.abs((perimeterM.quantity ?? 0) - 8.0) < 1e-9, `perim=${perimeterM?.quantity} reason=${perimeterM?.reason}`);
      assert.equal(perimeterM.reason, null);
      assert.equal(perimeterM.zoneId, calZone!.id);
      assert.equal(perimeterM.zoneLabel, calZone!.label);
      assert.equal(perimeterM.calibrationRevision, calZone!.calibrationRevision);

      const sketchM = byType("sketch");
      assert.ok(sketchM && Math.abs((sketchM.quantity ?? 0) - 3.0) < 1e-9, `sketch=${sketchM?.quantity} reason=${sketchM?.reason}`);
      assert.equal(sketchM.reason, null);
      assert.equal(sketchM.zoneId, calZone!.id);
      assert.equal(sketchM.zoneLabel, calZone!.label);
      assert.equal(sketchM.calibrationRevision, calZone!.calibrationRevision);

      const markerM = byType("marker");
      assert.equal(markerM?.quantity, 1, `marker reason=${markerM?.reason}`);
      assert.equal(markerM?.reason, null);
      assert.equal(markerM?.zoneId, calZone!.id);
      assert.equal(markerM?.zoneLabel, calZone!.label);
      assert.equal(markerM?.calibrationRevision, calZone!.calibrationRevision);
    };

    // Sheet unlocked -> all 5 zone-bound measurements still succeed with exact zone quantities + lineage
    assertAllZoneMeasurements(state.job);

    // Lock the sheet at a DIFFERENT scale (0.05 m/unit vs zone's 0.02 m/unit)
    const sheetCandidate = createScaleCalibrationCandidate({
      id: "sheet-1-20",
      source: "declared",
      metresPerUnit: 0.05,
      confidence: 1,
      pageRotationDeg: 0,
      provenance: {
        documentId: "doc-multi",
        sourceSha256: SHA_A,
        method: "printed-scale",
        evidence: "Sheet printed 1:20 at 0.05",
      },
    });
    const lockedSheetCal = lockCalibration({
      ...state.job.calibrations[0]!,
      candidates: [sheetCandidate],
      selectedCandidateId: sheetCandidate.id,
    }, sheetCandidate.id);
    const diffScaleJob: FencingJob = {
      ...state.job,
      calibrations: [lockedSheetCal, state.job.calibrations[1]!],
    };
    useStudio.setState({ job: diffScaleJob, currentCalibration: lockedSheetCal });

    // Zone-bound measurements must still use zone scale (0.02), never fail stored-length check against 0.05
    assertAllZoneMeasurements(useStudio.getState().job);
  });

  it("supports executeTraceCommand (move-vertex and split-run) on zone-bound runs on an unlocked sheet while preserving zone metadata", () => {
    const store = useStudio.getState();
    store.setSourcePageBounds(0, BOUNDS);
    const calZone = store.addScaleZone({
      label: "Zone A",
      box: { x0: 0, y0: 0, x1: 0.5, y1: 1 },
      metresPerUnit: 0.02,
      evidenceKind: "printed-scale",
      printedDenominator: 50,
      evidence: "1:50",
    })!;

    useStudio.getState().setTool("length");
    useStudio.getState().addPoint({ x: 100, y: 100 });
    useStudio.getState().addPoint({ x: 200, y: 100 });
    useStudio.getState().addPoint({ x: 300, y: 100 });
    useStudio.getState().commitPending();

    let run = useStudio.getState().job.runs[0]!;
    assert.ok(Math.abs(run.lengthM - 4.0) < 1e-9);

    // Move vertex via executeTraceCommand while sheet calibration is unlocked
    useStudio.getState().moveRunVertex(run.id, 2, { x: 400, y: 100 });
    let state = useStudio.getState();
    assert.equal(state.traceError, null);
    run = state.job.runs[0]!;
    assert.ok(Math.abs(run.lengthM - 6.0) < 1e-9, `Expected 6.0 m after extending to x=400, got ${run.lengthM}`);
    let markup = state.markups.find((m) => m.id === run.id);
    assert.equal(markup?.zoneId, calZone.id);
    assert.equal(markup?.calibrationRevision, calZone.calibrationRevision);

    // Split run at interior vertex 1 -> both halves inherit zone binding + markup lineage
    useStudio.getState().executeTraceCommand({
      type: "split-run",
      runId: run.id,
      expectedRevision: run.revision!,
      vertexIndex: 1,
      newRunIds: ["run-split-a", "run-split-b"],
    });
    state = useStudio.getState();
    assert.equal(state.traceError, null);
    const splitA = state.job.runs.find((r) => r.id === "run-split-a")!;
    const splitB = state.job.runs.find((r) => r.id === "run-split-b")!;
    assert.ok(Math.abs(splitA.lengthM - 2.0) < 1e-9);
    assert.ok(Math.abs(splitB.lengthM - 4.0) < 1e-9);
    assert.equal(state.markups.find((m) => m.id === "run-split-a")?.zoneId, calZone.id);
    assert.equal(state.markups.find((m) => m.id === "run-split-b")?.zoneId, calZone.id);

    const splitTakeoff = listTakeoffMeasurements(state.job, { sourceReady: true });
    assert.ok(Math.abs((splitTakeoff.find((m) => m.entityId === "run-split-a")?.quantity ?? 0) - 2.0) < 1e-9);
    assert.ok(Math.abs((splitTakeoff.find((m) => m.entityId === "run-split-b")?.quantity ?? 0) - 4.0) < 1e-9);
  });

  it("wires CalibrationPanel onRemoveScaleZone in Studio.tsx and TakeoffItemsView scaleZones in TakeoffItemsPanel.tsx", () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const studioSrc = readFileSync(join(here, "Studio.tsx"), "utf8");
    const takeoffPanelSrc = readFileSync(join(here, "TakeoffItemsPanel.tsx"), "utf8");
    assert.match(studioSrc, /<CalibrationPanel[\s\S]*?onRemoveScaleZone=\{/);
    assert.match(takeoffPanelSrc, /<TakeoffItemsView[\s\S]*?scaleZones=\{scaleZones\}/);
  });

  it("allows changeSourceArea on a zone-bound area on an unlocked sheet and fails closed outside calibrated zones", () => {
    const store = useStudio.getState();
    store.setSourcePageBounds(0, BOUNDS);
    store.addScaleZone({
      label: "Detail 1:50",
      box: { x0: 0, y0: 0, x1: 0.45, y1: 1 },
      metresPerUnit: 0.02,
      evidenceKind: "printed-scale",
      printedDenominator: 50,
      evidence: "1:50",
    });

    // Draw zone-bound area on unlocked sheet -> changeSourceArea classifies it cleanly with zone area cache
    useStudio.getState().setTool("area");
    useStudio.getState().addPoint({ x: 100, y: 100 });
    useStudio.getState().addPoint({ x: 200, y: 100 });
    useStudio.getState().addPoint({ x: 200, y: 200 });
    useStudio.getState().addPoint({ x: 100, y: 200 });
    useStudio.getState().commitPending();

    const jobWithZoneArea = useStudio.getState().job;
    const zoneArea = jobWithZoneArea.annotations!.find((a) => a.kind === "area")!;
    const expectedRev = zoneArea.measurement?.revision ?? 0;
    const updated = changeSourceArea(jobWithZoneArea, zoneArea.id, expectedRev, {
      kind: "basis",
      label: "Detail Slab",
      measurement: { entityType: "room-area", roofSlope: null, holes: [], revision: expectedRev },
    });
    const updatedArea = updated.annotations!.find((a) => a.id === zoneArea.id)!;
    assert.equal(updatedArea.label, "Detail Slab");
    assert.equal(updatedArea.measurement?.entityType, "room-area");
    assert.ok(Math.abs(updatedArea.value - 4.0) < 1e-9, `Expected zone area 4.0 m2, got ${updatedArea.value}`);

    // Unbound area on unlocked sheet -> MUST fail closed
    const unboundJob: FencingJob = {
      ...updated,
      annotations: [
        ...(updated.annotations ?? []),
        {
          id: "unbound-area-1",
          kind: "area",
          label: "Outside Area",
          value: 0,
          unit: "m²",
          sheet: 0,
          coordinateSpace: "source-page-v1",
          documentId: "doc-multi",
          sourceSha256: SHA_A,
          points: [{ x: 600, y: 600 }, { x: 700, y: 600 }, { x: 700, y: 700 }, { x: 600, y: 700 }],
        },
      ],
    };
    assert.throws(
      () => changeSourceArea(unboundJob, "unbound-area-1", 0, {
        kind: "basis",
        label: "Outside Slab",
        measurement: { entityType: "room-area", roofSlope: null, holes: [], revision: 0 },
      }),
      /Lock the source-page calibration before editing this area/,
    );
  });
});
