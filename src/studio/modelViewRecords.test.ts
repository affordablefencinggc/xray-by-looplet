import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MODEL_VIEW_RECORD_KEY, annotationLength, annotationProblem, invalidateModelViews, loadRecordedModelView, markModelShown, normaliseAnnotation,
  publishModelView, pruneStoredModelViews, readStoredModelView, recordBlockedReason, recordModelView, recordedModelView, recordedViewIsSaved, modelViewRecordKey, storedViewIsUnreadable,
} from "./modelViewSnapshot.ts";

// R-08 data loss found by the independent walk: a record is kept per drawing (project, document, source) and is never deleted by switching drawings or projects.
const fakeStorage = (initial: Record<string, string> = {}) => {
  const data = new Map(Object.entries(initial));
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); }, removeItem: (k: string) => { data.delete(k); }, dump: () => Object.fromEntries(data), key: (i: number) => [...data.keys()][i] ?? null, clear: () => data.clear(), get length() { return data.size; } } as unknown as Storage & { dump(): Record<string, string> };
};
const installDeviceStorage = (initial: Record<string, string> = {}) => {
  const store = fakeStorage(initial);
  (globalThis as unknown as { localStorage: Storage }).localStorage = store;
  return store;
};
const base = { sceneId: "caroline", sceneSha256: "c".repeat(64), selection: null as string | null, view: { wireframe: false, roof: true, cutaway: false, explode: false, plan: false, level: "all" as const },
  camera: { projection: "perspective" as const, position: [10, 20, 30] as [number, number, number], target: [0, 1, 2] as [number, number, number], up: [0, 1, 0] as [number, number, number], zoom: 1, near: 0.05, far: 400, projectionMatrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } };
const inputFor = (projectId: string, documentId: string, sha: string) => ({ ...base, projectId, documentId, sourceSha256: sha });
const record = (projectId: string, documentId: string, sha: string, note: string) => {
  publishModelView(inputFor(projectId, documentId, sha));
  markModelShown(true);
  return recordModelView(projectId, documentId, sha, note);
};
const SHA_A = "a".repeat(64), SHA_B = "b".repeat(64);
const recordKeys = (store: { dump(): Record<string, string> }) => Object.keys(store.dump()).filter((k) => k.startsWith(MODEL_VIEW_RECORD_KEY));

test("a record survives opening a second drawing and coming back (it is keyed per drawing, nothing deletes it on a switch)", () => {
  const store = installDeviceStorage(); invalidateModelViews(null, null, null);
  record("project-alpha", "plan-a", SHA_A, "first drawing note");
  invalidateModelViews("project-alpha", "plan-b", SHA_B);
  assert.equal(recordedModelView(), null, "the session no longer holds it for the other drawing");
  assert.equal(loadRecordedModelView("project-alpha", "plan-b", SHA_B), null, "the second drawing has no record");
  assert.equal(recordKeys(store).length, 1, "the first drawing's record is still stored");
  invalidateModelViews("project-alpha", "plan-a", SHA_A);
  const back = loadRecordedModelView("project-alpha", "plan-a", SHA_A);
  assert.ok(back && back.annotation === "first drawing note", "back on the first drawing the record is there");
  assert.equal(recordedViewIsSaved(), true);
});

test("two drawings in one project each keep their own record", () => {
  const store = installDeviceStorage(); invalidateModelViews(null, null, null);
  record("project-alpha", "plan-a", SHA_A, "note A");
  invalidateModelViews("project-alpha", "plan-b", SHA_B);
  record("project-alpha", "plan-b", SHA_B, "note B");
  assert.equal(recordKeys(store).length, 2);
  invalidateModelViews("project-alpha", "plan-a", SHA_A);
  assert.equal(loadRecordedModelView("project-alpha", "plan-a", SHA_A)?.annotation, "note A");
  invalidateModelViews("project-alpha", "plan-b", SHA_B);
  assert.equal(loadRecordedModelView("project-alpha", "plan-b", SHA_B)?.annotation, "note B");
});

