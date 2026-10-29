import { test } from "node:test";
import assert from "node:assert/strict";
import { withRecordedViewNote } from "./recordedViewPng.ts";
import { modelViewScopeKey, publishModelView, latestModelView, recordedModelView, recordedViewForExport, matchingModelView, recordModelView, invalidateModelViews, viewerSessionOptionsKey, MODEL_VIEW_RECORD_KEY, modelViewRecordKey, captureStoredModelViewRecords, readStoredModelView, writeStoredModelView, requestViewRestore, pendingViewRestore, clearViewRestore } from "./modelViewSnapshot.ts";
import { EMPTY_MODEL_VISIBILITY, alterationStageFacets, collectVisibilityFacets, hiddenVisibilitySummary, readStoredModelVisibility, toggleHiddenFacet, visibilityFacet, visibleObjectIds, writeStoredModelVisibility } from "./modelVisibility.ts";
import { createModelSection, modelSectionPlanes, normaliseModelSection, readStoredModelSection, sectionCapSurfaces, sectionForModelBounds, writeStoredModelSection } from "./modelSection.ts";
const source = "a".repeat(64);
const project = "project-alpha";
const input = () => ({ projectId: project, documentId: "plan-a", sourceSha256: source, sceneId: "caroline", sceneSha256: "c".repeat(64), selection: null as string | null, view: { wireframe: false, roof: true, cutaway: false, explode: false, plan: false, level: "all" as const }, visibility: { hidden: [] as string[] }, camera: { projection: "perspective" as "perspective" | "orthographic", position: [10, 20, 30] as [number, number, number], target: [0, 1, 2] as [number, number, number], up: [0, 1, 0] as [number, number, number], zoom: 1, near: .05, far: 400, projectionMatrix: [1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1] } });

test("R-03: section boxes emit six inward clipping planes and an optional independent section plane", () => {
  const section = createModelSection({ min: [0, 0, 0], max: [10, 8, 6] });
  assert.equal(modelSectionPlanes(section).length, 0);
  const box = normaliseModelSection({ ...section, box: { ...section.box, enabled: true }, plane: { ...section.plane, enabled: true, axis: "y", offset: 3, keep: "positive" } });
  assert.deepEqual(modelSectionPlanes(box), [
    { normal: [1, 0, 0], constant: 0 }, { normal: [-1, 0, 0], constant: 10 },
    { normal: [0, 1, 0], constant: 0 }, { normal: [0, -1, 0], constant: 8 },
    { normal: [0, 0, 1], constant: 0 }, { normal: [0, 0, -1], constant: 6 },
    { normal: [0, 1, 0], constant: -3 },
  ]);
  assert.throws(() => normaliseModelSection({ ...section, box: { enabled: true, min: [2, 0, 0], max: [2, 8, 6] } }), /bounds/);
});

test("R-03: a synthetic closed cube receives a triangulated cap on a section plane", () => {
  const positions = [
    0,0,0, 1,0,0, 1,1,0, 0,1,0, 0,0,1, 1,0,1, 1,1,1, 0,1,1,
  ];
  const indices = [0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7];
  const section = normaliseModelSection({ ...createModelSection({ min: [0,0,0], max: [1,1,1] }), plane: { enabled: true, axis: "x", offset: 0.5, keep: "positive" } });
  const caps = sectionCapSurfaces(positions, indices, modelSectionPlanes(section));
  assert.equal(caps.length, 1);
  assert.ok(caps[0]!.indices.length >= 6 && caps[0]!.indices.length % 3 === 0);
  const area = caps[0]!.indices.reduce((sum, index, i) => {
    if (i % 3 !== 0) return sum;
    const a = index * 3, b = caps[0]!.indices[i + 1]! * 3, c = caps[0]!.indices[i + 2]! * 3;
    const p = caps[0]!.positions;
    const ab = [p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!];
    const ac = [p[c]! - p[a]!, p[c + 1]! - p[a + 1]!, p[c + 2]! - p[a + 2]!];
    return sum + Math.hypot(ab[1]! * ac[2]! - ab[2]! * ac[1]!, ab[2]! * ac[0]! - ab[0]! * ac[2]!, ab[0]! * ac[1]! - ab[1]! * ac[0]!) / 2;
  }, 0);
  assert.ok(Math.abs(area - 1) < 1e-6, `cap covers the cut face: ${area}`);
  const boxSection = normaliseModelSection({ ...createModelSection({ min: [0,0,0], max: [1,1,1] }), box: { enabled: true, min: [0.2,0.2,0.2], max: [0.8,0.8,0.8] } });
  assert.equal(sectionCapSurfaces(positions, indices, modelSectionPlanes(boxSection)).length, 6, "all six section-box faces receive a cap surface");
  assert.equal(sectionCapSurfaces([0,0,0, 1,0,0, 0,1,0], [0,1,2], [{ normal: [1,0,0], constant: -0.5 }]).length, 0, "an open triangle cut is left uncapped instead of guessed closed");
});

