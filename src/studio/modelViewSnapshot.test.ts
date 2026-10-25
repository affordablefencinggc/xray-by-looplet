import { test } from "node:test";
import assert from "node:assert/strict";
import { modelViewScopeKey, publishModelView, latestModelView, recordedModelView, matchingModelView, recordModelView, invalidateModelViews, viewerSessionOptionsKey } from "./modelViewSnapshot.ts";
const source = "a".repeat(64);
const project = "project-alpha";
const input = () => ({ projectId: project, documentId: "plan-a", sourceSha256: source, sceneId: "caroline", sceneSha256: "c".repeat(64), selection: null as string | null, view: { wireframe: false, roof: true, cutaway: false, explode: false, plan: false, level: "all" as const }, camera: { projection: "perspective" as const, position: [10, 20, 30] as [number, number, number], target: [0, 1, 2] as [number, number, number], up: [0, 1, 0] as [number, number, number], zoom: 1, near: .05, far: 400, projectionMatrix: [1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1] } });
test("high-rise floor identity survives camera recording and malformed IDs are rejected", () => {
  const data = input();
  const snapshot = publishModelView({ ...data, sceneId: "crown-wharf", view: { ...data.view, level: "L18" } });
  assert.equal(snapshot.view.level, "L18");
  assert.equal(recordModelView(project, "plan-a", source).view.level, "L18");
  for (const level of ["", "x".repeat(81), "floor with spaces"])
    assert.throws(() => publishModelView({ ...data, view: { ...data.view, level } }));
});
test("records actual structured camera only for the matching document and SHA", () => {
  invalidateModelViews(null, null, null); const snapshot = publishModelView(input());
  assert.equal(recordModelView(project, "plan-a", source), snapshot); assert.deepEqual(recordedModelView()?.camera.position, [10,20,30]);
  assert.equal(matchingModelView(snapshot, project, "plan-b", source), null); assert.equal(matchingModelView(snapshot, project, "plan-a", "b".repeat(64)), null);
  assert.throws(() => recordModelView(project, "plan-b", source), /matching source/);
});
test("published arrays are copied and immutable; recorded view stays separate from later orbit", () => {
  const data = input(), first = publishModelView(data); recordModelView(project, "plan-a", source);
  data.camera.position[0] = 99; data.camera.projectionMatrix[0] = 3;
  assert.equal(first.camera.position[0], 10); assert.equal(first.camera.projectionMatrix[0], 1);
  publishModelView(data); assert.equal(latestModelView()?.camera.position[0], 99); assert.equal(recordedModelView()?.camera.position[0], 10);
  assert.throws(() => { (first.camera.position as unknown as number[])[0] = 8; });
});
test("source replacement clears both views while same-source tab changes preserve them", () => {
  publishModelView(input()); recordModelView(project, "plan-a", source); invalidateModelViews(project, "plan-a", source); assert.ok(recordedModelView());
  invalidateModelViews(project, "plan-b", "b".repeat(64)); assert.equal(latestModelView(), null); assert.equal(recordedModelView(), null); assert.throws(() => recordModelView(project, "plan-a", source));
});
test("malformed projection, source or nonfinite camera cannot enter the session", () => {
  for (const mutate of [(x: ReturnType<typeof input>) => { x.projectId = ""; }, (x: ReturnType<typeof input>) => { x.camera.zoom = 0; }, (x: ReturnType<typeof input>) => { x.camera.position[0] = NaN; }, (x: ReturnType<typeof input>) => { x.sourceSha256 = "wrong"; }, (x: ReturnType<typeof input>) => { x.camera.projectionMatrix.pop(); }]) {
    const data = input(); mutate(data); assert.throws(() => publishModelView(data));
  }
});
test("identical view does not republish while scene and options remain immutable", () => {
  const data = input(), first = publishModelView(data); assert.equal(publishModelView(input()), first);
  data.view.roof = false; const second = publishModelView(data);
  assert.notEqual(second, first); assert.equal(first.view.roof, true); assert.equal(second.view.roof, false);
  assert.equal(second.sceneSha256, "c".repeat(64));
  assert.throws(() => publishModelView({ ...data, sceneSha256: "wrong" }));
  assert.throws(() => publishModelView({ ...data, view: { ...data.view, plan: true } }));
});

