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
    const tail = (command.label.includes(": ") ? command.label.split(": ")[1] : command.label).replace("&", "&");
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
  assert.ok(searchCommands("colorbond", content).some((c) => c.label === "Takeoff item: Colorbond panels (length)"));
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

// U-02 fix C4 (2026-11-10): the shortcut list says what the keys do in the words the screen uses, says the tool letters need a locked scale, and lists the canvas keys. Every claim is pinned to the code it describes, so the list cannot drift from it again:
// the order of keys 1 to 9 to PANES (Studio.tsx) and the names to the navigation (WorkflowNavigation.tsx); the letters that need a scale to MEASURING_TOOL_KEYS (measureGate.ts); the plan canvas keys to keyboardIntent (canvasKeyboard.ts); the 3D keys to
// ORBIT_KEYBOARD_HINT (orbitKeyboard.ts) and the walk keys to FirstPersonNavigation.ts. (A namespace import: before the change, SCREEN_KEYS does not exist and only these tests may fail.)
import * as palette from "./paletteCommands.ts";
import { keyboardIntent } from "./canvasKeyboard.ts";
const rowFor = (keys: string) => KEYBOARD_SHORTCUTS.find((k) => k.keys === keys);

test("keys 1 to 9 are listed by the screens they open, in the order of PANES, named as the navigation names them (C4)", () => {
  const studio = read("./Studio.tsx"), nav = read("./WorkflowNavigation.tsx");
  const from = studio.indexOf("const PANES");
  const panes = [...studio.slice(from, studio.indexOf("];", from)).matchAll(/id: "(\w+)"/g)].map((m) => m[1]);
  assert.equal(panes.length, 10, "ten panes; only the first nine have a key");
  const labelOf = new Map<string, string>();
  for (const m of nav.matchAll(/\{ label: '([^']+)', panes: \[([^\]]*)\]/g)) for (const p of m[2].matchAll(/id: '(\w+)', label: '([^']+)'/g)) labelOf.set(p[1], `${m[1]} > ${p[2]}`);
  const checks = nav.match(/const checks[^=]*= \[([^\]]*)\]/);
  assert.ok(checks, "the Checks panes are found in the navigation source");
  for (const p of checks![1].matchAll(/id: '(\w+)', label: '([^']+)'/g)) labelOf.set(p[1], `Checks > ${p[2]}`);
  labelOf.set("overview", "Project overview");
  const keys = (palette as any).SCREEN_KEYS as { pane: string; name: string }[] | undefined;
  assert.ok(keys, "SCREEN_KEYS exists");
  assert.deepEqual(keys!.map((s) => s.pane), panes.slice(0, 9), "the same panes in the same order as the keys 1 to 9 open them");
  assert.deepEqual(keys!.map((s) => s.name), panes.slice(0, 9).map((p) => labelOf.get(p)), "named as the navigation names them");
  const row = rowFor("1 to 9");
  assert.ok(row, "the 1 to 9 row exists");
  keys!.forEach((s, i) => assert.ok(row!.does.includes(`${i + 1} ${s.name}`), `the row says ${i + 1} ${s.name}`));
  assert.ok(row!.does.includes(`${labelOf.get(panes[9])} has no key`), "the tenth pane says it has no key");
});

test("the measuring letters say they need a locked scale, and only those letters do (C4)", () => {
  const letters = (read("./measureGate.ts").match(/MEASURING_TOOL_KEYS = \/\^\[([a-z]+)\]\$\/i/) ?? [])[1];
  assert.equal(letters, "lacrebnk", "the tool letters the handler blocks without a scale");
  for (const entry of KEYBOARD_SHORTCUTS) {
    if (!/^[A-Z]$/.test(entry.keys)) continue;
    assert.equal(/locked scale/.test(entry.does), letters!.includes(entry.keys.toLowerCase()), `${entry.keys}: "${entry.does}"`);
  }
});

test("the plan canvas keys are listed as the canvas handles them (C4)", () => {
  const move = (extra: Record<string, boolean> = {}) => keyboardIntent({ key: "ArrowRight", ...extra }, { cursor: null, movedSincePlace: false, placementActive: false }) as { kind: string; dx: number };
  assert.ok(move().dx > 0 && move({ shiftKey: true }).dx > move().dx, "Shift is a larger step");
  assert.equal(move({ altKey: true }).dx, 1, "Alt is one pixel");
  const state = { cursor: { x: 5, y: 5 }, movedSincePlace: true, placementActive: true };
  assert.equal(keyboardIntent({ key: "Enter" }, state).kind, "place");
  assert.equal(keyboardIntent({ key: "Escape" }, state).kind, "cancel");
  const arrows = rowFor("Arrow keys (plan focused)"), enter = rowFor("Enter (plan focused)"), esc = rowFor("Esc (plan focused)");
  assert.ok(arrows && /cross-hair/.test(arrows.does) && /Shift for a larger step/.test(arrows.does) && /Alt for one pixel/.test(arrows.does), "arrows, Shift, Alt");
  assert.ok(enter && /Place a point/.test(enter.does), "Enter places a point");
  assert.ok(esc && /cross-hair/.test(esc.does), "Esc takes the cross-hair away");
});

