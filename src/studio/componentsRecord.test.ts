import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { componentsModelRevision, componentsRecordBinding } from "./componentsRecord.ts";
import { COMPONENTS_SCENE_ID, isComponentsSceneId, isTraceSceneId, traceRestoreAction, traceSceneDigest, traceSceneId, traceViewInput } from "./traceRecord.ts";
import { assertValidModelViewInput, type ModelViewSnapshot } from "./modelViewSnapshot.ts";
import type { PresentationModel } from "./sourceModel.ts";

// R-07/R-08 (2026-10-30): Visualise > 3D viewer > Source-linked components records a view like the other 3D models.
const SHA = "d".repeat(64);
const scope = (over: { sha?: string; project?: string; owner?: string | null; doc?: string } = {}) => ({
  job: { id: over.project ?? "job-cad", activeDocumentId: over.doc ?? "doc-dxf", documents: [{ id: "doc-dxf", sha256: SHA }] },
  activePlanProjectId: over.owner === undefined ? "job-cad" : over.owner,
  activePlanBinary: { documentId: "doc-dxf", sha256: over.sha ?? SHA, kind: "dxf" } as never,
});
const part = (nodeId: string, type: string, box: number[]) => ({ nodeId, type, box }) as unknown as PresentationModel["objects"][number];
const model = (objects = [part("n1", "DOOR_900MM", [0, 0, 0, 1, 2, 3]), part("n2", "WIN_1200MM", [2, 0, 1, 3, 1, 2])], sha = SHA) =>
  ({ schema: "xray.presentation-model/v1", source: { sha256: sha, name: "demo-house.dxf", units: "mm" }, bounds: { min: [0, 0, 0], max: [3, 2, 3] }, heightBasis: "assumed", objects }) as unknown as PresentationModel;
const camera = { position: [10, 20, 30] as const, target: [1, 2, 3] as const, up: [0, 1, 0] as const, zoom: 1, near: 0.1, far: 1e14, projectionMatrix: Array.from({ length: 16 }, (_, i) => (i % 5 === 0 ? 1 : 0)) };

describe("a recorded view of the source-linked components", () => {
  it("belongs to the open CAD drawing, and only while the model on screen is that drawing's", () => {
    assert.deepEqual(componentsRecordBinding(scope(), model()), { projectId: "job-cad", documentId: "doc-dxf", sourceSha256: SHA });
    assert.equal(componentsRecordBinding(scope(), model(undefined, "e".repeat(64))), undefined, "a model of other bytes");
    assert.equal(componentsRecordBinding(scope({ owner: "job-other" }), model()), undefined, "bytes loaded for another project");
    assert.equal(componentsRecordBinding(scope({ doc: "doc-other" }), model()), undefined, "another drawing is open");
    assert.equal(componentsRecordBinding(scope(), null), undefined, "no model on screen");
  });
  it("is a view the record store accepts, with its own scene id, which a trace viewer never takes and the components viewer always does", () => {
    const binding = componentsRecordBinding(scope(), model())!;
    const value = traceViewInput({ binding, mode: "components", sceneSha256: "c".repeat(64), wireframe: true, roofVisible: true, plan: false, selection: "n1", visibility: { hidden: [] }, camera });
    assert.equal(value.sceneId, COMPONENTS_SCENE_ID);
    assert.equal(traceSceneId("components"), "source-components");
    assert.doesNotThrow(() => assertValidModelViewInput(value as never));
    assert.equal(isComponentsSceneId("source-components") && !isTraceSceneId("source-components"), true);
    const pending = { schema: "xray.model-view/v5", ...value, capturedAt: new Date(0).toISOString(), annotation: "" } as unknown as ModelViewSnapshot;
    assert.equal(traceRestoreAction(pending, binding, "components", "c".repeat(64)), "apply");
    assert.equal(traceRestoreAction(pending, binding, "components", "9".repeat(64)), "stale", "the drawing was read differently since");
    assert.equal(traceRestoreAction(pending, binding, "components", null), "wait");
    assert.equal(traceRestoreAction(pending, binding, "plan-trace", "c".repeat(64)), "ignore", "a trace viewer does not take a components record");
    assert.equal(traceRestoreAction(pending, { ...binding, documentId: "doc-other" }, "components", "c".repeat(64)), "ignore");
    const trace = { ...pending, sceneId: "plan-trace" } as ModelViewSnapshot;
    assert.equal(traceRestoreAction(trace, binding, "components", "c".repeat(64)), "ignore", "the components viewer does not take a trace record");
    assert.equal(traceRestoreAction(trace, binding, "plan-trace", "c".repeat(64)), "apply", "the trace still takes its own");
  });
  it("its model revision is what the engine read: the same reading gives the same digest, another reading another", async () => {
    const a = componentsModelRevision(model()), b = componentsModelRevision(model());
    assert.equal(a, b);
    const moved = componentsModelRevision(model([part("n1", "DOOR_900MM", [0, 0, 0, 1, 2, 3]), part("n2", "WIN_1200MM", [2, 0, 1, 3.5, 1, 2])]));
    const fewer = componentsModelRevision(model([part("n1", "DOOR_900MM", [0, 0, 0, 1, 2, 3])]));
    assert.notEqual(a, moved); assert.notEqual(a, fewer);
    assert.equal(await traceSceneDigest(SHA, a, "components"), await traceSceneDigest(SHA, b, "components"));
    assert.notEqual(await traceSceneDigest(SHA, a, "components"), await traceSceneDigest(SHA, moved, "components"));
    assert.notEqual(await traceSceneDigest(SHA, a, "components"), await traceSceneDigest(SHA, a, "plan-trace"));
  });
  it("the viewer records the components under that binding, and the page no longer says they cannot be recorded", () => {
    const viewer = readFileSync(new URL("./SourceModelViewer.tsx", import.meta.url), "utf8");
    assert.match(viewer, /const binding = recordBinding \?\? componentsBinding;/);
    assert.match(viewer, /const traceMode: TraceMode = isFraming \? "framing" : isPlanTrace \? "plan-trace" : "components";/);
    assert.match(viewer, /void traceSceneDigest\(binding\.sourceSha256, recordRevision, traceMode\)/);
    assert.match(viewer, /traceRestoreAction\(pending, binding, traceMode, sceneDigest\)/);
    assert.doesNotMatch(viewer, /\(!isPlanTrace && !isFraming\)\) return;/, "the components are no longer left out of recording");
    const store = readFileSync(new URL("./modelViewSnapshot.ts", import.meta.url), "utf8");
    assert.doesNotMatch(store, /source-linked components cannot be recorded/);
  });
});