test("R-03: authored section settings are stored only for the exact project revision", () => {
  const storage = fakeStorage();
  const bounds = { min: [0, 0, 0] as const, max: [12, 8, 6] as const };
  const section = normaliseModelSection({ ...createModelSection(bounds), box: { enabled: true, min: [1, 1, 1], max: [11, 7, 5] } });
  assert.equal(writeStoredModelSection(storage, "project-alpha", 7, section), true);
  assert.deepEqual(readStoredModelSection(storage, "project-alpha", 7, bounds), section);
  assert.deepEqual(readStoredModelSection(storage, "project-alpha", 8, bounds), createModelSection(bounds));
  assert.deepEqual(readStoredModelSection(storage, "project-beta", 7, bounds), createModelSection(bounds));
});

test("R-03: a migrated disabled placeholder section restores to the displayed model bounds", () => {
  const bounds = { min: [-12, -3, 4] as const, max: [18, 9, 26] as const };
  const legacy = createModelSection({ min: [0, 0, 0], max: [1, 1, 1] });
  assert.deepEqual(sectionForModelBounds(legacy, bounds), createModelSection(bounds));
  const active = normaliseModelSection({ ...legacy, box: { enabled: true, min: [0.2, 0.2, 0.2], max: [0.8, 0.8, 0.8] } });
  assert.deepEqual(sectionForModelBounds(active, bounds), active, "an actual saved cut is preserved");
});
const RECORD_KEY_FOR_PROJECT = modelViewRecordKey(project, "plan-a", source);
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
  assert.doesNotThrow(() => publishModelView({ ...data, view: { ...data.view, plan: true } }), "Plan mode is independent of projection type");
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

