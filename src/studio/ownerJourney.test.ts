import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LAST_PANE_KEY, RESTORABLE_PANES, clearLastPanes, isRestorablePane, readLastPane, writeLastPane } from "./lastPane.ts";
import { NEXT_STEPS, NEXT_STEPS_HIDDEN_KEY, readNextStepsHidden, writeNextStepsHidden } from "./nextSteps.ts";
import { DEFAULT_PROJECT_NAME, projectNameLabel, saveStateOf } from "./projectIdentity.ts";
import { GETTING_STARTED_STEPS } from "./gettingStartedSteps.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const fakeStorage = (initial: Record<string, string> = {}) => { const map = new Map(Object.entries(initial)); return { map, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v); }, removeItem: (k: string) => { map.delete(k); }, key: (i: number) => [...map.keys()][i] ?? null, get length() { return map.size; } }; };

test("the last screen is remembered per project and only a real screen is accepted back", () => {
  const storage = fakeStorage();
  assert.equal(readLastPane(storage, "job-a"), null);
  assert.equal(writeLastPane(storage, "job-a", "cost"), true);
  assert.equal(readLastPane(storage, "job-a"), "cost");
  assert.equal(readLastPane(storage, "job-b"), null, "another project does not inherit it");
  assert.equal(writeLastPane(storage, "job-a", "not-a-screen"), false);
  storage.map.set(LAST_PANE_KEY + "job-a", "{damaged");
  assert.equal(readLastPane(storage, "job-a"), null, "a damaged value is ignored");
  for (const pane of RESTORABLE_PANES) assert.ok(isRestorablePane(pane), pane);
  assert.equal(readLastPane(undefined, "job-a"), null);
  const broken = { getItem: () => { throw Error("blocked"); }, setItem: () => { throw Error("full"); } };
  assert.equal(readLastPane(broken, "job-a"), null, "unreadable storage never throws");
  assert.equal(writeLastPane(broken, "job-a", "cost"), false, "unwritable storage never throws");
});

