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