// R-08: a recorded view is kept with its project on this device and read back through the same bounds as a published one.
const fakeStorage = (initial: Record<string, string> = {}, failWrites = () => false) => {
  const data = new Map(Object.entries(initial));
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { if (failWrites()) throw new Error("quota"); data.set(k, v); }, removeItem: (k: string) => { data.delete(k); }, dump: () => Object.fromEntries(data), key: () => null, clear: () => data.clear(), length: 0 } as unknown as Storage & { dump(): Record<string, string> };
};
const recordOne = (note = "Check the north corner", selection: string | null = "wall-3") => {
  invalidateModelViews(null, null, null);
  publishModelView({ ...input(), selection });
  return recordModelView(project, "plan-a", source, note);
};
test("R-08(b): only validated records for the project's current drawing identities enter a backup", () => {
  invalidateModelViews(null, null, null);
  const record = recordOne();
  const storage = fakeStorage();
  assert.equal(writeStoredModelView(storage, record), true);
  storage.setItem(modelViewRecordKey("other-project", "plan-a", source), JSON.stringify({ ...record, projectId: "other-project" }));
  const packed = captureStoredModelViewRecords(project, [
    { id: "plan-a", sha256: source, name: "Synthetic A.svg" },
    { id: "plan-b", sha256: "b".repeat(64), name: "Synthetic B.svg" },
    { id: "plan-c", sha256: null, name: "No hash.svg" },
  ], storage);
  assert.deepEqual(JSON.parse(packed!), [storage.getItem(RECORD_KEY_FOR_PROJECT)]);
  const damaged = fakeStorage({ [RECORD_KEY_FOR_PROJECT]: "{" });
  assert.throws(() => captureStoredModelViewRecords(project, [{ id: "plan-a", sha256: source, name: "Synthetic A.svg" }], damaged), /unreadable/);
  assert.equal(damaged.getItem(RECORD_KEY_FOR_PROJECT), "{", "a backup read leaves unreadable bytes untouched");
});
test("R-07(b): the recorded note is exportable only while camera, scene, selection and display options still match", () => {
  invalidateModelViews(null, null, null);
  const bounds = { min: [0, 0, 0] as const, max: [10, 8, 6] as const };
  const section = normaliseModelSection({ ...createModelSection(bounds), plane: { enabled: true, axis: "x", offset: 5, keep: "positive" } });
  publishModelView({ ...input(), selection: "wall-3", section });
  const record = recordModelView(project, "plan-a", source, "Check the north corner");
  assert.equal(recordedViewForExport()?.annotation, "Check the north corner");
  publishModelView({ ...input(), selection: null });
  assert.equal(recordedViewForExport(), null, "a later selection does not export with the old note");
  publishModelView({ ...input(), selection: "wall-3", view: { ...input().view, roof: false } });
  assert.equal(recordedViewForExport(), null, "changed display options do not keep the old note");
  publishModelView({ ...input(), selection: "wall-3", visibility: { hidden: ["layer:brick"] } });
  assert.equal(recordedViewForExport(), null, "changed visibility filters do not keep the old note");
  publishModelView({ ...input(), selection: "wall-3", section });
  assert.equal(recordedViewForExport()?.annotation, "Check the north corner", "restoring the recorded section makes the note eligible again");
  publishModelView({ ...input(), selection: "wall-3", section: createModelSection(bounds) });
  assert.equal(recordedViewForExport(), null, "changed section cuts do not keep the old note");
  assert.equal(record.annotation, "Check the north corner");
});
test("R-07(b): camera, source and scene changes suppress the old recorded note", () => {
  const changes: Array<[string, (base: ReturnType<typeof input>) => ReturnType<typeof input>]> = [
    ["position", base => ({ ...base, camera: { ...base.camera, position: [10.01, 20, 30] } })],
    ["target", base => ({ ...base, camera: { ...base.camera, target: [0, 1.01, 2] } })],
    ["up vector", base => ({ ...base, camera: { ...base.camera, up: [0, 0, 1] } })],
    ["projection", base => ({ ...base, camera: { ...base.camera, projection: "orthographic" } })],
    ["projection matrix", base => ({ ...base, camera: { ...base.camera, projectionMatrix: [2,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1] } })],
    ["zoom", base => ({ ...base, camera: { ...base.camera, zoom: 1.01 } })],
    ["near plane", base => ({ ...base, camera: { ...base.camera, near: 0.06 } })],
    ["far plane", base => ({ ...base, camera: { ...base.camera, far: 401 } })],
    ["source", base => ({ ...base, sourceSha256: "d".repeat(64) })],
    ["scene identity", base => ({ ...base, sceneId: "another-scene" })],
    ["scene revision", base => ({ ...base, sceneSha256: "e".repeat(64) })],
  ];
  for (const [name, change] of changes) {
    invalidateModelViews(null, null, null);
    publishModelView(input());
    recordModelView(project, "plan-a", source, "Check the north corner");
    publishModelView(change(input()));
    assert.equal(recordedViewForExport(), null, `${name} change must not retain the old note`);
  }
});
test("R-07(b): a detached pixel-ratio-2 export keeps the note text at the renderer's pixel scale", () => {
  const fonts: string[] = [];
  const makeCanvas = () => {
    const context = {
      font: "",
      fillStyle: "",
      textBaseline: "",
      measureText: (value: string) => ({ width: value.length }),
      drawImage: () => undefined,
      fillRect: () => undefined,
      fillText: () => undefined,
    };
    const canvas = { width: 0, height: 0, getContext: () => { fonts.push(context.font); return context; } };
    return { canvas, context };
  };
  const created: ReturnType<typeof makeCanvas>[] = [];
  const previousDocument = globalThis.document;
  Object.defineProperty(globalThis, "document", { configurable: true, value: { createElement: () => { const item = makeCanvas(); created.push(item); return item.canvas; } } });
  try {
    const source = { width: 100, height: 50, getBoundingClientRect: () => ({ width: 0 }) } as unknown as HTMLCanvasElement;
    const output = withRecordedViewNote(source, "Check the north corner", 2);
    assert.ok(output);
    assert.equal(output.width, 100);
    assert.equal(output.height, 114);
    assert.deepEqual(created.map(item => item.context.font), ["22px sans-serif", "22px sans-serif"]);
  } finally {
    if (previousDocument) Object.defineProperty(globalThis, "document", { configurable: true, value: previousDocument });
    else Reflect.deleteProperty(globalThis, "document");
  }
});
test("R-08: a recorded view written to storage reads back with its camera, selection, source identity and note", () => {
  const record = recordOne();
  const storage = fakeStorage();
  assert.equal(writeStoredModelView(storage, record), true);
  assert.deepEqual(Object.keys(storage.dump()), [RECORD_KEY_FOR_PROJECT]);
  const back = readStoredModelView(storage, project, "plan-a", source);
  assert.ok(back);
  assert.deepEqual(JSON.parse(JSON.stringify(back)), JSON.parse(JSON.stringify(record)));
  assert.equal(back.selection, "wall-3"); assert.equal(back.annotation, "Check the north corner"); assert.deepEqual(back.camera.position, record.camera.position);
  assert.ok(Object.isFrozen(back) && Object.isFrozen(back.camera) && Object.isFrozen(back.camera.position), "what is read back is as immutable as what was recorded");
});
test("R-08: a stored record is not adopted for another source, another project, a changed schema or a camera out of bounds", () => {
  const record = recordOne();
  const storage = fakeStorage(); writeStoredModelView(storage, record);
  assert.equal(readStoredModelView(storage, project, "plan-b", source), null, "another document");
  assert.equal(readStoredModelView(storage, project, "plan-a", "b".repeat(64)), null, "another source hash");
  assert.equal(readStoredModelView(storage, "project-beta", "plan-a", source), null, "another project");
  const stored = JSON.parse(storage.getItem(RECORD_KEY_FOR_PROJECT)!);
  const bad = (change: (v: Record<string, any>) => void) => { const v = JSON.parse(JSON.stringify(stored)); change(v); return readStoredModelView(fakeStorage({ [RECORD_KEY_FOR_PROJECT]: JSON.stringify(v) }), project, "plan-a", source); };
  assert.equal(bad(v => { v.schema = "xray.model-view/v2"; }), null);
  assert.equal(bad(v => { v.camera.position = [1, 2, Number.NaN]; v.camera.position[2] = null; }), null);
  assert.equal(bad(v => { v.camera.zoom = -1; }), null);
  assert.notEqual(bad(v => { v.view.plan = true; }), null, "a top-down trace view may use its perspective camera");
  assert.equal(bad(v => { v.camera.projection = "parallel"; }), null, "the stored projection must still name a supported camera type");
  assert.equal(bad(v => { v.annotation = "x".repeat(301); }), null, "a note over the limit");
  assert.equal(bad(v => { v.capturedAt = "not a date"; }), null);
  assert.equal(bad(v => { v.selection = 7; }), null);
  assert.notEqual(bad(v => { v.annotation = "  spaced   note "; }), null, "a short note is kept (whitespace collapsed)");
  assert.equal(bad(v => { v.annotation = "  spaced   note "; })!.annotation, "spaced note");
});
test("R-08: unreadable stored bytes never throw and never change the store; a failed write leaves what was stored", () => {
  for (const bytes of ["", "null", "[]", "7", "\"text\"", "{", "{\"schema\":1}", "x".repeat(30000), "{\"__proto__\":{\"polluted\":true}}"]) {
    const storage = fakeStorage({ [RECORD_KEY_FOR_PROJECT]: bytes }); const before = storage.dump();
    assert.equal(readStoredModelView(storage, project, "plan-a", source), null, bytes.slice(0, 20));
    assert.deepEqual(storage.dump(), before);
  }
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
  const record = recordOne();
  let failing = false; const storage = fakeStorage({}, () => failing); writeStoredModelView(storage, record);
  const before = storage.dump(); failing = true;
  assert.equal(writeStoredModelView(storage, recordOne("A different note")), false);
  assert.deepEqual(storage.dump(), before, "a failed write leaves the earlier record as it was");
  assert.equal(readStoredModelView(null, project, "plan-a", source), null, "no storage at all");
  assert.equal(writeStoredModelView(null, record), false);
});
test("R-08: a restore request is held until the viewer takes it, and a source change cancels it", () => {
  const record = recordOne();
  assert.equal(pendingViewRestore(), null);
  requestViewRestore(record);
  assert.equal(pendingViewRestore(), record);
  invalidateModelViews(project, "plan-a", source);
  assert.equal(pendingViewRestore(), record, "the same source keeps the request");
  invalidateModelViews(project, "plan-b", "b".repeat(64));
  assert.equal(pendingViewRestore(), null, "a different source cancels it");
  requestViewRestore(record); clearViewRestore(); assert.equal(pendingViewRestore(), null);
});
test("R-08: the saved record is additive: other stored records are untouched, a store without it loads nothing, and a record at its largest stays far below the read cap", () => {
  const other = { "xray:projects": "{\"projects\":[]}", "xray:architect:project-alpha": "{\"levels\":[]}", "xray:price-books:project-alpha": "{\"books\":[]}" };
  const storage = fakeStorage({ ...other });
  assert.equal(readStoredModelView(storage, project, "plan-a", source), null, "an old store with no record loads nothing");
  assert.deepEqual(storage.dump(), other, "and reading it wrote nothing");
  invalidateModelViews(null, null, null);
  publishModelView({ ...input(), selection: "s".repeat(300) });
  const largest = recordModelView(project, "plan-a", source, "n".repeat(300));
  assert.equal(writeStoredModelView(storage, largest), true);
  assert.deepEqual(Object.fromEntries(Object.entries(storage.dump()).filter(([k]) => k !== RECORD_KEY_FOR_PROJECT)), other, "every other key is exactly as it was");
  const size = storage.getItem(RECORD_KEY_FOR_PROJECT)!.length;
  assert.ok(size < 4000, `the largest record is ${size} characters`);
  assert.deepEqual(JSON.parse(JSON.stringify(readStoredModelView(storage, project, "plan-a", source))), JSON.parse(JSON.stringify(largest)));
});
test("R-08: a view that is oversized or outside the bounds is not written, and what was stored stays", () => {
  const record = recordOne();
  const storage = fakeStorage(); assert.equal(writeStoredModelView(storage, record), true);
  const before = storage.dump();
  assert.equal(writeStoredModelView(storage, { ...record, annotation: "x".repeat(25000) } as typeof record), false, "an oversized note");
  assert.equal(writeStoredModelView(storage, { ...record, annotation: "x".repeat(301) } as typeof record), false, "a note over the limit");
  assert.equal(writeStoredModelView(storage, { ...record, annotation: "  not   collapsed " } as typeof record), false, "a note that was not normalised");
  assert.equal(writeStoredModelView(storage, { ...record, camera: { ...record.camera, zoom: -1 } } as typeof record), false, "a camera out of bounds");
  assert.equal(writeStoredModelView(storage, { ...record, view: { ...record.view, level: "bad level" } } as typeof record), false, "a view option out of bounds");
  assert.equal(writeStoredModelView(storage, { ...record, selection: "s".repeat(301) } as typeof record), false, "a selection over the limit");
  assert.deepEqual(storage.dump(), before, "none of them changed the stored record");
  assert.throws(() => publishModelView({ ...input(), camera: { ...input().camera, position: [1, 2, Number.NaN] as [number, number, number] } }), /Invalid model view camera/);
});
test("R-04: hidden layer and phase filters reproduce the exact visible identity set", () => {
  const objects = [
    { id: "wall-1", facets: [visibilityFacet("kind", "wall", "Walls")!, visibilityFacet("layer", "brick")!, visibilityFacet("phase", "proposed")!] },
    { id: "wall-2", facets: [visibilityFacet("kind", "wall", "Walls")!, visibilityFacet("layer", "timber")!, visibilityFacet("phase", "before")!] },
    { id: "door-1", facets: [visibilityFacet("kind", "opening", "Openings")!, visibilityFacet("layer", "timber")!, visibilityFacet("phase", "proposed")!] },
    { id: "retained-1", facets: [visibilityFacet("kind", "slab", "Slabs")!, visibilityFacet("layer", "timber")!, visibilityFacet("phase", "before")!, visibilityFacet("phase", "proposed")!] },
  ];
  const untouched = { hidden: [] as string[] };
  const layerHidden = toggleHiddenFacet(untouched, "layer:brick");
  const layerAndPhaseHidden = toggleHiddenFacet(layerHidden, "phase:before");
  assert.deepEqual([...visibleObjectIds(objects, layerAndPhaseHidden)], ["door-1", "retained-1"]);
  const bothPhasesHidden = toggleHiddenFacet(layerAndPhaseHidden, "phase:proposed");
  assert.deepEqual([...visibleObjectIds(objects, bothPhasesHidden)], []);
  assert.deepEqual(untouched.hidden, [], "toggles do not mutate the saved set");
  assert.equal(hiddenVisibilitySummary(layerAndPhaseHidden), "hidden: 2 kinds");
  assert.deepEqual(toggleHiddenFacet(layerAndPhaseHidden, "layer:brick").hidden, ["phase:before"]);
});
test("R-04: visibility controls list unique filters in stable kind, layer, phase order", () => {
  const objects = [
    { id: "wall-1", facets: [visibilityFacet("phase", "proposed", "Proposed")!, visibilityFacet("kind", "wall", "Walls")!, visibilityFacet("layer", "brick")!] },
    { id: "wall-2", facets: [visibilityFacet("kind", "wall", "Walls")!, visibilityFacet("layer", "brick")!] },
  ];
  assert.deepEqual(collectVisibilityFacets(objects).map(({ key }) => key), ["kind:wall", "layer:brick", "phase:proposed"]);
});
test("R-04: lifecycle phases keep shared elements visible until both stages are hidden", () => {
  const objects = [
    { id: "old-wall", facets: alterationStageFacets("existing") },
    { id: "new-wall", facets: alterationStageFacets("new") },
    { id: "removed-wall", facets: alterationStageFacets("demolished") },
    { id: "unknown-wall", facets: alterationStageFacets(null) },
  ];
  const beforeHidden = toggleHiddenFacet(EMPTY_MODEL_VISIBILITY, "phase:before");
  assert.deepEqual([...visibleObjectIds(objects, beforeHidden)], ["old-wall", "new-wall", "unknown-wall"]);
  const bothHidden = toggleHiddenFacet(beforeHidden, "phase:proposed");
  assert.deepEqual([...visibleObjectIds(objects, bothHidden)], ["unknown-wall"]);
  const unassignedHidden = toggleHiddenFacet(bothHidden, "phase:unassigned");
  assert.deepEqual([...visibleObjectIds(objects, unassignedHidden)], []);
});
test("R-04: Architect3D visibility settings persist by project and authored revision", () => {
  const storage = fakeStorage();
  const visibility = { hidden: ["phase:before", "layer:brick"] };
  assert.equal(writeStoredModelVisibility(storage, "project-alpha", 7, visibility), true);
  assert.deepEqual(readStoredModelVisibility(storage, "project-alpha", 7), { hidden: ["layer:brick", "phase:before"] });
  assert.deepEqual(readStoredModelVisibility(storage, "project-alpha", 8), EMPTY_MODEL_VISIBILITY, "a new authored revision gets a fresh filter set");
  assert.deepEqual(readStoredModelVisibility(storage, "project-beta", 7), EMPTY_MODEL_VISIBILITY, "another project never adopts these filters");
});
test("R-04: a stored visibility set round-trips and the old v3 view shape reads as no hidden facets", () => {
  invalidateModelViews(null, null, null);
  const hidden = { hidden: ["layer:brick", "phase:proposed"] };
  const bounds = { min: [0, 0, 0] as const, max: [12, 8, 6] as const };
  const section = normaliseModelSection({ ...createModelSection(bounds), box: { enabled: true, min: [1, 1, 1], max: [11, 7, 5] }, plane: { enabled: true, axis: "y", offset: 3, keep: "positive" } });
  publishModelView({ ...input(), visibility: hidden, section });
  const record = recordModelView(project, "plan-a", source);
  assert.equal(record.schema, "xray.model-view/v5");
  assert.deepEqual(record.visibility, hidden);
  assert.deepEqual(record.section, section);
  const storage = fakeStorage();
  assert.equal(writeStoredModelView(storage, record), true);
  assert.deepEqual(readStoredModelView(storage, project, "plan-a", source)?.visibility, hidden);
  assert.deepEqual(readStoredModelView(storage, project, "plan-a", source)?.section, section);
  const legacyV4 = { ...record, schema: "xray.model-view/v4" } as Record<string, unknown>;
  delete legacyV4.section;
  storage.setItem(RECORD_KEY_FOR_PROJECT, JSON.stringify(legacyV4));
  assert.deepEqual(readStoredModelView(storage, project, "plan-a", source)?.visibility, hidden, "the prior v4 shape keeps its visibility facets");
  assert.equal(readStoredModelView(storage, project, "plan-a", source)?.section?.box.enabled, false, "older views migrate with sectioning disabled");
  const legacyV3 = { ...record, schema: "xray.model-view/v3" } as Record<string, unknown>;
  delete legacyV3.visibility; delete legacyV3.section;
  storage.setItem(RECORD_KEY_FOR_PROJECT, JSON.stringify(legacyV3));
  assert.deepEqual(readStoredModelView(storage, project, "plan-a", source)?.visibility, { hidden: [] });
});