test("every remembered screen name is a real screen of the store", () => {
  const store = read("./store.ts");
  const union = /export type Pane =([^;]*);/.exec(store)?.[1] ?? "";
  const names = [...union.matchAll(/"([a-z]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual([...RESTORABLE_PANES].sort(), names, "the list the app restores from is the store's own list of screens");
});

test("the app opens on an explicit link, else the screen the person was last on, else their role preset, else Drawings; every later change of screen is remembered", () => {
  const studio = read("./Studio.tsx");
  const boot = studio.slice(studio.indexOf("void s.hydratePersistence().then("), studio.indexOf("// Global keyboard shortcuts"));
  assert.ok(boot.indexOf('pane === "model"') < boot.indexOf("readLastPane(") && boot.indexOf("readLastPane(") < boot.indexOf("loadRolePreset()"), "link, then last screen, then preset");
  assert.match(boot, /readLastPane\(window\.localStorage, useStudio\.getState\(\)\.job\.id\)/);
  assert.match(boot, /if \(last\) \{ if \(last !== useStudio\.getState\(\)\.pane\) s\.setPane\(last\); \}/);
  assert.match(studio, /writeLastPane\(window\.localStorage, s\.job\.id, s\.pane\);/);
  assert.match(studio, /if \(!paneOpened\.current\) \{ paneOpened\.current = true; return; \}/, "the first run after loading writes nothing, so the remembered screen is not overwritten by the default one");
  assert.match(studio, /if \(s\.hydrationStatus !== "ready"\) return;/, "nothing is remembered before the project has loaded");
  assert.match(read("./SettingsRail.tsx"), /saveRolePreset\(preset\.id\); clearLastPanes\(localStorage\);/, "choosing a role preset makes it decide where the app opens next");
});

test("clearing the remembered screens removes every project's and nothing else", () => {
  const storage = fakeStorage({ [LAST_PANE_KEY + "a"]: "cost", [LAST_PANE_KEY + "b"]: "model", "xray:other": "keep" });
  clearLastPanes(storage);
  assert.deepEqual([...storage.map.keys()], ["xray:other"]);
  assert.doesNotThrow(() => clearLastPanes(undefined));
  assert.doesNotThrow(() => clearLastPanes({ getItem: () => null, setItem: () => undefined, removeItem: () => { throw Error("blocked"); }, key: () => "xray:last-pane:v1:a", length: 1 }));
});

test("after the drawing is in, four next steps are offered, each one a real screen, and they can be hidden", () => {
  assert.deepEqual(NEXT_STEPS.map((s) => s.action), ["See it in 3D", "Measure it", "Price it", "Check and export"]);
  assert.deepEqual(NEXT_STEPS.map((s) => s.pane), ["model", "measure", "cost", "review"]);
  for (const step of NEXT_STEPS) assert.ok(isRestorablePane(step.pane) && step.detail.endsWith("."), step.id);
  const storage = fakeStorage();
  assert.equal(readNextStepsHidden(storage), false);
  assert.equal(writeNextStepsHidden(storage, true), true);
  assert.equal(readNextStepsHidden(storage), true);
  storage.map.set(NEXT_STEPS_HIDDEN_KEY, "yes");
  assert.equal(readNextStepsHidden(storage), false, "only the exact value hides it");
  assert.equal(writeNextStepsHidden(storage, false), true);
  assert.equal(storage.map.has(NEXT_STEPS_HIDDEN_KEY), false);
  assert.match(read("./Studio.tsx"), /<NextSteps onGo=\{s\.setPane\} \/>\s+<ResizablePlan>/, "the card sits above the plan on the Drawings screen once a drawing is open");
});

test("the first-screen guide names 3D as a step", () => {
  assert.deepEqual(GETTING_STARTED_STEPS.map((s) => s.id), ["open", "see", "scale", "measure", "price", "check"]);
  assert.equal(GETTING_STARTED_STEPS.find((s) => s.id === "see")?.pane, "model");
});

test("a project not yet named shows as untitled, a named one shows its name", () => {
  assert.deepEqual(projectNameLabel(DEFAULT_PROJECT_NAME), { text: "Untitled project", untitled: true });
  assert.deepEqual(projectNameLabel("  "), { text: "Untitled project", untitled: true });
  assert.deepEqual(projectNameLabel(" Smith job "), { text: "Smith job", untitled: false });
});

test("the save state is said in words for every case", () => {
  assert.equal(saveStateOf({ hydrated: false, error: false, savedRevision: null, revision: 3 }).state, "restoring");
  assert.deepEqual(saveStateOf({ hydrated: true, error: false, savedRevision: 3, revision: 3 }).label, "Saved on this device");
  assert.equal(saveStateOf({ hydrated: true, error: false, savedRevision: 2, revision: 3 }).state, "unsaved");
  assert.equal(saveStateOf({ hydrated: true, error: true, savedRevision: 3, revision: 3 }).label, "Not saved: needs attention");
  assert.match(saveStateOf({ hydrated: true, error: false, savedRevision: 3, revision: 3 }).title, /Project record saved on this device/);
});

test("the header shows the editable project name and the save chip, and the name opens the editor already open", () => {
  const studio = read("./Studio.tsx");
  assert.match(studio, /className="project-name"/);
  assert.match(studio, /title="Rename this project"/);
  assert.match(studio, /onClick=\{\(\) => \{ setRenameOnOpen\(true\); setProjectMenuOpen\(true\); \}\}/);
  assert.match(studio, /className="save-chip" role="status" data-save-state=\{save\.state\}/);
  assert.match(studio, /<ProjectDetails autoRename=\{renameOnOpen\} \/>/);
  assert.match(studio, /Open project overview<\/button>/, "the project overview is still one click away, now from the Project dialog");
  assert.match(read("./ProjectDetails.tsx"), /if \(autoRename && hydrated && !persistenceError\) begin\(\);/);
});

// ---------------------------------------------------------------- B-02: a module record that did not save is named in the header
import { describe, it } from "node:test";
import { moduleSaveFailuresFor, reportModuleSaveFailure, reportModuleSaved, resetModuleSaveStatus } from "./persistence/moduleSaveStatus.ts";
import { loadArchitect, saveArchitect, STORAGE_FULL_MESSAGE } from "./architect/persistence.ts";
import { emptyProject } from "./architect/model.ts";

describe("B-02 module save status", () => {
  it("keeps a failure per project and module until that module's next confirmed write", () => {
    resetModuleSaveStatus();
    reportModuleSaveFailure("job-a", "design", "Design was not saved.");
    reportModuleSaveFailure("job-b", "bom", "The bill of materials was not saved.");
    assert.deepEqual(moduleSaveFailuresFor("job-a").map((f) => [f.module, f.label]), [["design", "the design"]]);
    assert.deepEqual(moduleSaveFailuresFor("job-b").map((f) => f.module), ["bom"]);
    reportModuleSaved("job-a", "recipes");
    assert.equal(moduleSaveFailuresFor("job-a").length, 1, "another module's save does not clear it");
    reportModuleSaved("job-a", "design");
    assert.deepEqual(moduleSaveFailuresFor("job-a"), []);
    assert.equal(moduleSaveFailuresFor("job-b").length, 1, "another project's failure is untouched");
    resetModuleSaveStatus();
  });
  it("the header never says Saved while a module record of the open project did not save, and names it", () => {
    const base = { hydrated: true, error: false, savedRevision: 3, revision: 3 };
    assert.equal(saveStateOf(base).label, "Saved on this device");
    const one = saveStateOf({ ...base, moduleFailures: [{ label: "the design", message: "Design was not saved: this browser's storage is full." }] });
    assert.equal(one.state, "error");
    assert.equal(one.label, "Not saved: needs attention (the design)");
    assert.match(one.title, /The project record is saved, but the design was not: Design was not saved: this browser's storage is full\./);
    const two = saveStateOf({ ...base, moduleFailures: [{ label: "the bill of materials", message: "a" }, { label: "the design", message: "b" }] });
    // The header's wording (saveChip.ts, wave 23): more than one is counted, not listed; the names stay in the hover text.
    assert.equal(two.label, "Not saved: 2 parts need attention");
    assert.equal(two.title, "The project record is saved, but the bill of materials was not: a The project record is saved, but the design was not: b");
    const three = saveStateOf({ ...base, moduleFailures: [{ label: "the bill of materials", message: "a" }, { label: "the design", message: "b" }, { label: "the fencing recipes", message: "c", plural: true }] });
    assert.equal(three.label, "Not saved: 3 parts need attention");
    assert.match(three.title, /but the fencing recipes were not: c$/);
    assert.equal(saveStateOf({ ...base, error: true, moduleFailures: [{ label: "the design", message: "x" }] }).title,
      "The project could not be saved on this device. Open the Project menu to see why.", "a project record failure is still said first");
    assert.equal(saveStateOf({ ...base, hydrated: false, moduleFailures: [{ label: "the design", message: "x" }] }).state, "restoring");
  });
  it("a design write that fails is reported under the design, and the next one that lands clears it", () => {
    resetModuleSaveStatus();
    const id = "job-design-b02";
    const full = { getItem: (k: string) => store.get(k) ?? null, setItem: () => { throw Object.assign(new Error("Setting the value exceeded the quota."), { name: "QuotaExceededError" }); } };
    const store = new Map<string, string>();
    const ok = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } };
    const session = loadArchitect(id, ok);
    const failed = saveArchitect(session, { ...emptyProject(id), name: "Renamed" }, full);
    assert.equal(failed.error, STORAGE_FULL_MESSAGE);
    assert.deepEqual(moduleSaveFailuresFor(id).map((f) => [f.module, f.message]), [["design", STORAGE_FULL_MESSAGE]]);
    const saved = saveArchitect(session, { ...emptyProject(id), name: "Renamed" }, ok);
    assert.equal(saved.error, null);
    assert.deepEqual(moduleSaveFailuresFor(id), [], "the confirmed write cleared the failure");
    resetModuleSaveStatus();
  });
});

// ---------------------------------------------------------------- Z-01: Settings > About this build says which source this copy came from
import { describeSourceIdentity } from "./sourceIdentityLabel.ts";

test("Z-01 the source line names the commit and says whether there were uncommitted changes", () => {
  const commit = "0123456789abcdef0123456789abcdef01234567";
  // The sentence abbreviates; the full commit and changes SHA-256 are on a line of their own, so a copy can be matched to its build record.
  assert.deepEqual(describeSourceIdentity({ VITE_XRAY_SOURCE_COMMIT: commit, VITE_XRAY_SOURCE_CHANGED_FILES: "0" }),
    { known: true, commit, clean: true, text: "Built from commit 0123456789ab, with no uncommitted changes.", full: `Commit ${commit}` });
  const diff = "f".repeat(64);
  assert.deepEqual(describeSourceIdentity({ VITE_XRAY_SOURCE_COMMIT: commit, VITE_XRAY_SOURCE_CHANGED_FILES: "3", VITE_XRAY_SOURCE_DIFF_SHA256: diff }),
    { known: true, commit, clean: false, text: "Built from commit 0123456789ab plus uncommitted changes in 3 files (changes SHA-256 ffffffffffff).",
      full: `Commit ${commit}; 3 changed files; changes SHA-256 ${diff}` });
  const about = readFileSync(new URL("./AboutBuildSection.tsx", import.meta.url), "utf8");
  assert.match(about, /\{source\.full \? <p data-testid="about-this-copy-full" style=\{\{[^}]*overflowWrap: "anywhere"[^}]*\}\}>\{source\.full\}<\/p> : null\}/, "About shows the full line");
  assert.equal(describeSourceIdentity({ VITE_XRAY_SOURCE_COMMIT: commit, VITE_XRAY_SOURCE_CHANGED_FILES: "1", VITE_XRAY_SOURCE_DIFF_SHA256: diff }).text,
    "Built from commit 0123456789ab plus uncommitted changes in 1 file (changes SHA-256 ffffffffffff).");
  for (const env of [{}, { VITE_XRAY_SOURCE_COMMIT: "not-a-commit" }, { VITE_XRAY_SOURCE_COMMIT: commit, VITE_XRAY_SOURCE_CHANGED_FILES: "2" }]) {
    const label = describeSourceIdentity(env);
    assert.equal(label.known, false, JSON.stringify(env));
    assert.equal(label.text, "The source this copy was built from was not recorded (it was not built through the project's build wrapper).");
  }
});

test("Z-05 About this build links the third-party notices, and the link looks like a link (underlined, in the link colour)", () => {
  const about = readFileSync(new URL("./AboutBuildSection.tsx", import.meta.url), "utf8");
  const link = about.match(/<a [^>]*data-testid="about-third-party-notices"[^>]*>/)?.[0] ?? "";
  assert.match(link, /href="\/third-party-notices\.txt"/);
  assert.match(link, /textDecoration: "underline"/, "underlined");
  assert.match(link, /color: "var\(--color-accent, #0b6b8a\)"/, "the same link colour as the other in-text links");
});
