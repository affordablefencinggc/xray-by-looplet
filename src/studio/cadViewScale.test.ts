import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { createUnverifiedCalibration } from "./calibration.ts";
import { createDefaultJob, parseFencingJob, type FencingJob } from "./domain.ts";
import { attachCadView } from "./engine.ts";
import { useStudio } from "./store.ts";
import type { CadView } from "./cadView.ts";
import type { ImportedPlan } from "./documentContract.ts";

const DXF_SHA = "d".repeat(64);
const PDF_SHA = "e".repeat(64);
const MM_PER_PT = 17.638888888888886; // 1:50

function cadJob(view: Partial<NonNullable<FencingJob["documents"][number]["cadView"]>> | null = {}): FencingJob {
  const job = createDefaultJob("2026-09-04T00:00:00.000Z");
  job.documents[0] = {
    ...job.documents[0],
    id: "doc-cad",
    kind: "dxf",
    name: "house.dxf",
    pageCount: 1,
    sha256: DXF_SHA,
    source: "web",
    ...(view === null ? {} : {
      cadView: {
        renderer: "cad-view-v1" as const, pdfSha256: PDF_SHA, ratio: "1:50", mmPerPt: MM_PER_PT,
        unit: "mm", unitBasis: "block name WIN_1200MM (1200mm ~ 1200.00 units)", unitVerified: true, ...view,
      },
    }),
  };
  job.activeDocumentId = "doc-cad";
  job.calibrations = [{ ...createUnverifiedCalibration(0), coordinateSpace: "source-page-v1" as const }];
  return job;
}

function resetStore(job: FencingJob) {
  useStudio.setState({
    job, sheet: 0, currentCalibration: job.calibrations[0], scaleM: 1,
    calibrationCapture: null, calibrationError: null, pending: [], markups: [], selectedRunId: null, tool: "none",
    activePlanProjectId: job.id,
    activePlanBinary: { documentId: "doc-cad", name: "house.dxf", kind: "dxf", mimeType: "image/vnd.dxf", sizeBytes: 1, sha256: DXF_SHA, bytes: new Uint8Array([1]) },
  });
}

function withArchive(job: FencingJob, run: (key: string) => void) {
  const archive = JSON.stringify({ projectId: job.id, revision: job.revision, sha256: DXF_SHA, calibration: job.calibrations[0] });
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (key: string) => (key === "saved" ? archive : null) } });
  try { run("saved"); } finally {
    if (descriptor) Object.defineProperty(globalThis, "localStorage", descriptor); else Reflect.deleteProperty(globalThis, "localStorage");
  }
}

