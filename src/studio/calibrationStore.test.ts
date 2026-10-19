import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { createScaleCalibrationCandidate, createUnverifiedCalibration, lockCalibration } from "./calibration.ts";
import { createDefaultJob, parseFencingJob, type FencingJob } from "./domain.ts";
import { useStudio } from "./store.ts";
import { verifiedPlanRuntime } from "./testPlanRuntime.ts";

const provenance = {
  method: "store-test",
  evidence: "A scale explicitly supplied by the estimator for this test.",
  documentId: "doc-test",
  sourceSha256: "a".repeat(64),
};

function twoPageJob(): FencingJob {
  const job = createDefaultJob("2026-09-04T00:00:00.000Z");
  job.documents[0] = {
    ...job.documents[0],
    id: "doc-test",
    pageCount: 2,
    source: "web",
    sha256: "a".repeat(64),
  };
  job.activeDocumentId = "doc-test";
  // This fixture declares intrinsic page units; legacy fixtures below deliberately omit the marker.
  job.calibrations = [0,1].map(sheet=>({...createUnverifiedCalibration(sheet),coordinateSpace:"source-page-v1" as const}));
  return job;
}

function resetStore(job = twoPageJob()) {
  useStudio.setState({
    job,
    ...verifiedPlanRuntime(job),
    sheet: 0,
    currentCalibration: job.calibrations[0],
    scaleM: 1,
    calibrationCapture: null,
    calibrationError: null,
    pending: [],
    markups: [],
    selectedRunId: null,
    tool: "none",
  });
}

function declared(id: string, metresPerUnit: number) {
  return {
    id,
    source: "declared" as const,
    metresPerUnit,
    confidence: 0.95,
    provenance,
  };
}

