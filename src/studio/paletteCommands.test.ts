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
