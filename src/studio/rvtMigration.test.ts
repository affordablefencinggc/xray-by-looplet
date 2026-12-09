import test from "node:test";
import assert from "node:assert/strict";
import { inspectPlanBytes, isIfcFileName, PlanInspectionError, RVT_MIGRATION_NOTE } from "./documents.ts";
import { importIfcModelFile, importPlanFiles, splitIfcPlanFiles } from "./engine.ts";
import { exportIfc } from "./architect/ifc.ts";
import { demonstration } from "./architect/model.ts";
import { getCadRvtStatus } from "../lib/cadRvt.server.ts";
import { inspectRevitFile } from "./formats/rvtInspector.ts";
import { createDefaultJob, getJobBlockers } from "./domain.ts";
import { createTwoPointCalibrationCandidate, lockCalibration } from "./calibration.ts";
import { getQuoteReadiness } from "./quoteReadiness.ts";

test(".rvt returns helpful Revit migration note in inspectPlanBytes and importPlanFiles (zero Autodesk API)", async () => {
  await assert.rejects(
    inspectPlanBytes({ name: "MyBuilding.rvt", bytes: new Uint8Array([1, 2, 3]), source: "web" }),
    (err: unknown) => err instanceof PlanInspectionError && err.code === "unsupported" && err.message === RVT_MIGRATION_NOTE,
  );

  // Even empty or huge .rvt File selections surface the helpful migration note cleanly
  const rvtFile = new File([], "EmptyModel.RVT");
  await assert.rejects(
    importPlanFiles([rvtFile]),
    (err: unknown) => err instanceof Error && err.message.includes(RVT_MIGRATION_NOTE),
  );

  const status = getCadRvtStatus({ APS_CLIENT_ID: "x", APS_CLIENT_SECRET: "y" });
  assert.equal(status.apsConfigured, false);
  assert.doesNotMatch(status.reason ?? "", /APS_CLIENT_ID|APS_CLIENT_SECRET/);

  // Build minimal valid 512-byte OLE2 header to verify inspectRevitFile geometryNote has zero APS refs
  const ole2 = new Uint8Array(512);
  ole2.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1], 0);
  const inspected = await inspectRevitFile(ole2, "Test.rvt");
  assert.doesNotMatch(inspected.geometryNote, /APS_CLIENT_ID|APS_CLIENT_SECRET/);
  assert.match(inspected.geometryNote, /IFC4/);
});

test("#100: quote readiness accepts area measurements bound to locked calibrated drawing without linear runs", () => {
  const job = createDefaultJob("2026-12-09T00:00:00.000Z");
  const sha = "a".repeat(64);
  job.documents[0] = { ...job.documents[0], source: "web", pageCount: 1, sha256: sha };
  const manual = createTwoPointCalibrationCandidate({
    id: "cal-1",
    source: "manual",
    points: [{ x: 0, y: 0 }, { x: 10, y: 0 }],
    distance: { value: 10, unit: "m" },
    transform: job.calibrations[0].transform,
    confidence: 1,
    provenance: { method: "two-point", evidence: "Known length", documentId: job.activeDocumentId, sourceSha256: sha },
  });
  job.calibrations[0] = lockCalibration({
    ...job.calibrations[0],
    coordinateSpace: "source-page-v1",
    candidates: [manual],
  });
  job.annotations = [
    {
      id: "area-1",
      kind: "area",
      label: "Slab footprint",
      value: 120,
      unit: "m2",
      sheet: 0,
      points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 12 }, { x: 0, y: 12 }],
      documentId: job.activeDocumentId!,
      sourceSha256: sha,
      coordinateSpace: "source-page-v1",
    },
  ];
  assert.deepEqual(getJobBlockers(job), []);
  const readiness = getQuoteReadiness(job, {
    document: { state: "ready", message: null },
    photos: {},
  });
  assert.equal(readiness.ready, true);
  assert.deepEqual(readiness.blockers, []);
});

test(".ifc files split cleanly and import into ArchitectProject + 3D Designed scene via importIfcModelFile", async () => {
  const ifcText = exportIfc(demonstration("ifc-drop-proj"));
  const ifcFile = new File([ifcText], "Building.ifc", { type: "application/octet-stream" });
  const pdfFile = new File([new Uint8Array([1, 2])], "Plan.pdf", { type: "application/pdf" });
  assert.equal(isIfcFileName("Building.IFC"), true);
  const { ifcFiles, planFiles } = splitIfcPlanFiles([ifcFile, pdfFile]);
  assert.equal(ifcFiles.length, 1);
  assert.equal(planFiles.length, 1);

  const map = new Map<string, string>();
  const storage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
  };
  const imported = await importIfcModelFile(ifcFile, "ifc-drop-proj", storage);
  assert.equal(imported.project.id, "ifc-drop-proj");
  assert.ok(imported.project.walls.length > 0);
  assert.ok(imported.scene.objects.length > 0);
  assert.match(imported.summary, /Imported Building\.ifc/);
});
