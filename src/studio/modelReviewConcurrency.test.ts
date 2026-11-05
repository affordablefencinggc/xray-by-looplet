import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { invalidateModelViews, publishModelView } from "./modelViewSnapshot.ts";
import {
  addModelIssueComment, createModelIssue, modelIssueArchive, modelIssueStorageKey, parseModelIssueArchive, updateModelIssue,
} from "./modelIssues.ts";
import { createModelRevision, modelRevisionArchive, modelRevisionStorageKey, parseModelRevisionArchive } from "./modelComparison.ts";
import {
  addPresentationComment, createModelPresentation, modelPresentationArchive, modelPresentationStorageKey, parseModelPresentation, recordPresentationDecision,
} from "./modelPresentation.ts";
import { DEFAULT_APPEARANCE, PROJECT_APPEARANCE_SCHEMA, loadAppearance, presetAppearance, projectAppearanceKey, saveAppearance } from "./buildingAppearance.ts";
import { addModelRevision, applyModelIssueChange, saveModelPresentationChecked } from "./modelReviewConcurrency.ts";

// B-12: a stale window must not silently replace a newer record in the four 3D review stores (model issues, model revision
// history, 3D presentation record, viewer appearance). "Another window" here is a writer with no guard (an older build, or a
// window that lost the lease and kept running) that writes straight into the shared storage, as the browser proof does.

const ID = "project-b12-model-stores";
const OTHER_WINDOW = "Another window";
const identity = { projectId: ID, documentId: "drawing-a", sourceSha256: "a".repeat(64), sceneId: "model-a", sceneSha256: "c".repeat(64) };

function memory() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    dump: () => Object.fromEntries(data),
  };
}
function modelView(sceneSha256 = identity.sceneSha256) {
  invalidateModelViews(null, null, null);
  return publishModelView({ ...identity, sceneSha256, selection: "wall-a", view: { wireframe: false, roof: true, cutaway: false, explode: false, plan: false, level: "all" },
    camera: { projection: "perspective", position: [2, 2, 2], target: [0, 0, 0], up: [0, 1, 0], zoom: 1, near: 0.1, far: 100,
      projectionMatrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } });
}
const issue = (title: string, id = `issue-${title}`, at = "2026-11-05T00:00:00.000Z") =>
  createModelIssue({ projectId: ID, title, author: "Reviewer", references: ["wall-a"], modelView: modelView() }, { id, now: at });
const revision = (label: string, id = `revision-${label}`, at = "2026-11-05T00:00:00.000Z") =>
  createModelRevision({ identity, label, objects: [{ id: "wall-a", label: "Wall A" }] }, { id, now: at });
const presentation = () => createModelPresentation(identity, modelView(), { id: "presentation-1", now: "2026-11-05T00:00:00.000Z" });
const issueKey = modelIssueStorageKey(ID);
const revisionKey = modelRevisionStorageKey(ID, identity.sceneId);
const presentationKey = modelPresentationStorageKey(identity);
const storedIssues = (s: ReturnType<typeof memory>) => parseModelIssueArchive(s.getItem(issueKey)!, ID);
const storedRevisions = (s: ReturnType<typeof memory>) => parseModelRevisionArchive(s.getItem(revisionKey)!, ID, identity.sceneId);

// ---- model issues -------------------------------------------------------------------------------------------------

test("issues: a stale window's new issue is added to the list another window saved, not put in its place", () => {
  const storage = memory();
  const newer = issue("Issue from the other window");
  storage.setItem(issueKey, modelIssueArchive(ID, [newer]));            // this window opened when the list was empty
  const mine = issue("Issue from this window");
  const result = applyModelIssueChange(storage, ID, [], { kind: "create", issue: mine });
  assert.equal(result.saved, true);
  assert.deepEqual(storedIssues(storage).map(i => i.title), ["Issue from this window", "Issue from the other window"]);
  assert.deepEqual(storedIssues(storage).find(i => i.id === newer.id), newer, "the other window's issue is kept whole");
  if (result.saved) {
    assert.deepEqual(result.issues, storedIssues(storage), "the screen is given what is stored, so it shows both");
    assert.equal(result.keptOthers, true, "the screen is told another window's work was kept");
  }
});

test("issues: with no other writer the stored bytes are exactly what the old save wrote and nothing is reported", () => {
  const storage = memory();
  const first = issue("First");
  assert.equal(applyModelIssueChange(storage, ID, [], { kind: "create", issue: first }).saved, true);
  assert.equal(storage.getItem(issueKey), modelIssueArchive(ID, [first]));
  const second = issue("Second");
  const result = applyModelIssueChange(storage, ID, [first], { kind: "create", issue: second });
  assert.equal(storage.getItem(issueKey), modelIssueArchive(ID, [second, first]));
  assert.equal(result.saved && result.keptOthers, false);
});