describe("studio calibration store", () => {
  beforeEach(() => resetStore());
  it("persists a deliberate source-page rotation and binds the later calibration to that frame", () => {
    const job = twoPageJob();
    job.documents[0].kind = "pdf";
    resetStore(job);

    useStudio.getState().rotateSourcePage(0, "clockwise");
    assert.equal(useStudio.getState().calibrationError, null);
    assert.equal(useStudio.getState().job.calibrations[0].pageRotationDeg, 90);
    assert.equal(useStudio.getState().job.calibrations[1].pageRotationDeg, 0);

    useStudio.getState().ingestCalibrationCandidate(declared("rotated-source-scale", 0.01));
    let state = useStudio.getState();
    assert.equal(state.calibrationError, null);
    assert.equal(state.job.calibrations[0].candidates[0].pageRotationDeg, 90);

    state.lockCurrentCalibration();
    state = useStudio.getState();
    assert.equal(state.calibrationError, null);
    assert.equal(state.currentCalibration.locked, true);
    assert.equal(state.currentCalibration.candidates[0].pageRotationDeg, 90);
    const lockedJob = structuredClone(state.job);

    state.rotateSourcePage(0, "clockwise");
    state = useStudio.getState();
    assert.deepEqual(state.job, lockedJob);
    assert.match(state.calibrationError ?? "", /locked once calibration or measurements exist/);
  });

  it('applies a printed PDF scale only after preserving the prior calibration and refuses stale or measured sheets', () => {
    const job = twoPageJob(); const sha = 'a'.repeat(64);
    job.documents[0].sha256 = sha; job.documents[0].kind = 'pdf';
    delete job.calibrations[0].coordinateSpace;
    resetStore(job);
    useStudio.setState({activePlanBinary:{documentId:job.activeDocumentId!,name:'plan.pdf',kind:'pdf',mimeType:'application/pdf',sizeBytes:1,sha256:sha,bytes:new Uint8Array([1])}});
    const archive = JSON.stringify({projectId:job.id,revision:job.revision,sha256:sha,calibration:job.calibrations[0]});
    const descriptor = Object.getOwnPropertyDescriptor(globalThis,'localStorage');
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(key:string)=>key==='saved'?archive:null}});
    try {
      useStudio.getState().applyPrintedSheetScale(250,'Printed 1:250',job.revision,'missing');
      assert.equal(useStudio.getState().currentCalibration.locked,false);
      useStudio.getState().applyPrintedSheetScale(250,'Printed 1:250',job.revision+1,'saved');
      assert.equal(useStudio.getState().currentCalibration.locked,false);
      useStudio.getState().applyPrintedSheetScale(250,'Printed 1:250',job.revision,'saved');
      const next=useStudio.getState();
      assert.equal(next.calibrationError,null);assert.equal(next.currentCalibration.coordinateSpace,'source-page-v1');assert.equal(next.currentCalibration.locked,true);
      assert.ok(Math.abs(next.scaleM-250*0.0254/72)<1e-12);
      assert.equal(JSON.parse(archive).calibration.coordinateSpace,undefined);
      next.setTool('length');useStudio.getState().addPoint({x:0,y:0});useStudio.getState().addPoint({x:100,y:0});useStudio.getState().commitPending();
      const measured=JSON.stringify(useStudio.getState().job);
      useStudio.getState().applyPrintedSheetScale(100,'Changed scale',useStudio.getState().job.revision,'saved');
      assert.equal(JSON.stringify(useStudio.getState().job),measured);assert.match(useStudio.getState().calibrationError!,/measurements/);
    } finally { if(descriptor)Object.defineProperty(globalThis,'localStorage',descriptor);else Reflect.deleteProperty(globalThis,'localStorage'); }
  });
  it("preserves imported legacy evidence and rejects lock, retrace and recalibration authority",()=>{
    const store=useStudio.getState();store.ingestCalibrationCandidate(declared("old",.1));store.lockCurrentCalibration();
    const original=structuredClone(useStudio.getState().job);delete original.calibrations[0].coordinateSpace;
    resetStore(original);const before=JSON.stringify(original);useStudio.getState().setTool("length");useStudio.getState().addPoint({x:2,y:4});useStudio.getState().commitPending();useStudio.getState().startCalibrationCapture();useStudio.getState().lockCurrentCalibration();
    assert.equal(JSON.stringify(useStudio.getState().job),before);assert.match(useStudio.getState().calibrationError!,/legacy/i);assert.equal(useStudio.getState().calibrationCapture,null);assert.equal(useStudio.getState().pending.length,0);
  });

  it("refuses calibration candidates from another active source document", () => {
    const job = twoPageJob();
    resetStore(job);
    const before = JSON.stringify(job);
    useStudio.getState().ingestCalibrationCandidate({
      ...declared("foreign-source", 0.1),
      provenance: { ...provenance, documentId: "another-document" },
    });
    const state = useStudio.getState();
    assert.equal(JSON.stringify(state.job), before);
    assert.equal(state.currentCalibration.locked, false);
    assert.match(state.calibrationError ?? "", /different source document/i);
  });

  it("does not assign the active drawing hash to a candidate whose provenance omitted it", () => {
    const job = twoPageJob();
    resetStore(job);
    const before = JSON.stringify(useStudio.getState().job);
    useStudio.getState().ingestCalibrationCandidate({
      ...declared("missing-source-hash", 0.1),
      provenance: { ...provenance, sourceSha256: undefined },
    });
    const state = useStudio.getState();
    assert.equal(JSON.stringify(state.job), before);
    assert.equal(state.currentCalibration.candidates.length, 0);
    assert.match(state.calibrationError ?? "", /different source revision/i);
  });

  it("requires verified loaded bytes before calibration capture or candidate ingestion", () => {
    const job = twoPageJob();
    resetStore(job);
    const before = JSON.stringify(useStudio.getState().job);
    useStudio.setState({
      activePlanBinary: null,
      activePlanProjectId: null,
      assetReadiness: { document: { state: "missing", message: "Synthetic missing bytes" }, photos: {} },
    });

    useStudio.getState().startCalibrationCapture();
    assert.equal(useStudio.getState().calibrationCapture, null);
    assert.match(useStudio.getState().calibrationError ?? "", /Open and verify the matching original source drawing/i);

    useStudio.getState().ingestCalibrationCandidate(declared("no-loaded-bytes", 0.1));
    assert.equal(JSON.stringify(useStudio.getState().job), before);
    assert.equal(useStudio.getState().currentCalibration.candidates.length, 0);
    assert.match(useStudio.getState().calibrationError ?? "", /Open and verify the matching original source drawing/i);
  });

  it("refuses selecting a persisted candidate from another active source document", () => {
    const job = twoPageJob();
    const foreign = createScaleCalibrationCandidate({
      ...declared("foreign-selected", 0.1),
      provenance: { ...provenance, documentId: "another-document" },
    });
    job.calibrations[0] = {
      ...job.calibrations[0],
      candidates: [foreign],
      selectedCandidateId: null,
    };
    resetStore(job);
    const beforeJob = JSON.stringify(job);
    const beforeCalibration = structuredClone(useStudio.getState().currentCalibration);

    useStudio.getState().resolveCalibrationCandidate("foreign-selected");

    const state = useStudio.getState();
    assert.equal(JSON.stringify(state.job), beforeJob);
    assert.deepEqual(state.currentCalibration, beforeCalibration);
    assert.equal(state.currentCalibration.selectedCandidateId, null);
    assert.equal(state.currentCalibration.locked, false);
    assert.match(state.calibrationError ?? "", /different source document/i);
  });

  it("blocks drawing when a persisted locked calibration belongs to another source", () => {
    const job = twoPageJob();
    const foreign = createScaleCalibrationCandidate({
      ...declared("foreign-source", 0.1),
      provenance: { ...provenance, documentId: "another-document" },
    });
    job.calibrations[0] = lockCalibration({
      ...job.calibrations[0],
      coordinateSpace: "source-page-v1",
      candidates: [foreign],
    });
    resetStore(job);
    useStudio.getState().setTool("length");
    useStudio.getState().addPoint({ x: 0, y: 0 });
    useStudio.getState().addPoint({ x: 50, y: 0 });
    useStudio.getState().commitPending();
    assert.equal(useStudio.getState().job.runs.length, 0);
    assert.equal(useStudio.getState().pending.length, 0);
    assert.match(useStudio.getState().calibrationError ?? "", /different source document/i);

    useStudio.getState().lockCurrentCalibration();
    assert.match(useStudio.getState().calibrationError ?? "", /different source document/i);
  });

  it("isolates locked scales per page and loads only the current page scale", () => {
    const store = useStudio.getState();
    store.ingestCalibrationCandidate(declared("page-0", 0.1));
    useStudio.getState().lockCurrentCalibration();

    assert.equal(useStudio.getState().currentCalibration.sheet, 0);
    assert.equal(useStudio.getState().currentCalibration.locked, true);
    assert.equal(useStudio.getState().scaleM, 0.1);

    useStudio.getState().setSheet(1);
    assert.equal(useStudio.getState().currentCalibration.sheet, 1);
    assert.equal(useStudio.getState().currentCalibration.locked, false);
    assert.equal(useStudio.getState().scaleM, 1);

    useStudio.getState().ingestCalibrationCandidate(declared("page-1", 0.25));
    useStudio.getState().lockCurrentCalibration();
    useStudio.getState().setTool("length");
    useStudio.getState().addPoint({ x: 0, y: 0 });
    useStudio.getState().addPoint({ x: 8, y: 0 });
    useStudio.getState().commitPending();
    assert.equal(useStudio.getState().job.runs[0].lengthM, 2);
    assert.equal(useStudio.getState().job.runs[0].sheet, 1);

    useStudio.getState().setSheet(0);
    assert.equal(useStudio.getState().scaleM, 0.1);
    assert.equal(useStudio.getState().currentCalibration.selectedCandidateId, "page-0");
  });

  it("refuses to lock a calibration when the same document ID has changed source hash", () => {
    useStudio.getState().ingestCalibrationCandidate(declared("revision-a", 0.1));
    const before = JSON.stringify(useStudio.getState().job);
    const job = structuredClone(useStudio.getState().job);
    job.documents[0].sha256 = "b".repeat(64);
    resetStore(job);

    useStudio.getState().lockCurrentCalibration();

    assert.equal(JSON.stringify(useStudio.getState().job), JSON.stringify(job));
    assert.notEqual(JSON.stringify(useStudio.getState().job), before);
    assert.equal(useStudio.getState().currentCalibration.locked, false);
    assert.match(useStudio.getState().calibrationError ?? "", /different source revision/i);
  });

  it("blocks calibration locking and measurement on a registered superseded issue", () => {
    const job = twoPageJob();
    job.documents.push({ ...job.documents[0], id: "doc-current", name: "Synthetic-plan-current.pdf", sha256: "b".repeat(64) });
    job.sourceDrawingRegister = {
      schemaVersion: 1,
      drawings: [{
        id: "drawing-ground-floor",
        title: "Synthetic ground floor plan",
        drawingNumber: "A-01",
        discipline: "Architecture",
        revisions: [
          { documentId: "doc-test", sourceSha256: "a".repeat(64), revisionLabel: "A", issueDateText: null, metadataConfirmed: true, supersedesDocumentId: null },
          { documentId: "doc-current", sourceSha256: "b".repeat(64), revisionLabel: "B", issueDateText: null, metadataConfirmed: true, supersedesDocumentId: "doc-test" },
        ],
        currentDocumentId: "doc-current",
      }],
    };
    resetStore(job);
    useStudio.getState().ingestCalibrationCandidate(declared("superseded-revision-scale", 0.1));
    assert.equal(useStudio.getState().currentCalibration.candidates.length, 1);
    useStudio.getState().lockCurrentCalibration();
    assert.equal(useStudio.getState().currentCalibration.locked, false);
    assert.match(useStudio.getState().calibrationError ?? "", /not confirmed as current/);

    useStudio.getState().setTool("length");
    useStudio.getState().addPoint({ x: 0, y: 0 });
    useStudio.getState().addPoint({ x: 10, y: 0 });
    useStudio.getState().commitPending();
    assert.equal(useStudio.getState().job.runs.length, 0);
    assert.match(useStudio.getState().calibrationError ?? "", /not confirmed as current/);
  });

  it("requires explicit resolution before conflicting candidates can be locked", () => {
    useStudio.getState().ingestCalibrationCandidate(declared("declared", 0.1));
    useStudio.getState().ingestCalibrationCandidate({
      id: "inferred",
      source: "inferred",
      metresPerUnit: 0.2,
      confidence: 0.8,
      provenance: { ...provenance, method: "engine inference" },
    });

    assert.deepEqual(useStudio.getState().currentCalibration.conflict?.candidateIds, ["declared", "inferred"]);
    assert.equal(useStudio.getState().currentCalibration.selectedCandidateId, null);
    useStudio.getState().lockCurrentCalibration();
    assert.equal(useStudio.getState().currentCalibration.locked, false);
    assert.match(useStudio.getState().calibrationError ?? "", /conflict/i);

    useStudio.getState().resolveCalibrationCandidate("inferred");
    assert.equal(useStudio.getState().currentCalibration.conflict, null);
    assert.equal(useStudio.getState().currentCalibration.selectedCandidateId, "inferred");
    useStudio.getState().lockCurrentCalibration();
    assert.equal(useStudio.getState().currentCalibration.locked, true);
    assert.equal(useStudio.getState().scaleM, 0.2);
  });

  it("captures exactly two points and creates or updates a manual candidate", () => {
    useStudio.getState().startCalibrationCapture();
    useStudio.getState().addPoint({ x: 10, y: 5 });
    useStudio.getState().addPoint({ x: 20, y: 5 });
    useStudio.getState().addPoint({ x: 30, y: 5 });
    assert.equal(useStudio.getState().calibrationCapture?.points.length, 2);
    assert.match(useStudio.getState().calibrationError ?? "", /already captured/i);

    useStudio.getState().upsertManualCalibrationCandidate({ coordinateSpace: "source-page-v1",
      distance: { value: 5, unit: "m" },
      provenance: { ...provenance, method: "two-point ruler" },
    });
    assert.equal(useStudio.getState().currentCalibration.candidates.length, 1);
    assert.equal(useStudio.getState().currentCalibration.metresPerUnit, 0.5);
    assert.equal(useStudio.getState().currentCalibration.locked, false);

    useStudio.getState().startCalibrationCapture();
    useStudio.getState().addCalibrationPoint({ x: 0, y: 0 });
    useStudio.getState().addCalibrationPoint({ x: 20, y: 0 });
    useStudio.getState().upsertManualCalibrationCandidate({ coordinateSpace: "source-page-v1",
      distance: { value: 5, unit: "m" },
      provenance: { ...provenance, method: "corrected two-point ruler" },
    });
    assert.equal(useStudio.getState().currentCalibration.candidates.length, 1);
    assert.equal(useStudio.getState().currentCalibration.metresPerUnit, 0.25);
  });

  it("fails closed for metric markups until the current page calibration is locked", () => {
    useStudio.getState().setScale(99);
    assert.equal(useStudio.getState().scaleM, 1);
    assert.match(useStudio.getState().calibrationError ?? "", /verified calibration/i);

    useStudio.getState().setTool("length");
    useStudio.getState().addPoint({ x: 0, y: 0 });
    useStudio.getState().addPoint({ x: 100, y: 0 });
    assert.equal(useStudio.getState().job.runs.length, 0);
    assert.equal(useStudio.getState().markups.length, 0);
    assert.equal(useStudio.getState().pending.length, 0);
    assert.match(useStudio.getState().calibrationError ?? "", /lock a verified calibration/i);

    useStudio.getState().setTool("area");
    useStudio.setState({ pending: [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 2 }] });
    useStudio.getState().commitPending();
    assert.equal(useStudio.getState().markups.length, 0);

    useStudio.getState().setTool("count");
    useStudio.getState().addPoint({ x: 4, y: 5 });
    assert.equal(useStudio.getState().job.gates.length, 0, "gate openings require an associated measured run");
    assert.match(useStudio.getState().traceError ?? "", /select a (?:fence )?run/i);
  });

  it("uses the locked calibration itself for length and area measurements", () => {
    useStudio.getState().ingestCalibrationCandidate(declared("trusted", 0.5));
    useStudio.getState().lockCurrentCalibration();
    useStudio.setState({ scaleM: 999 });

    useStudio.getState().setTool("length");
    useStudio.getState().addPoint({ x: 0, y: 0 });
    useStudio.getState().addPoint({ x: 4, y: 0 });
    useStudio.getState().commitPending();
    assert.equal(useStudio.getState().job.runs[0].lengthM, 2);

    useStudio.getState().setTool("area");
    useStudio.setState({ pending: [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 2 }] });
    useStudio.getState().commitPending();
    const area = useStudio.getState().markups.find((markup) => markup.kind === "area");
    assert.equal(area?.value, 0.5);
  });

  it("round-trips the page calibration through the durable job schema", () => {
    useStudio.getState().ingestCalibrationCandidate(declared("persisted", 0.125));
    useStudio.getState().lockCurrentCalibration();
    const parsed = parseFencingJob(JSON.stringify(useStudio.getState().job));

    resetStore(parsed);
    useStudio.getState().setSheet(0);
    assert.equal(useStudio.getState().currentCalibration.locked, true);
    assert.equal(useStudio.getState().currentCalibration.selectedCandidateId, "persisted");
    assert.equal(useStudio.getState().scaleM, 0.125);

    useStudio.getState().unlockCurrentCalibration();
    assert.equal(useStudio.getState().scaleM, 1);
    assert.equal(useStudio.getState().currentCalibration.locked, false);
    assert.equal(useStudio.getState().job.calibrations[0].candidates[0].id, "persisted");
  });
});
