import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { renderViewTarget } from "./renderViewTarget.ts";
import {
  DESIGNED_VIEW_DOCUMENT_ID, loadRecordedModelView, modelViewRecordKey, pruneStoredModelViews, publishModelView, readStoredModelView, recordModelView, recordedModelView,
  type ModelViewSnapshot,
} from "./modelViewSnapshot.ts";

// R-07/R-08 (2026-10-30): an authored design records, keeps and restores a view the same way as a drawing's model.
class MemoryStorage {
  private map = new Map<string, string>();
  get length() { return this.map.size; }
  key(index: number) { return [...this.map.keys()][index] ?? null; }
  getItem(key: string) { return this.map.has(key) ? this.map.get(key)! : null; }
  setItem(key: string, value: string) { this.map.set(key, String(value)); }
  removeItem(key: string) { this.map.delete(key); }
  keys() { return [...this.map.keys()]; }
}
const storage = new MemoryStorage();
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });

const project = "project-design", drawing = "plan-a", drawingSha = "a".repeat(64), designSha = "d".repeat(64), laterDesignSha = "e".repeat(64);
const view = (documentId: string, sourceSha256: string, sceneId: string, sceneSha256: string, projectId = project) => ({
  projectId, documentId, sourceSha256, sceneId, sceneSha256, selection: "wall-3" as string | null,
  view: { wireframe: true, roof: false, cutaway: false, explode: false, plan: false, level: "all" },
  appearance: { preset: "cobalt" as const, background: "#14255F", wire: "#DBE4FF", opacity: 0.82, lighting: 1.4, shadows: true, modelPalette: "source" as const, modelColor: "#C7C5BC", environment: "storm" as const, animateWeather: false, weatherIntensity: 0.3 },
  camera: { projection: "perspective" as const, position: [5, 16, -1] as [number, number, number], target: [0, 1, 2] as [number, number, number], up: [0, 1, 0] as [number, number, number], zoom: 1, near: 0.05, far: 400, projectionMatrix: Array.from({ length: 16 }, (_, i) => (i % 5 === 0 ? 1 : 0)) },
});
const source = { documentId: drawing, sha256: drawingSha, name: "viewpoint-source.svg" };
const design = { source: { sha256: designSha, name: "Designed model (no source drawing)", title: "Courtyard studio" } };
const scope = { jobId: project, documentId: drawing, sha256: drawingSha };

describe("which model the Render page records", () => {
  it("is the authored design while it is the model last shown in Model", () => {
    const latest = publishModelView(view(DESIGNED_VIEW_DOCUMENT_ID, designSha, "designed", "f".repeat(64)));
    assert.deepEqual(renderViewTarget({ projectId: project, activeDocumentId: drawing, source, design, designScope: scope, latest }),
      { documentId: DESIGNED_VIEW_DOCUMENT_ID, sha256: designSha, name: "Courtyard studio", designed: true });
    // a design shown without a drawing open is recorded the same way
    assert.equal(renderViewTarget({ projectId: project, activeDocumentId: null, source: null, design, designScope: { jobId: project, documentId: null, sha256: null }, latest })?.designed, true);
  });
  it("is the open drawing otherwise: its own model shown, a design of another drawing, an earlier design revision, another project", () => {
    const drawingView = publishModelView(view(drawing, drawingSha, "ruffles", "c".repeat(64)));
    assert.deepEqual(renderViewTarget({ projectId: project, activeDocumentId: drawing, source, design, designScope: scope, latest: drawingView }), { documentId: drawing, sha256: drawingSha, name: "viewpoint-source.svg", designed: false });
    const designView = publishModelView(view(DESIGNED_VIEW_DOCUMENT_ID, designSha, "designed", "f".repeat(64)));
    assert.equal(renderViewTarget({ projectId: project, activeDocumentId: drawing, source, design, designScope: { ...scope, documentId: "plan-b" }, latest: designView })?.designed, false);
    assert.equal(renderViewTarget({ projectId: project, activeDocumentId: drawing, source, design: { source: { ...design.source, sha256: laterDesignSha } }, designScope: scope, latest: designView })?.designed, false);
    assert.equal(renderViewTarget({ projectId: "project-other", activeDocumentId: drawing, source, design, designScope: { ...scope, jobId: "project-other" }, latest: designView })?.designed, false);
    assert.equal(renderViewTarget({ projectId: project, activeDocumentId: drawing, source, design: null, designScope: null, latest: designView })?.designed, false);
    assert.equal(renderViewTarget({ projectId: project, activeDocumentId: null, source: null, design: null, designScope: null, latest: null }), null);
  });
});

