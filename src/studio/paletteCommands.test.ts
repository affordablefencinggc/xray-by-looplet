import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { KEYBOARD_SHORTCUTS, PALETTE_COMMANDS, filterCommands, isPaletteShortcut } from "./paletteCommands.ts";

// U-02: common commands work from the keyboard and show discoverable labels.
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("typing narrows the list to what matches, label prefix first, and an empty query lists everything", () => {
  assert.equal(filterCommands("").length, PALETTE_COMMANDS.length);
  assert.equal(filterCommands("price")[0].id, "pane-cost", "price finds Estimate: Costs & pricing by its keywords");
  assert.equal(filterCommands("takeoff")[0].label.startsWith("Takeoff"), true, "a label prefix ranks first");
  assert.deepEqual(filterCommands("zzzz"), []);
  assert.ok(filterCommands("scale").some(c => c.id === "pane-measure"));
  assert.ok(filterCommands("export").some(c => c.id === "pane-proof"));
  assert.ok(filterCommands("TAKEOFF measure").some(c => c.id === "pane-measure"), "every word must match, in any case");
});

test("Ctrl+K and Cmd+K open the palette; no other modifier combination does", () => {
  assert.equal(isPaletteShortcut({ key: "k", ctrlKey: true }), true);
  assert.equal(isPaletteShortcut({ key: "K", metaKey: true }), true);
  assert.equal(isPaletteShortcut({ key: "k" }), false, "plain K places a marker");
  assert.equal(isPaletteShortcut({ key: "k", ctrlKey: true, shiftKey: true }), false);
  assert.equal(isPaletteShortcut({ key: "k", ctrlKey: true, altKey: true }), false);
});

test("every pane command points at a real pane and a label on the navigation bar", () => {
  const store = read("./store.ts"), nav = read("./WorkflowNavigation.tsx");
  for (const command of PALETTE_COMMANDS) {
    if (command.action.type !== "pane") continue;
    assert.match(store, new RegExp(`["']${command.action.pane}["']`), command.id + " pane exists");
    const tail = command.label.split(": ")[1].replace("&", "&");
    assert.ok(nav.includes(tail), command.label + " names a tab on the navigation bar");
  }
});

test("the shortcut list matches the keys the studio actually handles", () => {
  const handler = read("./shortcuts.ts");
  for (const entry of KEYBOARD_SHORTCUTS) {
    if (/^[A-Z]$/.test(entry.keys)) assert.match(handler, new RegExp(`key === "${entry.keys.toLowerCase()}"`), entry.keys + " is handled");
  }
  for (const key of ["Enter", "Escape", "Delete"]) assert.match(handler, new RegExp(`"${key}"`));
  assert.match(handler, /key >= "1" && key <= "9"/);
});

// U-02 remaining boundary: the list now finds project content, not only screens.
import { projectCommands, searchCommands } from "./paletteCommands.ts";
const content = {
  documents: [{ id: "doc-a", name: "Synthetic-Plan-A.pdf", source: "web", pageCount: 2 }, { id: "doc-s", name: "Bundled sample", source: "sample", pageCount: 1 }],
  activeDocumentId: "doc-a",
  sheets: [{ pageIndex: 0, name: "Ground floor plan" }, { pageIndex: 1, name: "Sheet 2" }, { pageIndex: 2, name: "Old survey", archived: true }],
  runs: [{ id: "run-1", label: "Boundary fence north", sheet: 1, lengthM: 12.345 }],
  takeoffItems: [{ id: "item-1", name: "Colorbond panels", kind: "length" as const }],
};
test("project content becomes commands: drawings (not the bundled sample), named sheets of the open drawing, measured runs and takeoff items", () => {
  const commands = projectCommands(content);
  assert.deepEqual(commands.map((c) => c.label), [
    "Drawing: Synthetic-Plan-A.pdf",
    "Sheet: Ground floor plan (Synthetic-Plan-A.pdf, page 1)",
    "Sheet: Sheet 2 (Synthetic-Plan-A.pdf, page 2)",
    "Measured run: Boundary fence north (12.35 m, sheet 2)",
    "Takeoff item: Colorbond panels (length)",
  ]);
  assert.deepEqual(commands.map((c) => c.group), ["In this project", "In this project", "In this project", "In this project", "In this project"]);
  assert.deepEqual(commands[1].action, { type: "sheet", documentId: "doc-a", sheet: 0 });
  assert.deepEqual(commands[3].action, { type: "run", runId: "run-1", sheet: 1 });
  assert.deepEqual(commands[4].action, { type: "takeoffItem", itemId: "item-1", name: "Colorbond panels" });
});
test("content shows only once something is typed, after the screens it matches, so the empty list is unchanged", () => {
  assert.deepEqual(searchCommands("", content).map((c) => c.id), PALETTE_COMMANDS.map((c) => c.id));
  assert.deepEqual(searchCommands("ground floor", content).map((c) => c.label), ["Sheet: Ground floor plan (Synthetic-Plan-A.pdf, page 1)"]);
  assert.deepEqual(searchCommands("colorbond", content).map((c) => c.label), ["Takeoff item: Colorbond panels (length)"]);
  const measure = searchCommands("measure", content).map((c) => c.label);
  assert.equal(measure[0], "Takeoff: Measure", "a screen still ranks before content");
  assert.ok(measure.includes("Measured run: Boundary fence north (12.35 m, sheet 2)"));
  assert.deepEqual(searchCommands("old survey", content), [], "a removed (archived) sheet is not offered");
  assert.deepEqual(searchCommands("sample", content).filter((c) => c.group === "In this project"), [], "the bundled sample is not offered as project content");
});
