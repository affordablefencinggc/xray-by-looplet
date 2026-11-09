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

// U-02 fix C1 (2026-11-10): Ctrl+K on every keyboard layout. The list used to look at the typed character only, so on a layout that types a non-Latin letter on the K key (Russian, Hebrew, Greek) Ctrl+K did not open it, while Ctrl+Z, in shortcuts.ts,
// already honours the physical key. The rule: the typed Latin letter k wins wherever its key is (QWERTY, AZERTY, Dvorak, where k is on the physical V key); the physical K key counts only when the layout types a single character that is not a Latin
// letter (or "Unidentified"), so on Dvorak, where the physical K key types t, Ctrl+T stays the browser's.
test("Ctrl+K and Cmd+K open the list on every layout: the Latin letter k wherever its key is, the physical K key when the layout types a non-Latin letter", () => {
  const press = (key: string, code: string, extra: Record<string, boolean> = {}) => isPaletteShortcut({ key, code, ctrlKey: true, ...extra });
  assert.equal(press("k", "KeyK"), true, "QWERTY, and AZERTY (K is in the same place)");
  assert.equal(isPaletteShortcut({ key: "K", code: "KeyK", metaKey: true }), true, "Cmd+K");
  assert.equal(press("k", "KeyV"), true, "Dvorak: the letter k is on the physical V key");
  assert.equal(press("t", "KeyK"), false, "Dvorak: the physical K key types t, so Ctrl+T stays the browser's");
  assert.equal(press("л", "KeyK"), true, "Russian: the Cyrillic letter el is on the physical K key");
  assert.equal(press("ל", "KeyK"), true, "Hebrew: lamed");
  assert.equal(press("κ", "KeyK"), true, "Greek: kappa");
  assert.equal(press("Unidentified", "KeyK"), true, "a browser that cannot name the character: the physical key");
  assert.equal(press("Dead", "KeyK"), false, "a dead key is not a letter");
  assert.equal(press("л", "KeyL"), false, "a non-Latin letter on another physical key is not K");
  assert.equal(press("л", "KeyK", { shiftKey: true }), false, "no other modifier, on any layout");
  assert.equal(press("л", "KeyK", { altKey: true }), false);
  assert.equal(isPaletteShortcut({ key: "л", code: "KeyK" }), false, "plain K places a marker on any layout");
  assert.equal(isPaletteShortcut({ key: "k", ctrlKey: true }), true, "an event with no code still works");
});

// U-02 fixes C2 and C3 (2026-11-10), pinned on the component's source (the behaviour is proved in a browser, on the production build: proof/growth/2026-11-10-u02-fix).
// C2: "Show keyboard shortcuts" swaps the content of the same <dialog>: the search box that had focus is removed and focus fell to the page body inside the modal until a Tab. It now goes to "Back to commands".
// C3: a row took the highlight on mouseenter, which also fires when a row appears under a pointer that is resting there, so Ctrl+K alone highlighted the row under the pointer and Enter ran it; it now follows the pointer when the pointer MOVES.
test("the shortcut view puts focus on Back to commands (C2)", () => {
  const source = read("./CommandPalette.tsx");
  assert.match(source, /const back = useRef<HTMLButtonElement>\(null\);/);
  assert.match(source, /useEffect\(\(\) => \{ if \(help\) back\.current\?\.focus\(\); \}, \[help\]\);/);
  assert.match(source, /<button type="button" ref=\{back\} className="pill" onClick=\{\(\) => setHelp\(false\)\}>Back to commands<\/button>/);
});

test("a result takes the highlight when the pointer moves over it, not when it appears under a resting pointer (C3)", () => {
  const source = read("./CommandPalette.tsx");
  assert.match(source, /onMouseMove=\{\(\) => \{ if \(active !== i\) setActive\(i\); \}\}/);
  assert.ok(!/onMouseEnter/.test(source), "no onMouseEnter on the rows");
});