describe("a recorded design view on this device", () => {
  it("is recorded under the design, read back after the session forgets it, and kept by the drawing clean-up", () => {
    publishModelView(view(drawing, drawingSha, "ruffles", "c".repeat(64)));
    recordModelView(project, drawing, drawingSha, "drawing view");
    storage.setItem(modelViewRecordKey(project, "plan-gone", "b".repeat(64)), storage.getItem(modelViewRecordKey(project, drawing, drawingSha))!);
    publishModelView(view(DESIGNED_VIEW_DOCUMENT_ID, designSha, "designed", "f".repeat(64)));
    const recorded = recordModelView(project, DESIGNED_VIEW_DOCUMENT_ID, designSha, "  Check   the stair corner ");
    assert.equal(recorded.annotation, "Check the stair corner");
    const stored = readStoredModelView(storage, project, DESIGNED_VIEW_DOCUMENT_ID, designSha) as ModelViewSnapshot;
    assert.equal(stored.sceneSha256, "f".repeat(64));
    assert.equal(stored.selection, "wall-3");
    assert.equal(stored.appearance?.environment, "storm");
    assert.deepEqual(stored.camera.position, [5, 16, -1]);
    // the drawings' clean-up removes the record of a drawing no longer in the project, and leaves the design's record and the session's record alone
    const { removed } = pruneStoredModelViews(project, [{ id: drawing, sha256: drawingSha }]);
    assert.equal(removed, 1);
    assert.equal(storage.getItem(modelViewRecordKey(project, "plan-gone", "b".repeat(64))), null);
    assert.notEqual(storage.getItem(modelViewRecordKey(project, DESIGNED_VIEW_DOCUMENT_ID, designSha)), null, "the design record stays");
    assert.notEqual(storage.getItem(modelViewRecordKey(project, drawing, drawingSha)), null, "the drawing's own record stays");
    assert.equal(recordedModelView()?.documentId, DESIGNED_VIEW_DOCUMENT_ID, "the session keeps the design record");
    assert.equal(loadRecordedModelView(project, DESIGNED_VIEW_DOCUMENT_ID, designSha)?.annotation, "Check the stair corner");
  });
  it("an earlier design revision's record goes once a later revision is the design shown; another project's, and the drawing's, stay", () => {
    publishModelView(view(DESIGNED_VIEW_DOCUMENT_ID, designSha, "designed", "f".repeat(64), "project-other"));
    recordModelView("project-other", DESIGNED_VIEW_DOCUMENT_ID, designSha, "other project");
    publishModelView(view(DESIGNED_VIEW_DOCUMENT_ID, laterDesignSha, "designed", "9".repeat(64)));
    recordModelView(project, DESIGNED_VIEW_DOCUMENT_ID, laterDesignSha, "later revision");
    assert.notEqual(storage.getItem(modelViewRecordKey(project, DESIGNED_VIEW_DOCUMENT_ID, designSha)), null, "recording never deletes: only the clean-up does");
    assert.equal(pruneStoredModelViews(project, [{ id: drawing, sha256: drawingSha }]).removed, 0, "with no design shown, no design record is judged");
    assert.equal(pruneStoredModelViews(project, [{ id: drawing, sha256: drawingSha }], laterDesignSha).removed, 1);
    assert.equal(storage.getItem(modelViewRecordKey(project, DESIGNED_VIEW_DOCUMENT_ID, designSha)), null, "the earlier revision's record went");
    assert.equal(readStoredModelView(storage, project, DESIGNED_VIEW_DOCUMENT_ID, laterDesignSha)?.annotation, "later revision");
    assert.equal(recordedModelView()?.annotation, "later revision", "the session keeps the current revision's record");
    assert.equal(readStoredModelView(storage, "project-other", DESIGNED_VIEW_DOCUMENT_ID, designSha)?.annotation, "other project");
    assert.notEqual(storage.getItem(modelViewRecordKey(project, drawing, drawingSha)), null, "the drawing's record is not a design record");
    // a session record of a revision the clean-up drops is forgotten with it
    publishModelView(view(DESIGNED_VIEW_DOCUMENT_ID, designSha, "designed", "f".repeat(64)));
    recordModelView(project, DESIGNED_VIEW_DOCUMENT_ID, designSha, "earlier again");
    pruneStoredModelViews(project, [{ id: drawing, sha256: drawingSha }], laterDesignSha);
    assert.equal(recordedModelView(), null);
  });
});

describe("the Render page", () => {
  it("records, reads back and restores the target model, and says when it is the authored design", () => {
    const page = readFileSync(new URL("./RenderStudio.tsx", import.meta.url), "utf8");
    assert.match(page, /const target = renderViewTarget\(\{ projectId: s\.job\.id, activeDocumentId: s\.job\.activeDocumentId, source, design: s\.designedBuilding, designScope: s\.designedBuildingScope, latest \}\);/);
    assert.match(page, /const available = !blockedReason && matchingModelView\(latest, s\.job\.id, target\?\.documentId, target\?\.sha256\);/);
    assert.match(page, /const captured = matchingModelView\(saved, s\.job\.id, target\?\.documentId, target\?\.sha256\);/);
    assert.match(page, /const loaded = loadRecordedModelView\(s\.job\.id, target\.documentId, target\.sha256\);/);
    assert.match(page, /const view = recordModelView\(s\.job\.id, target\.documentId, target\.sha256, snapshotNote\);/);
    assert.match(page, /data-testid="render-view-target"/);
    assert.doesNotMatch(page, /recordModelView\(s\.job\.id, source\./);
    assert.match(page, /pruneStoredModelViews\(s\.job\.id, s\.job\.documents\.map\(\(d\) => \(\{ id: d\.id, sha256: d\.sha256 \}\)\), boundDesignSha\)/);
  });
});