// R-07 (w-services, 2026-10-29): "Export matches saved camera and material settings". The record now keeps the Visual settings in force when it was taken
// (preset, colours, wire opacity, lighting, shadows, model palette, environment and weather), Restore puts them back, and the note goes on an export only while
// the live view's settings still match the record's.
import { DEFAULT_APPEARANCE } from "./buildingAppearance.ts";
const studioLook = { ...DEFAULT_APPEARANCE };
const stormLook = { ...DEFAULT_APPEARANCE, preset: "custom", background: "#14255F", wire: "#DBE4FF", lighting: 1.6, shadows: false, environment: "storm" as const, weatherIntensity: 0.3, animateWeather: false };
test("R-07: a recorded view keeps the Visual settings in force, and they read back from storage", () => {
  invalidateModelViews(null, null, null);
  publishModelView({ ...input(), selection: "wall-3", appearance: stormLook });
  const record = recordModelView(project, "plan-a", source, "Storm look");
  assert.deepEqual(record.appearance, stormLook);
  const storage = fakeStorage();
  assert.equal(writeStoredModelView(storage, record), true);
  const back = readStoredModelView(storage, project, "plan-a", source);
  assert.deepEqual(back?.appearance, stormLook, "lighting, weather, environment, colours and palette survive storage");
  assert.ok(Object.isFrozen(back?.appearance), "what is read back is immutable");
});
test("R-07: the note is exportable only while the live Visual settings still match the record's", () => {
  invalidateModelViews(null, null, null);
  publishModelView({ ...input(), appearance: stormLook });
  const record = recordModelView(project, "plan-a", source, "Storm look");
  assert.equal(recordedViewForExport(), record, "same camera and same settings: the export is of the recorded view");
  publishModelView({ ...input(), appearance: { ...stormLook, lighting: 1.0 } });
  assert.equal(recordedViewForExport(), null, "lighting changed: the export is no longer the recorded view");
  publishModelView({ ...input(), appearance: { ...stormLook, environment: "daylight" as const } });
  assert.equal(recordedViewForExport(), null, "weather/environment changed");
  publishModelView({ ...input(), appearance: studioLook });
  assert.equal(recordedViewForExport(), null, "preset and colours changed");
  publishModelView({ ...input(), appearance: stormLook });
  assert.equal(recordedViewForExport(), record, "settings put back: the recorded view again");
});
test("R-07: an older record without settings still reads and restores its camera; a record with damaged settings is not adopted", () => {
  invalidateModelViews(null, null, null);
  publishModelView({ ...input() });
  const older = recordModelView(project, "plan-a", source, "");
  assert.equal(older.appearance, undefined);
  const storage = fakeStorage();
  assert.equal(writeStoredModelView(storage, older), true);
  assert.equal(readStoredModelView(storage, project, "plan-a", source)?.appearance, undefined);
  const damaged = JSON.parse(storage.getItem(RECORD_KEY_FOR_PROJECT)!);
  damaged.appearance = { ...stormLook, lighting: "bright" };
  const bad = fakeStorage({ [RECORD_KEY_FOR_PROJECT]: JSON.stringify(damaged) });
  assert.equal(readStoredModelView(bad, project, "plan-a", source), null);
  assert.throws(() => publishModelView({ ...input(), appearance: { ...stormLook, weatherIntensity: 4 } as never }), /appearance|Invalid/);
});
test("R-07: a restore request carries the recorded Visual settings, and the building viewer applies them before the camera", async () => {
  invalidateModelViews(null, null, null);
  publishModelView({ ...input(), appearance: stormLook });
  const record = recordModelView(project, "plan-a", source, "");
  requestViewRestore(record);
  assert.deepEqual(pendingViewRestore()?.appearance, stormLook);
  clearViewRestore();
  const { readFileSync } = await import("node:fs");
  const viewer = readFileSync(new URL("./SourceBuildingViewer.tsx", import.meta.url), "utf8");
  assert.match(viewer, /if \(pending\.appearance\) restoreAppearance\(pending\.appearance\);[\s\S]*api\.current\.restoreCamera\(pending\.camera\)/, "settings are put back before the camera");
  assert.match(viewer, /appearance: currentAppearance/, "the viewer publishes the settings it is showing");
});