test("the 3D keys are listed as the 3D canvases and the walk handle them (C4)", () => {
  const hint = (read("./orbitKeyboard.ts").match(/ORBIT_KEYBOARD_HINT = "([^"]+)"/) ?? [])[1];
  assert.equal(hint, "Keyboard: arrow keys pan, Shift and arrow keys orbit, plus and minus zoom, Home or 0 fits the model.");
  const orbit = KEYBOARD_SHORTCUTS.find((k) => /3D view focused/.test(k.keys));
  assert.ok(orbit, "the 3D row exists");
  for (const part of ["Arrow keys", "Shift + arrow keys", "+ and -", "Home or 0"]) assert.ok(orbit!.keys.includes(part), `the 3D row names ${part}`);
  for (const word of ["Pan", "orbit", "zoom", "fit"]) assert.ok(orbit!.does.includes(word), `the 3D row says ${word}`);
  const walk = read("./FirstPersonNavigation.ts");
  for (const code of ["KeyW", "KeyA", "KeyS", "KeyD", "ShiftLeft"]) assert.ok(walk.includes(`"${code}"`), `${code} is handled by the walk`);
  const wasd = rowFor("W A S D (walking in 3D)");
  assert.ok(wasd && /Shift/.test(wasd.does), "the walk row says Shift goes faster");
});

test("the list still names the keys the cited journeys look for (C4)", () => {
  const text = KEYBOARD_SHORTCUTS.map((k) => `${k.keys} ${k.does}`).join(" | ");
  for (const k of ["Ctrl+K", "1 to 9", "Measure a run", "Turn snapping on or off", "Finish the trace you are drawing"]) assert.ok(text.includes(k), k);
});

test("the shortcut table lets a long key label wrap instead of widening the dialog (C4)", () => {
  const css = read("./commandPalette.css");
  const th = (css.match(/\.command-palette-keys th \{([^}]*)\}/) ?? [])[1] ?? "";
  assert.ok(th, "the key column rule exists");
  assert.ok(!/white-space:\s*nowrap/.test(th), "the key column wraps (the 3D row's key text is about 70 characters)");
  assert.match(th, /vertical-align:\s*top;/, "a wrapped key stays level with the top of its description");
  assert.match(th, /max-width:\s*\d+(em|ch|rem);/, "the key column is capped so the description keeps most of the width");
});

// U-02 fix C5 (2026-11-10), limited to what needs no new action in Studio.tsx: matching by the START of a word (so "count" no longer finds Settings through "account"), keywords for what people say, and the Project overview screen that key 1 opens.
// Left out because each needs a new command action that Studio.tsx would have to carry out: Report a problem, Diagnostics, Log in, MCP, the Project menu, Settings > Appearance as a section, backup and restore, layers and blocks.
const ids = (query: string) => filterCommands(query).map((c) => c.id);
test("a word typed matches the start of a word in the label or the keywords, not the middle of one (C5)", () => {
  assert.ok(!ids("count").includes("settings"), "count no longer finds Open Settings through 'account'");
  assert.ok(ids("account").includes("settings"), "account still does");
  assert.ok(ids("count").includes("pane-measure"), "count finds Takeoff: Measure (Count gates)");
  assert.deepEqual(ids("ricing"), [], "the middle of a word matches nothing");
  assert.deepEqual(ids("ount"), []);
  assert.ok(ids("meas").includes("pane-measure") && ids("calibrat").includes("pane-measure") && ids("est").includes("pane-cost"), "the start of a word still finds it");
  assert.ok(ids("sheets & files").includes("pane-sheets"), "punctuation words are ignored");
  assert.equal(filterCommands("takeoff")[0].label.startsWith("Takeoff"), true, "a label prefix still ranks first");
});

test("what people say finds the screen that has it (C5)", () => {
  assert.equal(ids("wall")[0], "pane-sketch", "wall finds Design: Sketch & redesign");
  for (const q of ["roof", "slab", "room", "opening", "door", "window"]) assert.ok(ids(q).includes("pane-sketch"), q + " finds Design");
  for (const q of ["theme", "skin", "appearance", "charcoal"]) assert.ok(ids(q).includes("settings"), q + " finds Open Settings");
  assert.ok(ids("invoice").includes("pane-cost"), "invoice finds Estimate: Costs & pricing");
  assert.equal(ids("overview")[0], "pane-overview");
  assert.equal(ids("project overview")[0], "pane-overview", "the screen key 1 opens can be found by name");
  assert.ok(ids("home").includes("pane-overview"));
});