test("starting a new project, or the moment between two projects, deletes no one's record", () => {
  const store = installDeviceStorage(); invalidateModelViews(null, null, null);
  record("project-alpha", "plan-a", SHA_A, "project one");
  const before = store.dump();
  invalidateModelViews("project-beta", undefined, undefined);
  invalidateModelViews("project-alpha", undefined, undefined);
  invalidateModelViews("project-beta", "plan-a", SHA_A);
  invalidateModelViews(null, null, null);
  assert.deepEqual(store.dump(), before, "storage is exactly as it was");
  assert.equal(loadRecordedModelView("project-alpha", "plan-a", SHA_A)?.annotation, "project one");
  assert.equal(loadRecordedModelView("project-beta", "plan-a", SHA_A), null, "another project never sees it");
});

test("a record is dropped only when its own drawing is gone or its source bytes changed", () => {
  const store = installDeviceStorage(); invalidateModelViews(null, null, null);
  record("project-alpha", "plan-a", SHA_A, "keep me");
  invalidateModelViews("project-alpha", "plan-b", SHA_B);
  record("project-alpha", "plan-b", SHA_B, "will be orphaned");
  invalidateModelViews("project-gamma", "plan-g", SHA_A);
  record("project-gamma", "plan-g", SHA_A, "another project");
  const kept = pruneStoredModelViews("project-alpha", [{ id: "plan-a", sha256: SHA_A }]);
  assert.equal(kept.removed, 1, "plan-b is no longer in the project");
  assert.equal(readStoredModelView(store, "project-alpha", "plan-a", SHA_A)?.annotation, "keep me");
  assert.equal(readStoredModelView(store, "project-alpha", "plan-b", SHA_B), null);
  assert.equal(readStoredModelView(store, "project-gamma", "plan-g", SHA_A)?.annotation, "another project", "another project's record is never touched");
  const changed = pruneStoredModelViews("project-alpha", [{ id: "plan-a", sha256: SHA_B }]);
  assert.equal(changed.removed, 1, "the same drawing with different bytes: its record is for a source that no longer exists");
  assert.equal(pruneStoredModelViews("project-alpha", []).removed, 0, "an empty document list (not loaded yet) removes nothing");
  assert.ok(Object.keys(store.dump()).some((k) => k.includes("project-gamma")));
});

test("a record saved by the earlier per-project key is still found, moved to its drawing's key, and not lost", () => {
  invalidateModelViews(null, null, null);
  const snapshot = record("project-alpha", "plan-a", SHA_A, "legacy note");
  const legacyKey = "xray:model-view-record:v1:project-alpha";
  const store = installDeviceStorage({ [legacyKey]: JSON.stringify(snapshot) });
  invalidateModelViews(null, null, null); // a reload: the session holds nothing, only the stored copy remains
  const found = loadRecordedModelView("project-alpha", "plan-a", SHA_A);
  assert.equal(found?.annotation, "legacy note");
  assert.equal(store.getItem(legacyKey), null, "the old key is removed once the record is safely under its new key");
  assert.equal(recordKeys(store).length, 1);
  const other = installDeviceStorage({ [legacyKey]: JSON.stringify(snapshot) });
  invalidateModelViews(null, null, null);
  assert.equal(loadRecordedModelView("project-alpha", "plan-b", SHA_B), null, "a legacy record for another drawing is not adopted");
  assert.notEqual(other.getItem(legacyKey), null, "and is left where it was");
});

test("recording is refused unless the model on screen is the one that publishes views, with a reason the page can show", () => {
  installDeviceStorage(); invalidateModelViews(null, null, null);
  publishModelView(inputFor("project-alpha", "plan-a", SHA_A)); markModelShown(true);
  assert.equal(recordBlockedReason(), null);
  markModelShown(false);
  const reason = recordBlockedReason();
  assert.match(reason ?? "", /No view can be recorded yet/);
  assert.match(reason ?? "", /PNG button in Model/, "the advice is something the person can do for any drawing");
  assert.doesNotMatch(reason ?? "", /Prepared reconstruction/);
  assert.throws(() => recordModelView("project-alpha", "plan-a", SHA_A), /No view can be recorded yet/);
  assert.equal(recordedModelView(), null, "nothing was recorded");
  publishModelView({ ...inputFor("project-alpha", "plan-a", SHA_A), selection: "wall-1" });
  assert.equal(recordBlockedReason(), null, "the reconstruction publishing a view again makes it recordable");
});

test("the note counter counts what would be kept, and a note over the limit is refused with a reason rather than cut", () => {
  assert.equal(annotationLength("  a   b  "), 3);
  assert.equal(annotationLength("x".repeat(300)), 300);
  assert.equal(annotationProblem("x".repeat(300)), null);
  assert.match(annotationProblem("x".repeat(412)) ?? "", /112 characters over the 300 limit/);
  assert.equal(annotationProblem(""), null);
  assert.throws(() => normaliseAnnotation("x".repeat(301)), /within 300 characters/);
});

