import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { restoreProjectMaterials } from "./projectMaterials.ts";
import { syncTakeoffItemsToProjectMaterials } from "./syncTakeoffToMaterials.ts";
import { useStudio } from "../store.ts";
import { createDefaultJob } from "../domain.ts";
import { createUnverifiedCalibration } from "../calibration.ts";
import { verifiedPlanRuntime } from "../testPlanRuntime.ts";
import { listTakeoffMeasurements } from "../takeoffItems.ts";
import { sourceDrawingRevisionContext } from "../calibrationRevision.ts";

describe("Takeoff join-up regressions (Fabel Findings 16-30)", () => {
  it("syncs verified engine scale from Visualise to Takeoff, immediately computes rectangle area (m²) + perimeter (m), and flows measured Takeoff items into Project material takeoff", () => {
    const previousState = useStudio.getState();
    try {
      const sha = "c".repeat(64);
      const job = createDefaultJob("2026-12-09T00:00:00.000Z");
      job.documents = [
        {
          id: "doc-ebden",
          name: "27 Ebden Street.pdf",
          kind: "pdf",
          importedAt: job.createdAt,
          pageCount: 12,
          sha256: sha,
          source: "web",
        },
      ];
      job.activeDocumentId = "doc-ebden";
      job.sourceDrawingRegister = {
        schemaVersion: 1,
        drawings: [
          {
            id: "drawing-ebden",
            title: "27 Ebden Street",
            drawingNumber: null,
            discipline: null,
            currentDocumentId: "doc-ebden",
            revisions: [
              {
                documentId: "doc-ebden",
                sourceSha256: sha,
                revisionLabel: "Issue 1",
                issueDateText: null,
                metadataConfirmed: true,
                supersedesDocumentId: null,
              },
            ],
          },
        ],
      };
      job.calibrations = [{ ...createUnverifiedCalibration(7), coordinateSpace: "source-page-v1" as const }];
      useStudio.setState({
        job,
        ...verifiedPlanRuntime(job),
        sheet: 7, // Sheet 8 (0-based index 7)
        currentCalibration: job.calibrations[0],
        scaleM: 1,
        calibrationCapture: null,
        calibrationError: null,
        traceError: null,
        pending: [],
        markups: [],
        selectedRunId: null,
        tool: "none",
      });

      // 1. Registered drawing lineage is "current" (not "unregistered source")
      const lineage = sourceDrawingRevisionContext(useStudio.getState().job);
      assert.equal(lineage.status, "current");

      // 2. Visualise verified engine scale (1:100 -> 35.2778 mm/pt) syncs cleanly to Takeoff sheet 8
      useStudio.getState().syncVerifiedEngineScale(7, 35.2777778, "1:100", {
        documentId: "doc-ebden",
        sha256: sha,
      });
      let state = useStudio.getState();
      assert.equal(state.currentCalibration.locked, true, "Synced engine scale must be locked in Takeoff");
      assert.equal(state.currentCalibration.candidates[0]?.provenance.method, "X-Ray engine verified scale");

      // 3. Drawing a Rectangle immediately measures BOTH area (m²) AND perimeter (m) without 3 extra steps
      state.setTool("rect");
      state.addPoint({ x: 0, y: 0 });
      useStudio.getState().addPoint({ x: 411.3, y: 238.4 }); // ~14.51 m x 8.41 m = ~122.0 m², perimeter ~45.8 m
      state = useStudio.getState();
      const measurements = listTakeoffMeasurements(state.job, { sourceReady: true });
      const areaRow = measurements.find((m) => m.entityType === "area");
      const perimRow = measurements.find((m) => m.entityType === "perimeter");
      assert.ok(
        areaRow && areaRow.quantity !== null && areaRow.quantity > 120 && areaRow.quantity < 124,
        `Expected ~122 m² immediate area, got ${JSON.stringify(areaRow)}`,
      );
      assert.ok(
        perimRow && perimRow.quantity !== null && perimRow.quantity > 45 && perimRow.quantity < 46.5,
        `Expected ~45.8 m immediate perimeter, got ${JSON.stringify(perimRow)}`,
      );

      // 4. Named Takeoff item flows straight into Project Material Register (never 0 lines) and auto-attaches source
      state.addTakeoffItem({ name: "House Floor Area", kind: "area", wastePercent: 0 });
      state = useStudio.getState();
      const floorItem = state.job.takeoffItems?.find((item) => item.name === "House Floor Area");
      assert.ok(floorItem);
      state.assignTakeoffItem("area", areaRow!.entityId, floorItem!.id);
      state = useStudio.getState();

      const emptyStorage = { getItem: () => null, setItem: () => {} };
      const emptyReg = restoreProjectMaterials(emptyStorage, state.job.id).value;
      const synced = syncTakeoffItemsToProjectMaterials(emptyReg, state.job, { sourceReady: true });
      assert.equal(synced.changed, true);
      assert.equal(synced.syncedCount, 1);
      assert.equal(synced.next.sources.length, 1, "Active drawing must be auto-registered under Source documents");
      assert.equal(synced.next.materials.length, 1, "Measured Takeoff item must appear in Project material takeoff");
      assert.equal(synced.next.materials[0].stock.description, "House Floor Area");
      assert.equal(synced.next.materials[0].stock.unit, "m2");
      assert.ok((synced.next.materials[0].stock.quantity ?? 0) > 120);
      assert.equal(synced.next.materials[0].evidence[0]?.page, 8);

      // Idempotent second sync makes zero duplicate lines
      const again = syncTakeoffItemsToProjectMaterials(synced.next, state.job, { sourceReady: true });
      assert.equal(again.changed, false);
      assert.equal(again.next.materials.length, 1);
    } finally {
      useStudio.setState(previousState, true);
    }
  });

  it("ComponentsPane defaults to Project material takeoff (quantities) and jobForImportedPlan auto-registers verified imports", () => {
    const studioSrc = readFileSync(new URL("../Studio.tsx", import.meta.url), "utf8");
    const fnStart = studioSrc.indexOf("function ComponentsPane()");
    const fnSlice = studioSrc.slice(fnStart, fnStart + 600);
    assert.match(fnSlice, /useState\(\(\) => active\?\.sha256 !== CONNECTION_SOURCE\.sha256\)/);

    const storeSrc = readFileSync(new URL("../store.ts", import.meta.url), "utf8");
    const impStart = storeSrc.indexOf("function jobForImportedPlan(");
    const impSlice = storeSrc.slice(impStart, impStart + 2200);
    assert.match(impSlice, /sourceDrawingRegister/);
    assert.match(impSlice, /metadataConfirmed:\s*true/);
  });
});