test("Project overview is a navigation command on the existing pane action and points at the pane key 1 opens (C5)", () => {
  const command = PALETTE_COMMANDS.find((c) => c.id === "pane-overview");
  assert.ok(command, "the command exists");
  assert.deepEqual(command!.action, { type: "pane", pane: "overview" }, "an existing action: Studio.tsx needs no change");
  assert.equal(command!.group, "Go to");
  assert.equal(((palette as any).SCREEN_KEYS as { pane: string }[])[0].pane, "overview", "key 1 opens the same pane");
});

test("words in other scripts still match by their start, and project content is matched the same way (C5)", () => {
  const content = { documents: [{ id: "d1", name: "План-а.pdf", source: "web" }], activeDocumentId: "d1", sheets: [{ pageIndex: 0, name: "Sheet 1" }, { pageIndex: 1, name: "Sheet 2" }], runs: [], takeoffItems: [] };
  assert.equal(searchCommands("план", content).filter((c) => c.group === "In this project")[0]?.id, "document-d1", "a Cyrillic drawing name is found by the start of its first word");
  assert.deepEqual(searchCommands("page 2", { ...content, sheets: [{ pageIndex: 0, name: "Ground floor" }, { pageIndex: 1, name: "Site" }] }).map((c) => c.id), ["sheet-d1-1"], "page 2 finds page 2 of the open drawing only");
});

// U-02 fix C8 (2026-11-10): WorkspaceDialog is safe against React's StrictMode (development only: effect, cleanup, effect). The element to return focus to was captured in every run of the effect, so the second run captured the dialog's own search box and closing
// then focused a detached input: on the dev server focus fell to the page body after every dialog (the production build was right). It is now captured once, the dialog is opened only if it is not open already, and focus returns only when the dialog has really left the page
// (the simulated unmount of StrictMode leaves it connected). Pinned on the source; the behaviour is proved in a browser on BOTH the dev server and the production build (proof/growth/2026-11-10-u02-fix).
test("WorkspaceDialog captures the opener once, opens once, and returns focus only when it has left the page (C8)", () => {
  const source = read("./WorkspaceDialog.tsx");
  assert.match(source, /const opener = useRef<HTMLElement \| null \| undefined>\(undefined\);/, "the opener lives in a ref");
  assert.match(source, /if \(opener\.current === undefined\) opener\.current = /, "captured on the first run only");
  assert.match(source, /if \(dialog && !dialog\.open\) dialog\.showModal\(\);/, "opened only if not open already");
  assert.match(source, /queueMicrotask\(\(\) => \{ if \(dialog && !dialog\.isConnected\) back\?\.focus\(\); \}\);/, "focus returns only when the dialog has left the page");
  assert.ok(!/const old = document\.activeElement/.test(source), "no per-run capture of the active element");
  assert.ok(!/ref\.current\?\.close\(\)/.test(source), "no close() on a ref that React has already cleared");
});

test("#218: searching 'export' in the command palette finds DXF, IFC, Takeoff CSV/XLSX, Draft Quote PDF, Drawing PDF and BCF, and empty search shows 'No matches'", () => {
  const exportHits = filterCommands("export").map((c) => c.id);
  for (const id of ["export-dxf", "export-ifc", "export-takeoff-csv", "export-takeoff-xlsx", "export-quote-pdf", "export-drawing-pdf", "export-bcf", "pane-proof"]) {
    assert.ok(exportHits.includes(id), `expected 'export' to find ${id}, got: ${exportHits.join(", ")}`);
  }
  assert.ok(filterCommands("dxf").some((c) => c.id === "export-dxf"));
  assert.ok(filterCommands("ifc").some((c) => c.id === "export-ifc"));
  assert.ok(filterCommands("quote pdf").some((c) => c.id === "export-quote-pdf"));
  const paletteSrc = read("./CommandPalette.tsx");
  assert.match(paletteSrc, /data-testid="command-palette-empty"/);
  assert.match(paletteSrc, /No matches for/);
});

test("#36: command palette indexes Present Mode commands, starter templates, all exports, and all views", () => {
  const allIds = new Set(PALETTE_COMMANDS.map((c) => c.id));
  for (const id of [
    "present-mode",
    "present-time-morning",
    "present-time-midday",
    "present-time-golden",
    "present-time-dusk",
    "present-studio-render",
    "present-export-4k",
    "present-record-video",
    "template-picker",
    "template-house-single-3bed",
    "template-fence-colorbond",
    "export-evidence-manifest",
    "view-architect-workspace",
    "view-building-viewer",
    "view-source-model",
    "view-import-bim",
    "view-local-study",
    "view-demo-folder",
  ]) {
    assert.ok(allIds.has(id), `expected command ${id} to be indexed`);
  }
  assert.ok(filterCommands("golden").some((c) => c.id === "present-time-golden"));
  assert.ok(filterCommands("4k").some((c) => c.id === "present-export-4k"));
  assert.ok(filterCommands("studio render").some((c) => c.id === "present-studio-render"));
  assert.ok(filterCommands("record video").some((c) => c.id === "present-record-video"));
  assert.ok(filterCommands("template").some((c) => c.id === "template-picker"));
});