test("issues: a comment from a stale window keeps another window's comment AND its status change on the same issue", () => {
  const storage = memory();
  const base = issue("Roof edge");
  storage.setItem(issueKey, modelIssueArchive(ID, [base]));
  const shown = [base];                                                   // this window shows the issue open, no comments
  const commented = addModelIssueComment([base], base.id, { author: OTHER_WINDOW, text: "Newer comment" }, { id: "comment-other", now: "2026-11-05T00:01:00.000Z" });
  storage.setItem(issueKey, modelIssueArchive(ID, updateModelIssue(commented, base.id, { status: "resolved" }, "2026-11-05T00:02:00.000Z")));
  const result = applyModelIssueChange(storage, ID, shown, { kind: "comment", issueId: base.id, comment: { author: "This window", text: "My comment" }, id: "comment-mine", now: "2026-11-05T00:03:00.000Z" });
  assert.equal(result.saved, true);
  const stored = storedIssues(storage)[0]!;
  assert.deepEqual(stored.comments.map(c => c.text), ["Newer comment", "My comment"]);
  assert.equal(stored.status, "resolved", "the other window's status change is not put back to open");
});

test("issues: a status change from a stale window keeps another window's comment and issue", () => {
  const storage = memory();
  const base = issue("Stair");
  storage.setItem(issueKey, modelIssueArchive(ID, [base]));
  const extra = issue("Added elsewhere");
  const commented = addModelIssueComment([base], base.id, { author: OTHER_WINDOW, text: "Seen from the other window" }, { id: "comment-other", now: "2026-11-05T00:01:00.000Z" });
  storage.setItem(issueKey, modelIssueArchive(ID, [extra, ...commented]));
  const result = applyModelIssueChange(storage, ID, [base], { kind: "update", issueId: base.id, change: { status: "in-progress" }, now: "2026-11-05T00:02:00.000Z" });
  assert.equal(result.saved, true);
  const stored = storedIssues(storage);
  assert.deepEqual(stored.map(i => i.title).sort(), ["Added elsewhere", "Stair"]);
  const stair = stored.find(i => i.id === base.id)!;
  assert.equal(stair.status, "in-progress");
  assert.deepEqual(stair.comments.map(c => c.text), ["Seen from the other window"]);
});