// (w-services, 2026-10-29) The model PNG's footer says what the model is. A model drawn in Design has no source drawing, so its PNG must not
// call it a reconstruction converted from source drawings or print its synthetic digest as a source SHA-256; it names the model revision
// (the scene SHA-256 that issues and comparisons cite). A reconstruction's footer is unchanged.
import { modelExportFooterLines } from "./modelExportFooter.ts";
test("the model PNG footer describes a designed model as designed with no source drawing, and keeps a reconstruction's wording", async () => {
  const revision = "d".repeat(64);
  const designed = modelExportFooterLines({ name: "Designed model (no source drawing)", sha256: "e".repeat(64), title: "Courtyard studio / demonstration" }, { designed: true, sceneSha256: revision });
  assert.deepEqual(designed, [
    "Courtyard studio / demonstration",
    "Authored design / designed in X-Ray, no source drawing / approximate, not measured from a PDF / not for construction",
    `Model revision: ${revision}`,
  ]);
  assert.ok(designed.every((line) => !/reconstruction|converted|Source SHA-256/i.test(line)), designed.join(" | "));
  const reconstruction = modelExportFooterLines({ name: "residential-ruffles-seeka.pdf", sha256: "7".repeat(64) }, { designed: false, sceneSha256: revision });
  assert.deepEqual(reconstruction, [
    "residential-ruffles-seeka.pdf",
    "Curated approximate reconstruction / changes: source drawings converted to 3D / not for construction",
    `Source SHA-256: ${"7".repeat(64)}`,
  ]);
  const licensed = modelExportFooterLines({ name: "source.pdf", sha256: "8".repeat(64), title: "Caroline's Farmhouse", author: "Jay Osborne / FreeFarmhouse", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/" }, { designed: false, sceneSha256: revision });
  assert.deepEqual(licensed, ["Caroline's Farmhouse / Jay Osborne / FreeFarmhouse / CC BY-SA 4.0", "Curated approximate reconstruction / changes: source drawings converted to 3D / not for construction", "https://creativecommons.org/licenses/by-sa/4.0/"]);
  const { readFileSync } = await import("node:fs");
  const viewer = readFileSync(new URL("./SourceBuildingViewer.tsx", import.meta.url), "utf8");
  assert.match(viewer, /modelExportFooterLines\(model\.source, \{ designed: designedScene, sceneSha256: binding\.sceneSha256 \}\)/, "the viewer's PNG footer comes from these lines");
  assert.ok(!viewer.includes("source drawings converted to 3D"), "the viewer no longer prints the reconstruction sentence for every model");
});
