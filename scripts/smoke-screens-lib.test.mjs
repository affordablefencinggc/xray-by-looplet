import test from "node:test";
import assert from "node:assert/strict";
import { groupKey, isBenignConsole, isSafeToOpen, newGroups, screenProblem, slug, summarise } from "./smoke-screens-lib.mjs";

test("the crawler opens screens and never presses a button that changes or discards something", () => {
  for (const label of ["Measure", "Costs & pricing", "Architectural workspace", "Materials & cost", "Sheet coverage", "Import price sheet"]) assert.equal(isSafeToOpen(label), true, label);
  for (const label of ["Delete project", "Remove sheet", "Reset workspace", "Clear all", "Log in", "Restore backup", "Export CSV", "Undo", "Archive price book", ""])
    assert.equal(isSafeToOpen(label), false, label);
});

test("a blank screen and an error screen are problems, a populated screen is not", () => {
  assert.match(screenProblem({ bodyText: "   " }), /almost no text/);
  assert.match(screenProblem({ bodyText: "Loading" }), /almost no text/);
  assert.match(screenProblem({ bodyText: "Something went wrong. ".repeat(20) }), /application error/);
  assert.equal(screenProblem({ bodyText: "Quantities and components ".repeat(20) }), null);
});

test("only known harmless console lines are ignored; a runtime error is never ignored", () => {
  assert.equal(isBenignConsole("Download the React DevTools for a better development experience"), true);
  assert.equal(isBenignConsole("Failed to load resource: the server responded with a status of 404 (Not Found)"), true);
  assert.equal(isBenignConsole("Uncaught TypeError: Cannot read properties of undefined (reading 'map')"), false);
  assert.equal(isBenignConsole("Failed to load resource: the server responded with a status of 500 (Internal Server Error)"), false);
  assert.equal(isBenignConsole("Warning: Maximum update depth exceeded"), false);
});

test("groups that appeared after a click are found, and one that only re-rendered is not visited again", () => {
  const a = { label: "Workspace tools", buttons: ["Measure", "Quantities & components"] }, b = { label: "Project takeoff views", buttons: ["Materials", "AI review"] };
  const withKeys = (g) => ({ ...g, key: groupKey(g.label, g.buttons) });
  assert.deepEqual(newGroups([withKeys(a)], [withKeys(a), withKeys(b)]).map((g) => g.label), ["Project takeoff views"]);
  assert.deepEqual(newGroups([withKeys(a), withKeys(b)], [withKeys(a), withKeys(b)]), []);
});

test("a run with no screens, or any problem, fails the gate", () => {
  assert.equal(summarise([]).ok, false);
  assert.equal(summarise([{ path: "Takeoff", problems: [] }]).ok, true);
  const failed = summarise([{ path: "Takeoff", problems: [] }, { path: "Estimate > Costs & pricing", problems: ["pageerror: boom"] }]);
  assert.equal(failed.ok, false);
  assert.deepEqual(failed.problems, ["Estimate > Costs & pricing: pageerror: boom"]);
});

test("screen paths become stable file names", () => {
  assert.equal(slug(["Takeoff", "Quantities & components", "AI review"]), "takeoff-quantities-components-ai-review");
});

// Q-02 (second slice): data-bearing states, dialogs, and a state that cannot be set up.
import { DIALOG_OPENERS, STATE_NAMES, defaultStates, parseStates, setupFailure, summariseByState } from "./smoke-screens-lib.mjs";

test("states are named, validated, de-duplicated in order, and the old one-state behaviour is the default", () => {
  assert.deepEqual(STATE_NAMES, ["empty", "drawing", "design", "priced", "traced"]);
  assert.deepEqual(parseStates("empty,design,priced,traced", {}), ["empty", "design", "priced", "traced"]);
  assert.deepEqual(parseStates(" design , design ,empty ", {}), ["design", "empty"]);
  assert.throws(() => parseStates("empty,nonsense", {}), /Unknown state "nonsense"/);
  assert.throws(() => parseStates("drawing", {}), /state "drawing" needs --drawing/);
  assert.deepEqual(parseStates("drawing,design", { drawing: "plan.svg" }), ["drawing", "design"]);
  assert.deepEqual(defaultStates({ drawing: null }), ["empty"]);
  assert.deepEqual(defaultStates({ drawing: "plan.svg" }), ["drawing"]);
});

test("every dialog the crawler opens is non-destructive, named once, and covers the header and the bottom drawers", () => {
  assert.deepEqual(DIALOG_OPENERS, ["Project", "MCP", "Commands", "Settings", "Live assistant", "Diagnostics"]);
  assert.equal(new Set(DIALOG_OPENERS).size, DIALOG_OPENERS.length);
  for (const label of DIALOG_OPENERS) assert.equal(isSafeToOpen(label), true, label);
  assert.equal(isSafeToOpen("Log in"), false, "the account button is never pressed");
});

test("a state that cannot be set up is a failure named after the state, never a skipped state", () => {
  const failure = setupFailure("design", new Error("Load demonstration was not found\n    at page.click"));
  assert.deepEqual(failure, { state: "design", path: "state design", problems: ["state design could not be set up: Load demonstration was not found"] });
  assert.equal(summarise([failure]).ok, false);
  assert.deepEqual(summarise([failure]).problems, ["state design: state design could not be set up: Load demonstration was not found"]);
});

test("the summary counts screens and problems per viewport and state", () => {
  const rows = [
    { viewport: "1280x800", state: "empty", path: "Takeoff", problems: [] }, { viewport: "1280x800", state: "design", path: "Design", problems: [] },
    { viewport: "1280x800", state: "design", path: "Design > Drawing sheets", problems: ["console error: boom"] }, { viewport: "834x1112", state: "design", path: "Design", problems: [] },
  ];
  assert.deepEqual(summariseByState(rows), { "1280x800/empty": { screens: 1, problems: 0 }, "1280x800/design": { screens: 2, problems: 1 }, "834x1112/design": { screens: 1, problems: 0 } });
});

import { looseText } from "./smoke-screens-lib.mjs";
test("a tab with a count badge is found whether or not the DOM has a space before the count, and the label is matched whole", () => {
  const logs = looseText("Logs 35");
  assert.equal(logs.test("Logs35"), true);
  assert.equal(logs.test(" Logs 35 "), true);
  assert.equal(logs.test("Logs 36"), false);
  assert.equal(logs.test("Console 35"), false);
  assert.equal(looseText("Library (0)").test("Library (0)"), true, "brackets are matched literally");
  assert.equal(looseText("Library (0)").test("Library 0"), false);
  assert.equal(looseText("Costs & pricing").test("Costs&pricing"), true);
});

import { gateArgs, WRAPPER_STATES } from "./smoke-screens-lib.mjs";
test("the pipeline wrapper runs the gate in every state with the dialogs, and passes the drawing and sheets only when asked", () => {
  assert.deepEqual(WRAPPER_STATES, ["empty", "drawing", "design", "priced", "traced"]);
  assert.deepEqual(gateArgs({ url: "http://127.0.0.1:8130/", out: "out", states: WRAPPER_STATES, drawing: "plan.svg", sheets: true }),
    ["--url", "http://127.0.0.1:8130/", "--out", "out", "--states", "empty,drawing,design,priced,traced", "--drawing", "plan.svg", "--dialogs", "--sheets"]);
  assert.deepEqual(gateArgs({ url: "u", out: "o", states: ["empty"], viewports: "1280x800", dialogs: false }), ["--url", "u", "--out", "o", "--states", "empty", "--viewports", "1280x800"]);
});
