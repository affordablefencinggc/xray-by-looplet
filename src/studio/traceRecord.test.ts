import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MAX_RECORDED_FAR, TRACE_AXES_REVISION, TRACE_RESTORE_STALE, isTraceSceneId, traceRestoreAction, traceSceneDigest, traceSceneId, traceViewInput } from "./traceRecord.ts";
import { assertValidModelViewInput } from "./modelViewSnapshot.ts";
import type { ModelViewSnapshot } from "./modelViewSnapshot.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const SHA = "b".repeat(64);
const binding = { projectId: "job-1", documentId: "doc-1", sourceSha256: SHA };
const camera = { position: [10, 20, 30] as const, target: [1, 2, 3] as const, up: [0, 1, 0] as const, zoom: 1, near: 0.001, far: 1e14, projectionMatrix: Array.from({ length: 16 }, (_, i) => (i % 5 === 0 ? 1 : 0)) };
const input = (extra: Partial<Parameters<typeof traceViewInput>[0]> = {}) => traceViewInput({ binding, mode: "plan-trace", sceneSha256: "c".repeat(64), wireframe: true, roofVisible: false, plan: false, selection: null, visibility: { hidden: [] }, camera, ...extra });
const pending = (extra: Partial<ModelViewSnapshot> = {}) => ({ schema: "xray.model-view/v4", ...input(), capturedAt: new Date(0).toISOString(), annotation: "", ...extra }) as unknown as ModelViewSnapshot;

test("the trace's view is a view the record store accepts, even though the viewer's far plane is 1e14", () => {
  const value = input();
  assert.equal(value.camera.far, MAX_RECORDED_FAR);
  assert.doesNotThrow(() => assertValidModelViewInput(value as never));
  assert.equal(value.sceneId, "plan-trace");
  assert.equal(value.view.roof, false);
  const filtered = input({ visibility: { hidden: ["layer:brick", "phase:before"] } });
  assert.deepEqual(filtered.visibility.hidden, ["layer:brick", "phase:before"]);
  assert.equal(input({ mode: "framing" }).sceneId, "trace-framing");
  assert.equal(input({ plan: true }).view.plan, true);
  const planView = input({ plan: true });
  assert.equal(planView.camera.projection, "perspective", "the trace viewer reports its actual camera projection");
  assert.doesNotThrow(() => assertValidModelViewInput(planView as never), "top-down Plan mode is valid with the trace viewer's perspective camera");
  assert.equal(isTraceSceneId("plan-trace") && isTraceSceneId("trace-framing"), true);
  assert.equal(isTraceSceneId("ruffles") || isTraceSceneId("designed"), false);
  assert.equal(traceSceneId("plan-trace"), "plan-trace");
});

test("the same trace gives the same digest; another page, framing state or mode gives another", async () => {
  const a = await traceSceneDigest(SHA, "6:0:trace", "plan-trace");
  assert.match(a, /^[a-f0-9]{64}$/);
  assert.equal(a, await traceSceneDigest(SHA, "6:0:trace", "plan-trace"));
  assert.notEqual(a, await traceSceneDigest(SHA, "7:0:trace", "plan-trace"), "another page");
  assert.notEqual(a, await traceSceneDigest(SHA, "6:568:framed", "plan-trace"), "framing done");
  assert.notEqual(a, await traceSceneDigest(SHA, "6:0:trace", "framing"), "another mode");
  assert.notEqual(a, await traceSceneDigest("d".repeat(64), "6:0:trace", "plan-trace"), "another drawing");
});