describe("CAD sheet scale", () => {
  beforeEach(() => resetStore(cadJob()));

  it("locks the exact sheet scale with the basis recorded as evidence", () => {
    const job = cadJob(); resetStore(job);
    withArchive(job, key => {
      useStudio.getState().applyCadViewScale(job.revision, key);
      const state = useStudio.getState();
      assert.equal(state.calibrationError, null);
      assert.equal(state.currentCalibration.locked, true);
      assert.equal(state.currentCalibration.coordinateSpace, "source-page-v1");
      assert.ok(Math.abs(state.scaleM - MM_PER_PT / 1000) < 1e-12);
      const candidate = state.currentCalibration.candidates.find(item => item.id === state.currentCalibration.selectedCandidateId)!;
      assert.equal(candidate.provenance.method, "CAD sheet units");
      assert.match(candidate.provenance.evidence, /1:50/);
      assert.match(candidate.provenance.evidence, /confirmed by block name WIN_1200MM/);
      assert.equal(candidate.confidence, 0.95);
      assert.equal(parseFencingJob(JSON.parse(JSON.stringify(state.job))).documents[0].cadView?.renderer, "cad-view-v1");
    });
  });

  it("is less confident, and says why, when the unit rests only on the header", () => {
    const job = cadJob({ unitVerified: false, unitBasis: "header $INSUNITS" }); resetStore(job);
    withArchive(job, key => {
      useStudio.getState().applyCadViewScale(job.revision, key);
      const state = useStudio.getState();
      const candidate = state.currentCalibration.candidates.find(item => item.id === state.currentCalibration.selectedCandidateId)!;
      assert.equal(candidate.confidence, 0.8);
      assert.match(candidate.provenance.evidence, /not corroborated by the drawing geometry/);
    });
  });

  it("refuses a stale revision and a missing recovery archive without changing anything", () => {
    const job = cadJob(); resetStore(job);
    const before = JSON.stringify(useStudio.getState().job);
    withArchive(job, () => {
      useStudio.getState().applyCadViewScale(job.revision + 1, "saved");
      assert.match(useStudio.getState().calibrationError!, /project changed/);
      useStudio.getState().applyCadViewScale(job.revision, "missing");
      assert.match(useStudio.getState().calibrationError!, /must be saved/);
    });
    assert.equal(JSON.stringify(useStudio.getState().job), before);
    assert.equal(useStudio.getState().currentCalibration.locked, false);
  });

  it("offers nothing for a document without a recorded CAD sheet", () => {
    const job = cadJob(null); resetStore(job);
    withArchive(job, key => {
      useStudio.getState().applyCadViewScale(job.revision, key);
      assert.match(useStudio.getState().calibrationError!, /original CAD drawing/);
      assert.equal(useStudio.getState().currentCalibration.locked, false);
    });
  });

  it("states no scale when the drawing's units are unknown", () => {
    const job = cadJob({ mmPerPt: null, ratio: null, unit: "", unitBasis: "", unitVerified: false }); resetStore(job);
    withArchive(job, key => {
      useStudio.getState().applyCadViewScale(job.revision, key);
      assert.match(useStudio.getState().calibrationError!, /units could not be determined/);
      assert.equal(useStudio.getState().currentCalibration.locked, false);
    });
  });

  it("never changes a scale once the sheet has measurements", () => {
    const job = cadJob(); resetStore(job);
    withArchive(job, key => {
      useStudio.getState().applyCadViewScale(job.revision, key);
      const store = useStudio.getState();
      store.setTool("length"); store.addPoint({ x: 0, y: 0 }); useStudio.getState().addPoint({ x: 100, y: 0 }); useStudio.getState().commitPending();
      const measured = JSON.stringify(useStudio.getState().job);
      useStudio.getState().applyCadViewScale(useStudio.getState().job.revision, key);
      assert.equal(JSON.stringify(useStudio.getState().job), measured);
      assert.match(useStudio.getState().calibrationError!, /measurements/);
    });
  });
});

describe("attachCadView at import", () => {
  const imported = (kind: "dxf" | "pdf"): ImportedPlan => ({
    revision: { ...createDefaultJob("2026-09-04T00:00:00.000Z").documents[0], id: "doc-1", kind, sha256: DXF_SHA, source: "web" },
    binary: { documentId: "doc-1", name: `plan.${kind}`, kind, mimeType: "x", sizeBytes: 1, sha256: DXF_SHA, bytes: new Uint8Array([1]) },
    takeoff: null,
    note: "Imported.",
  });
  const view = {
    sourceSha256: DXF_SHA, pdfSha256: PDF_SHA, pdfBytes: new Uint8Array([2]), takeoff: null, takeoffError: null,
    presentationModel: null, presentationModelError: null, linework: null,
    map: { kind: "cad", source: "plan.dxf", handles: {},
      pages: [{ n: 1, widthPt: 1, heightPt: 1, ratio: "1:50", mmPerPt: MM_PER_PT, unit: "mm", unitBasis: "block name DOOR_900MM", unitVerified: true, unitMismatch: false }] },
  } satisfies CadView;

  it("records the sheet on the revision for a DXF", async () => {
    const result = await attachCadView(imported("dxf"), async () => view);
    assert.deepEqual(result.revision.cadView, {
      renderer: "cad-view-v1", pdfSha256: PDF_SHA, widthPt: 1, heightPt: 1, ratio: "1:50", mmPerPt: MM_PER_PT,
      unit: "mm", unitBasis: "block name DOOR_900MM", unitVerified: true,
    });
    assert.match(result.note, /CAD sheet at 1:50/);
  });

  it("leaves a PDF alone and never calls the engine", async () => {
    let calls = 0;
    const result = await attachCadView(imported("pdf"), async () => { calls += 1; return view; });
    assert.equal(calls, 0);
    assert.equal(result.revision.cadView, undefined);
  });

  it("falls back to the legacy renderer, with the reason, when the engine is unavailable", async () => {
    const result = await attachCadView(imported("dxf"), async () => { throw new Error("The CAD view engine could not be reached."); });
    assert.equal(result.revision.cadView, undefined);
    assert.match(result.note, /CAD sheet view unavailable: The CAD view engine could not be reached\./);
  });
});