import { readFileSync } from "node:fs";
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("the Render page counts the note, refuses an over-long one with a reason and no longer cuts it silently, and explains why Record camera is off", () => {
  const page = read("./RenderStudio.tsx");
  assert.doesNotMatch(page, /maxLength=\{ANNOTATION_MAX\}/, "a maxLength on the field would cut a long paste without telling anyone");
  assert.match(page, /\{annotationLength\(snapshotNote\)\} \/ \{ANNOTATION_MAX\}/);
  assert.match(page, /data-testid="snapshot-note-count"/);
  assert.match(page, /disabled=\{!available \|\| !!noteProblem\} title=\{blockedReason \?\? noteProblem/);
  assert.match(page, /data-testid="record-blocked-reason">\{offReason\}/, "every cause of Record camera being off is a line on the page, not only a hover title");
  assert.match(page, /const offReason = blockedReason \?\? noteProblem \?\? \(!target \?/, "the record target: the open drawing, or the authored design shown in Model (renderViewTarget.ts)");
  assert.match(page, /data-testid="record-unreadable"/);
  assert.match(page, /pruneStoredModelViews\(s\.job\.id, s\.job\.documents\.map/);
  assert.match(page, /if \(s\.persistenceHydrated\) pruneStoredModelViews/, "nothing is pruned before the project has loaded");
});

test("the plan trace and the source-linked components mark themselves as not recordable, and nothing deletes a stored record except the prune", () => {
  assert.match(read("./SourceBuildingViewer.tsx"), /if \(kind === "live"\) markModelShown\(false\)/);
  assert.match(read("./Studio.tsx"), /if \(mode === "source"\) markModelShown\(false\)/);
  const module = read("./modelViewSnapshot.ts");
  assert.doesNotMatch(module, /dropStoredRecord/, "the old delete-on-switch helper is gone");
  const removals = module.match(/\.removeItem\(/g) ?? [];
  assert.equal(removals.length, 2, "exactly two removals: the legacy key after it was copied, and the prune");
});

test("a character is what the person sees: an emoji or an accented letter counts once, and one character over is singular", () => {
  assert.equal(annotationLength("\u{1F600}"), 1);
  assert.equal(annotationLength("e\u0301"), 1, "a letter with a combining accent");
  assert.equal(annotationLength("\u{1F468}\u200D\u{1F469}\u200D\u{1F467}"), 1, "a family emoji made of several code points");
  assert.equal(annotationLength("\u{1F600}".repeat(300)), 300);
  assert.equal(annotationProblem("\u{1F600}".repeat(300)), null, "300 emoji are 300 characters, not 600");
  assert.equal(annotationProblem("\u{1F600}".repeat(301)), "The note is 1 character over the 300 limit. Shorten it: nothing is cut for you.");
  assert.match(annotationProblem("x".repeat(302)) ?? "", /2 characters over/);
  assert.doesNotThrow(() => normaliseAnnotation("\u{1F600}".repeat(300)));
  assert.throws(() => normaliseAnnotation("\u{1F600}".repeat(301)), /within 300 characters/);
});

test("a stored record that cannot be read is reported as unreadable, is left in storage, and is not reported when there is none", () => {
  const storage = installDeviceStorage(); invalidateModelViews(null, null, null);
  const key = modelViewRecordKey("project-alpha", "plan-a", SHA_A);
  assert.equal(storedViewIsUnreadable("project-alpha", "plan-a", SHA_A), false, "nothing stored is not unreadable");
  storage.setItem(key, "{not json");
  assert.equal(storedViewIsUnreadable("project-alpha", "plan-a", SHA_A), true);
  assert.equal(loadRecordedModelView("project-alpha", "plan-a", SHA_A), null);
  assert.equal(storage.getItem(key), "{not json", "the damaged value is left where it is");
  assert.equal(pruneStoredModelViews("project-alpha", [{ id: "plan-a", sha256: SHA_A }]).removed, 0, "pruning a live drawing keeps it");
  assert.equal(storage.getItem(key), "{not json");
  assert.equal(storedViewIsUnreadable("project-alpha", "plan-a", "not-a-sha"), false);
});