test("a restore request means: ignore, wait, stale or apply, for the trace viewer", () => {
  const digest = "c".repeat(64);
  assert.equal(traceRestoreAction(null, binding, "plan-trace", digest), "ignore", "nothing pending");
  assert.equal(traceRestoreAction(pending(), undefined, "plan-trace", digest), "ignore", "a viewer that is not the plan trace");
  assert.equal(traceRestoreAction(pending({ sceneId: "ruffles-reconstruction" }), binding, "plan-trace", digest), "ignore", "another kind of model");
  assert.equal(traceRestoreAction(pending({ projectId: "job-2" }), binding, "plan-trace", digest), "ignore", "another project");
  assert.equal(traceRestoreAction(pending({ documentId: "doc-2" }), binding, "plan-trace", digest), "ignore", "another drawing");
  assert.equal(traceRestoreAction(pending({ sourceSha256: "e".repeat(64) }), binding, "plan-trace", digest), "ignore", "another source");
  assert.equal(traceRestoreAction(pending(), binding, "plan-trace", null), "wait", "the digest is not ready");
  assert.equal(traceRestoreAction(pending(), binding, "framing", digest), "wait", "the plain trace was recorded, the framed one is showing");
  assert.equal(traceRestoreAction(pending(), binding, "plan-trace", digest), "apply");
  assert.equal(traceRestoreAction(pending(), binding, "plan-trace", "f".repeat(64)), "stale", "the trace has changed since");
  assert.match(TRACE_RESTORE_STALE, /earlier trace of this drawing/);
});

test("the trace viewer publishes its camera and applies a saved view; the Model viewer sends the restore to it; the record page no longer calls the trace unrecordable", () => {
  const viewer = read("./SourceModelViewer.tsx");
  assert.match(viewer, /publishModelView\(traceViewInput\(\{/);
  assert.match(viewer, /roofVisible: !visibilityRef\.current\.hidden\.includes\("kind:roof"\)/);
  assert.match(viewer, /visibility: visibilityRef\.current/);
  assert.match(viewer, /controlsRef\.current\.restoreCamera\(pending\.camera\);\s+clearViewRestore\(\);/);
  assert.match(viewer, /if \(action === "stale"\) \{ clearViewRestore\(\); setRestoreNote\(TRACE_RESTORE_STALE\); return; \}/);
  assert.doesNotMatch(viewer, /camera\.far = c\.far/, "a restore leaves the viewer's own near and far alone");
  assert.match(read("./LiveWireframeViewer.tsx"), /recordBinding=\{\{ projectId: jobId, documentId: source\.documentId, sourceSha256: source\.sha256 \}\}/);
  assert.match(read("./SourceBuildingViewer.tsx"), /isTraceSceneId\(pending\.sceneId\) \? "live" : "catalog"/);
  const store = read("./modelViewSnapshot.ts");
  assert.doesNotMatch(store, /automatic plan trace and of the source-linked/);
});


test("a view recorded before the model was turned to match the drawing is stale, not restored to the other side of the building", async () => {
  const sha256 = async (text: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))), (n) => n.toString(16).padStart(2, "0")).join("");
  const before = await sha256(`${SHA}:6:0:trace:plan-trace`);                      // the digest as it was formed when the model was still mirrored
  const now = await traceSceneDigest(SHA, "6:0:trace", "plan-trace");
  assert.equal(now, await sha256(`${TRACE_AXES_REVISION}:${SHA}:6:0:trace:plan-trace`));
  assert.notEqual(now, before);
  assert.match(TRACE_AXES_REVISION, /^north-up-\d+$/, "a named revision, so a later change of the mapping bumps a number");
  const recorded = { sceneId: "plan-trace", projectId: binding.projectId, documentId: binding.documentId, sourceSha256: SHA, sceneSha256: before } as Parameters<typeof traceRestoreAction>[0];
  assert.equal(traceRestoreAction(recorded, binding, "plan-trace", now), "stale");
  assert.equal(traceRestoreAction({ ...recorded!, sceneSha256: now } as Parameters<typeof traceRestoreAction>[0], binding, "plan-trace", now), "apply");
  assert.match(TRACE_RESTORE_STALE, /saved before the model was turned to match the drawing/);
});