test("issues: unreadable stored bytes are never replaced, and a change to an issue that is no longer stored says so", () => {
  const storage = memory();
  storage.setItem(issueKey, "{not json");
  const refused = applyModelIssueChange(storage, ID, [], { kind: "create", issue: issue("A") });
  assert.equal(refused.saved, false);
  assert.equal(storage.getItem(issueKey), "{not json");
  const empty = memory();
  const gone = applyModelIssueChange(empty, ID, [issue("Gone")], { kind: "update", issueId: "issue-Gone", change: { status: "resolved" }, now: "2026-11-05T00:02:00.000Z" });
  assert.equal(gone.saved, false);
  if (!gone.saved) assert.match(gone.message, /no longer in this project's list/i);
  assert.equal(empty.getItem(issueKey), null, "nothing was written");
});

test("issues: a storage that refuses the write leaves the stored list as it was and says it was not saved", () => {
  const storage = memory();
  const kept = issue("Kept");
  storage.setItem(issueKey, modelIssueArchive(ID, [kept]));
  const failing = { getItem: storage.getItem, setItem: () => { throw Error("quota"); } };
  const result = applyModelIssueChange(failing, ID, [kept], { kind: "create", issue: issue("New") });
  assert.equal(result.saved, false);
  if (!result.saved) assert.match(result.message, /could not save the issue/i);
  assert.equal(storage.getItem(issueKey), modelIssueArchive(ID, [kept]));
});

// ---- model revision history ---------------------------------------------------------------------------------------

test("revisions: a stale window's saved revision is added to the history another window saved, not put in its place", () => {
  const storage = memory();
  const newer = revision("Revision from the other window");
  storage.setItem(revisionKey, modelRevisionArchive(ID, identity.sceneId, [newer]));
  const mine = revision("Revision from this window");
  const result = addModelRevision(storage, ID, identity.sceneId, [], mine);
  assert.equal(result.saved, true);
  assert.deepEqual(storedRevisions(storage).map(r => r.label), ["Revision from this window", "Revision from the other window"]);
  assert.deepEqual(storedRevisions(storage).find(r => r.id === newer.id), newer);
  if (result.saved) { assert.deepEqual(result.revisions, storedRevisions(storage)); assert.equal(result.keptOthers, true); }
});

test("revisions: with no other writer the stored bytes are exactly what the old save wrote; the history is still capped at 20", () => {
  const storage = memory();
  let shown: ReturnType<typeof revision>[] = [];
  for (let n = 1; n <= 22; n++) {
    const next = revision(`R${n}`);
    const result = addModelRevision(storage, ID, identity.sceneId, shown, next);
    assert.equal(result.saved, true);
    if (result.saved) { assert.equal(result.keptOthers, false); shown = [...result.revisions]; }
  }
  assert.equal(shown.length, 20);
  assert.equal(shown[0]!.label, "R22");
  assert.equal(storage.getItem(revisionKey), modelRevisionArchive(ID, identity.sceneId, shown));
});

test("revisions: unreadable stored bytes are never replaced", () => {
  const storage = memory();
  storage.setItem(revisionKey, "[]");
  assert.equal(addModelRevision(storage, ID, identity.sceneId, [], revision("A")).saved, false);
  assert.equal(storage.getItem(revisionKey), "[]");
});

// ---- 3D presentation record ---------------------------------------------------------------------------------------

test("presentation: a stale window's comment is refused, the newer record stays byte for byte and the window is handed it", () => {
  const storage = memory();
  const loaded = presentation();
  storage.setItem(presentationKey, modelPresentationArchive(loaded));
  const newer = addPresentationComment(loaded, { author: OTHER_WINDOW, text: "Newer comment" }, { id: "comment-other", now: "2026-11-05T00:01:00.000Z" });
  storage.setItem(presentationKey, modelPresentationArchive(newer));
  const before = storage.dump();
  const mine = addPresentationComment(loaded, { author: "This window", text: "My comment" }, { id: "comment-mine", now: "2026-11-05T00:02:00.000Z" });
  const result = saveModelPresentationChecked(storage, mine, loaded);
  assert.equal(result.saved, false);
  assert.deepEqual(storage.dump(), before, "the newer record is untouched");
  if (!result.saved) assert.deepEqual(result.current, newer);
});

test("presentation: a stale window's typed decision is refused the same way", () => {
  const storage = memory();
  const loaded = presentation();
  storage.setItem(presentationKey, modelPresentationArchive(loaded));
  const newer = recordPresentationDecision(loaded, { decision: "changes-requested", name: OTHER_WINDOW, date: "2026-11-05" }, "2026-11-05T00:01:00.000Z");
  storage.setItem(presentationKey, modelPresentationArchive(newer));
  const before = storage.dump();
  const mine = recordPresentationDecision(loaded, { decision: "approved", name: "This window", date: "2026-11-05" }, "2026-11-05T00:02:00.000Z");
  assert.equal(saveModelPresentationChecked(storage, mine, loaded).saved, false);
  assert.deepEqual(storage.dump(), before);
});

test("presentation: starting one from a window that saw none does not replace the one another window started", () => {
  const storage = memory();
  const theirs = addPresentationComment(presentation(), { author: OTHER_WINDOW, text: "Already here" }, { id: "comment-other", now: "2026-11-05T00:01:00.000Z" });
  storage.setItem(presentationKey, modelPresentationArchive(theirs));
  const before = storage.dump();
  const mine = createModelPresentation(identity, modelView(), { id: "presentation-mine", now: "2026-11-05T00:02:00.000Z" });
  const result = saveModelPresentationChecked(storage, mine, null);
  assert.equal(result.saved, false);
  assert.deepEqual(storage.dump(), before);
  if (!result.saved) assert.equal(result.current?.id, "presentation-1");
});

test("presentation: with nothing newer the write goes through (first start, then a comment), and after adopting the newer record the next write goes through too", () => {
  const storage = memory();
  const first = presentation();
  assert.deepEqual(saveModelPresentationChecked(storage, first, null), { saved: true });
  assert.equal(storage.getItem(presentationKey), modelPresentationArchive(first));
  const commented = addPresentationComment(first, { author: "This window", text: "One" }, { id: "comment-1", now: "2026-11-05T00:02:00.000Z" });
  assert.deepEqual(saveModelPresentationChecked(storage, commented, first), { saved: true });
  // another window moves on; this window is refused once, adopts the newer record, and can then add its note on top of it
  const newer = addPresentationComment(commented, { author: OTHER_WINDOW, text: "Two" }, { id: "comment-2", now: "2026-11-05T00:03:00.000Z" });
  storage.setItem(presentationKey, modelPresentationArchive(newer));
  const retry = addPresentationComment(commented, { author: "This window", text: "Three" }, { id: "comment-3", now: "2026-11-05T00:04:00.000Z" });
  const refused = saveModelPresentationChecked(storage, retry, commented);
  assert.equal(refused.saved, false);
  const adopted = refused.saved ? null : refused.current!;
  const again = addPresentationComment(adopted!, { author: "This window", text: "Three" }, { id: "comment-3", now: "2026-11-05T00:05:00.000Z" });
  assert.deepEqual(saveModelPresentationChecked(storage, again, adopted), { saved: true });
  assert.deepEqual(parseModelPresentation(storage.getItem(presentationKey)!).comments.map(c => c.text), ["One", "Two", "Three"]);
});

test("presentation: a record for another revision under the key is never replaced", () => {
  const storage = memory();
  const otherSha = "d".repeat(64);
  storage.setItem(presentationKey, modelPresentationArchive(createModelPresentation({ ...identity, sceneSha256: otherSha }, modelView(otherSha), { id: "presentation-other", now: "2026-11-05T00:00:00.000Z" })));
  const before = storage.dump();
  const result = saveModelPresentationChecked(storage, presentation(), null);
  assert.equal(result.saved, false);
  assert.deepEqual(storage.dump(), before);
});

// ---- viewer appearance --------------------------------------------------------------------------------------------

const appearanceKey = projectAppearanceKey(ID);
/** What an older build (no guard) leaves in storage: a whole record written straight over the key. */
const writeNewerAppearance = (storage: ReturnType<typeof memory>, environment: "sunset" | "studio" = "sunset") =>
  storage.setItem(appearanceKey, JSON.stringify({ schema: PROJECT_APPEARANCE_SCHEMA, projectId: ID, appearance: { ...presetAppearance("silver"), environment } }));

test("appearance: a stale window's change is refused, the newer record stays byte for byte and the window is told", () => {
  const storage = memory();
  saveAppearance(storage, ID, presetAppearance("midnight"));
  loadAppearance(storage, ID);                                              // this window opened and read the saved record
  writeNewerAppearance(storage);
  const before = storage.dump();
  assert.throws(() => saveAppearance(storage, ID, presetAppearance("gold")), /another window/i);
  assert.deepEqual(storage.dump(), before, "the newer record is untouched");
});

test("appearance: with nothing newer every save goes through, and a reload (a fresh read) adopts the newer record and can save again", () => {
  const storage = memory();
  assert.deepEqual(loadAppearance(storage, ID), DEFAULT_APPEARANCE);       // nothing stored yet
  saveAppearance(storage, ID, DEFAULT_APPEARANCE);                          // the viewer writes the defaults it just loaded
  saveAppearance(storage, ID, presetAppearance("gold"));
  saveAppearance(storage, ID, presetAppearance("paper"));
  assert.equal(loadAppearance(storage, ID).preset, "paper");
  writeNewerAppearance(storage);
  assert.throws(() => saveAppearance(storage, ID, presetAppearance("gold")), /another window/i);
  const adopted = loadAppearance(storage, ID);
  assert.equal(adopted.environment, "sunset");
  saveAppearance(storage, ID, { ...adopted, preset: "custom" });
  assert.equal(loadAppearance(storage, ID).preset, "custom");
});

test("appearance: a window that read an empty store is refused when another window then saved a record", () => {
  const storage = memory();
  loadAppearance(storage, ID);
  writeNewerAppearance(storage);
  const before = storage.dump();
  assert.throws(() => saveAppearance(storage, ID, presetAppearance("gold")), /another window/i);
  assert.deepEqual(storage.dump(), before);
});

test("appearance: another project's key is not affected by this window's guard", () => {
  const storage = memory();
  loadAppearance(storage, ID);
  writeNewerAppearance(storage);
  assert.doesNotThrow(() => saveAppearance(storage, "another-project", presetAppearance("gold")));
});

// ---- the screen goes through the guarded writers ---------------------------------------------------------------------

test("the 3D review screen saves only through the guarded writers, never the plain replace writers", () => {
  const source = readFileSync(join(process.cwd(), "src", "studio", "ModelReviewControls.tsx"), "utf8");
  assert.doesNotMatch(source, /\bwriteModelIssues\b|\bwriteModelRevisions\b|\bwriteModelPresentation\b/);
  assert.match(source, /applyModelIssueChange\(/);
  assert.match(source, /addModelRevision\(/);
  assert.match(source, /saveModelPresentationChecked\(/);
});