test("same document and SHA from a copied project never shares a camera or viewer-session key", () => {
  invalidateModelViews(null, null, null);
  const projectA = "synthetic-project-a", projectB = "synthetic-project-b";
  const snapshot = publishModelView({ ...input(), projectId: projectA });
  assert.equal(matchingModelView(snapshot, projectB, "plan-a", source), null);
  assert.throws(() => recordModelView(projectB, "plan-a", source), /matching source/);
  assert.equal(recordModelView(projectA, "plan-a", source), snapshot);
  assert.notEqual(
    viewerSessionOptionsKey(projectA, "plan-a", source),
    viewerSessionOptionsKey(projectB, "plan-a", source),
  );
  assert.equal(
    viewerSessionOptionsKey(projectA, "plan-a", source),
    modelViewScopeKey(projectA, "plan-a", source),
  );
  assert.throws(() => viewerSessionOptionsKey("", "plan-a", source), /Invalid model view source identity/);
  assert.throws(() => viewerSessionOptionsKey(projectA, "", source), /Invalid model view source identity/);
  invalidateModelViews(projectB, "plan-a", source);
  assert.equal(latestModelView(), null);
  assert.equal(recordedModelView(), null);
});
test("R-08: a snapshot keeps the selected part and the note typed when it was recorded", () => {
  invalidateModelViews(null, null, null);
  const published = publishModelView({ ...input(), selection: "wall-3" });
  assert.equal(published.selection, "wall-3"); assert.equal(published.annotation, "");
  const recordedView = recordModelView(project, "plan-a", source, "  Check   the corner  ");
  assert.equal(recordedView.selection, "wall-3"); assert.equal(recordedView.annotation, "Check the corner");
  assert.equal(recordedView.sourceSha256, source); assert.equal(recordedView.sceneSha256, "c".repeat(64));
  publishModelView({ ...input(), selection: null });
  assert.equal(recordedModelView()?.selection, "wall-3", "a later change of selection does not rewrite the record");
  assert.equal(recordedModelView()?.annotation, "Check the corner");
});
test("R-08: a note over the limit and a malformed selection are refused", () => {
  publishModelView(input());
  assert.throws(() => recordModelView(project, "plan-a", source, "x".repeat(301)), /within 300 characters/);
  assert.equal(recordModelView(project, "plan-a", source).annotation, "");
  for (const selection of ["", "x".repeat(301), "bad" + String.fromCharCode(1) + "id"]) assert.throws(() => publishModelView({ ...input(), selection }), /selection/);
});
test("R-08: the designed scene publishes a view, but recording a camera for a source drawing is refused with the existing message and records nothing", () => {
  invalidateModelViews(null, null, null);
  const designed = publishModelView({ ...input(), documentId: "designed", sourceSha256: "d".repeat(64), sceneId: "designed" });
  assert.equal(designed.documentId, "designed", "the designed scene does publish a view");
  const refusal = { message: "Open the matching source in Model before recording its camera." };
  for (const [documentId, sha] of [["plan-a", source], ["plan-a", "d".repeat(64)], ["designed", source], ["designed-2", "d".repeat(64)]] as const)
    assert.throws(() => recordModelView(project, documentId, sha), refusal, `${documentId} / ${sha.slice(0, 4)}`);
  assert.equal(recordedModelView(), null, "nothing was recorded by the refused attempts");
  invalidateModelViews(project, "plan-a", source);
  assert.equal(latestModelView(), null, "once the open source drawing is the active document the designed view is dropped");
});
