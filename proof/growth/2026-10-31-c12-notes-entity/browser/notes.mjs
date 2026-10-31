// C-12 (a) placed notes, browser journey. One scenario in its own browser context from the loaded demonstration design, real clicks, typing, keys, a file download and a file choice:
//   notes  the Notes panel of the inspector refuses an empty note and a note with no text in words and keeps what was typed; adds a two-line note at a typed place (it is selected, drawn at 2.5 mm on paper which is 125 mm
//          in the editor, listed); adds a second with a leader and a 5 mm letter height (drawn at 250 mm with a leader and an arrowhead: three line marks); refuses a height outside the range and a leader under 1 mm without
//          changing the design; updates the second (new text, leader cleared: its leader marks go) as one undo step; selects the first from the list, moves it with the Transform panel and undoes that; the DXF export
//          carries its text; Delete removes the selected note; the backup holds the remaining note and restoring it keeps it; with a third note, Select all notes and the delete preview remove several at once and one Undo
//          brings them back
// Headless Chromium at desktop 1280x800 and tablet 834x1112.
//
//   node notes.mjs [http://127.0.0.1:8127/]               green run: every check must hold
//   node notes.mjs [http://127.0.0.1:8127/] --expect-red  against each deliberate break (restored afterwards): each must fail a check
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, downloadOf, press, storedProject } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "notes.red.json" : "notes.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "noteSchema.ts", A + "notes.ts", A + "NotesSection.tsx", A + "drawing.ts", A + "selection.ts", A + "transforms.ts", A + "batchEdit.ts", A + "model.ts", A + "ArchitectInspector.tsx"];
const BREAKS = [
  { file: A + "NotesSection.tsx", from: "if (picked) run(() => changeNote(project, picked.id,", to: "if (false) run(() => changeNote(project, picked.id,", what: "Update note adds a new note instead" },
  { file: A + "NotesSection.tsx", from: "heightMm: parseNoteHeight(height) ?? null, leaderTo: leaderPoint() }", to: "heightMm: parseNoteHeight(height) ?? null, leaderTo: picked.leaderTo ?? null }", what: "clearing the leader box keeps the leader" },
  { file: A + "NotesSection.tsx", from: "if (added) onSelection?.([added.id]);", to: "", what: "an added note is not selected" },
  { file: A + "NotesSection.tsx", from: "onClick={() => onSelection?.([note.id])}", to: "onClick={() => undefined}", what: "a note in the list cannot be selected" },
  { file: A + "noteSchema.ts", from: '.refine((t) => t.trim().length > 0, "A note needs some text.")', to: '.refine(() => true, "A note needs some text.")', what: "a note with no text is accepted" },
  { file: A + "noteSchema.ts", from: ">= NOTE_MIN_LEADER_MM", to: ">= 0", what: "a leader of any length is accepted" },
  { file: A + "drawing.ts", from: 'for (const wing of leader.wings) line("dimension", leader.to, wing, note.id, 7);', to: "", what: "the arrowhead is not drawn" },
  { file: A + "drawing.ts", from: "size: noteSize(note), paperMm", to: "size: 125, paperMm", what: "the letter height is ignored when drawing" },
  { file: A + "transforms.ts", from: "for (const e of q.placedNotes ?? []) if (take(e.id)) {", to: "for (const e of q.placedNotes ?? []) if (false) {", what: "a move does not take the notes" },
  { file: A + "model.ts", from: "if (q.placedNotes) q.placedNotes = q.placedNotes.filter((e) => e.id !== id);", to: "", what: "Delete on one selected note leaves it" },
  { file: A + "batchEdit.ts", from: "if (q.placedNotes) q.placedNotes = q.placedNotes.filter((e) => !gone.has(e.id));", to: "", what: "deleting several selected objects leaves their notes" },
];

const evidence = makeEvidence({ schema: "xray.c12-notes.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });
const flat = (s) => String(s).replace(/\s+/g, " ").trim();
const without = (project) => JSON.stringify(project, (key, value) => (key === "revision" ? undefined : value));
const near = (p, x, y) => Array.isArray(p) && Math.abs(p[0] - x) < 1e-6 && Math.abs(p[1] - y) < 1e-6;
const ELL = String.fromCharCode(0x2026);

async function notes({ page, vp, check, keepFile }) {
  const plan = page.locator("svg.architect-plan"), panel = page.getByTestId("notes-panel");
  await openDesignWorkspace(page);
  await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click(); await page.waitForTimeout(800);
  await plan.waitFor();
  const start = await storedProject(page), level = start.levels[0];
  const stored = async () => (await storedProject(page)).placedNotes ?? [];
  const alertText = async () => flat(await panel.locator("[role=alert]").innerText().catch(() => ""));
  const type = async (label, text) => { const box = page.getByLabel(label, { exact: true }); await box.scrollIntoViewIfNeeded(); await box.click(); await page.keyboard.press("Control+A"); await page.keyboard.press("Delete"); if (text) await page.keyboard.type(text); await page.waitForTimeout(100); };
  const typeText = async (lines) => { const box = page.getByLabel("Note text", { exact: true }); await box.scrollIntoViewIfNeeded(); await box.click(); await page.keyboard.press("Control+A"); await page.keyboard.press("Delete"); for (const [i, line] of lines.entries()) { if (i) await page.keyboard.press("Enter"); await page.keyboard.type(line); } await page.waitForTimeout(100); };
  const submit = async (name) => { await press(page, panel.getByRole("button", { name, exact: true })); await page.waitForTimeout(800); };
  const marks = (id) => plan.evaluate((svg, wanted) => [...svg.querySelectorAll(`[data-entity-id="${wanted}"]`)].map((e) => ({ tag: e.tagName, size: e.getAttribute("font-size"), text: (e.textContent ?? "").trim() })), id);
  const undoButton = page.getByRole("button", { name: /^Undo:/ });

  // 1. The panel and its refusals.
  check("the inspector has a Notes panel, closed, that counts the notes on the level", (await panel.count()) === 1 && /^Notes . 0 on this level$/.test(flat(await panel.locator("summary").innerText())), flat(await panel.locator("summary").innerText()));
  await panel.locator("summary").scrollIntoViewIfNeeded(); await panel.locator("summary").click(); await page.waitForTimeout(300);
  await submit("Add note");
  check("Add note with nothing typed is refused in words about the place, and the design has no notes", /Give the place of the note as two numbers in millimetres/.test(await alertText()) && (await stored()).length === 0, await alertText());
  await type("Note place", "4500,-800");
  await submit("Add note");
  check("with a place but no text it is refused in words about the text, and what was typed stays in the box", /A note needs some text/.test(await alertText()) && (await page.getByLabel("Note place", { exact: true }).inputValue()) === "4500,-800" && (await stored()).length === 0, await alertText());

  // 2. A two-line note at a typed place.
  await typeText(["Fire-rated wall", "60 min"]);
  await submit("Add note");
  const one = await stored(), note1 = one[0];
  check("Add note saves one note on the level being drawn: its two lines, its place, no height and no leader, revision 1", one.length === 1 && note1.levelId === level.id && note1.text === "Fire-rated wall\n60 min" && near(note1.point, 4500, -800) && !("heightMm" in note1) && !("leaderTo" in note1) && note1.revision === 1, one);
  check("the new note is selected, and the panel now offers Update note and New note", /Selected: 1 note/.test(await page.getByTestId("selection-status").innerText()) && JSON.stringify(await panel.locator("form button").allInnerTexts()) === JSON.stringify(["Update note", "New note"]));
  check("the panel counts it and its boxes show its own values", /^Notes . 1 on this level$/.test(flat(await panel.locator("summary").innerText())) && (await page.getByLabel("Note text", { exact: true }).inputValue()) === "Fire-rated wall\n60 min" && (await page.getByLabel("Note place", { exact: true }).inputValue()) === "4500,-800" && (await page.getByLabel("Note letter height", { exact: true }).inputValue()) === "");
  const m1 = await marks(note1.id);
  check("the plan draws its two lines as text at 125 mm (2.5 mm on paper at 1:50) and no line marks", m1.filter((m) => m.tag === "text").length === 2 && m1.every((m) => m.tag === "text" && m.size === "125") && m1.map((m) => m.text).join("|") === "Fire-rated wall|60 min", m1);
  await plan.evaluate((svg) => svg.scrollIntoView({ block: "center" })); await page.waitForTimeout(400);
  await shot(page, vp.name, "01-first-note.png", "the plan after the first note, Fire-rated wall and 60 min, placed above the building's north wall in the selection colour");

  // 3. A note with a leader and a 5 mm letter height.
  await panel.getByRole("button", { name: "New note", exact: true }).scrollIntoViewIfNeeded(); await panel.getByRole("button", { name: "New note", exact: true }).click(); await page.waitForTimeout(400);
  check("New note clears the selection and the boxes", (await page.getByLabel("Note text", { exact: true }).inputValue()) === "" && (await page.getByLabel("Note place", { exact: true }).inputValue()) === "" && (await panel.getByRole("button", { name: "Add note", exact: true }).count()) === 1);
  await typeText(["Bin store"]); await type("Note place", "1000,7000"); await type("Note leader end", "1000,6200"); await type("Note letter height", "5");
  await submit("Add note");
  const two = await stored(), note2 = two.find((n) => n.text === "Bin store");
  check("the second note is saved with its leader end and its 5 mm height", two.length === 2 && note2 && near(note2.point, 1000, 7000) && near(note2.leaderTo, 1000, 6200) && note2.heightMm === 5, two);
  const m2 = await marks(note2.id);
  check("the plan draws it at 250 mm (5 mm on paper at 1:50) with the leader and the two wings of an arrowhead: three line marks", m2.filter((m) => m.tag === "text").length === 1 && m2.find((m) => m.tag === "text").size === "250" && m2.filter((m) => m.tag !== "text").length === 3, m2);
  await plan.evaluate((svg) => svg.scrollIntoView({ block: "center" })); await page.waitForTimeout(400);
  await shot(page, vp.name, "02-second-note-with-leader.png", "the plan with both notes: the second, Bin store at 5 mm, below the south wall with a leader running up to the wall and an arrowhead");

  // 4. Refusals when changing a note: nothing changes and what was typed stays.
  const before = await storedProject(page);
  await type("Note letter height", "30");
  await submit("Update note");
  check("a letter height of 30 mm is refused in words, the design is unchanged and 30 stays in the box", /from 1.5 to 25 mm/.test(await alertText()) && without(await storedProject(page)) === without(before) && (await page.getByLabel("Note letter height", { exact: true }).inputValue()) === "30", await alertText());
  await type("Note letter height", "5"); await type("Note leader end", "1000,6999.8");
  await submit("Update note");
  check("a leader of under 1 mm is refused in words, and the design is unchanged", /leader must be at least 1 mm/.test(await alertText()) && without(await storedProject(page)) === without(before), await alertText());

  // 5. Update: new text, no leader. One undo step.
  await type("Note leader end", "");
  await typeText(["Bin store, covered"]);
  await submit("Update note");
  const updated = (await stored()).find((n) => n.id === note2.id);
  check("Update note changes the text and removes the leader (the box was cleared): the same note, revision 2, no other note touched", updated && updated.text === "Bin store, covered" && !("leaderTo" in updated) && updated.revision === 2 && (await stored()).length === 2 && without((await stored()).find((n) => n.id === note1.id)) === without(note1), updated);
  const m3 = await marks(note2.id);
  check("its leader and arrowhead are gone from the plan, and its text reads Bin store, covered", m3.filter((m) => m.tag !== "text").length === 0 && m3.map((m) => m.text).join("") === "Bin store, covered", m3);
  check("Undo names the change", /^Undo: /.test((await undoButton.getAttribute("aria-label")) ?? ""), String(await undoButton.getAttribute("aria-label")));
  await undoButton.click(); await page.waitForTimeout(800);
  const undone = (await stored()).find((n) => n.id === note2.id);
  check("one Undo gives the note back as it was: its text, its leader and its height (its revision number is 3: revisions only count up, as for every object)", undone && undone.text === "Bin store" && near(undone.leaderTo, 1000, 6200) && undone.heightMm === 5 && undone.revision === 3, undone);

  // 6. Select the first from the list and move it with the Transform panel.
  await press(page, panel.getByRole("button", { name: "Select note Fire-rated wall", exact: true })); await page.waitForTimeout(500);
  check("a note in the list is selected by its button, and the panel shows its values", /Selected: 1 note/.test(await page.getByTestId("selection-status").innerText()) && (await page.getByLabel("Note place", { exact: true }).inputValue()) === "4500,-800");
  const summary = page.locator("details.arch-transform > summary");
  await summary.scrollIntoViewIfNeeded(); if ((await page.locator("details.arch-transform").getAttribute("open")) === null) { await summary.click(); await page.waitForTimeout(300); }
  const moveBox = page.getByLabel("Move by", { exact: true }); await moveBox.scrollIntoViewIfNeeded(); await moveBox.click(); await page.keyboard.press("Control+A"); await page.keyboard.type("500,250");
  await press(page, page.getByRole("button", { name: "Move" + ELL, exact: true })); await page.waitForTimeout(500);
  const preview = page.getByTestId("affected-items-preview");
  check("the Transform panel's preview lists the note by its name and says nothing has changed yet", /Note Fire-rated wall/.test(await preview.innerText()) && /Nothing has changed yet/.test(await preview.innerText()) && near((await stored()).find((n) => n.id === note1.id).point, 4500, -800), flat(await preview.innerText()).slice(0, 200));
  await preview.getByRole("button", { name: "Move", exact: true }).click(); await page.waitForTimeout(800);
  check("Move puts the note 500 mm along X and 250 mm along Y", near((await stored()).find((n) => n.id === note1.id).point, 5000, -550), (await stored()).find((n) => n.id === note1.id).point);
  await undoButton.click(); await page.waitForTimeout(800);
  check("one Undo puts it back", near((await stored()).find((n) => n.id === note1.id).point, 4500, -800));

  // 7. The DXF export carries the text.
  const dxf = await downloadOf(page, page.getByRole("button", { name: "Export DXF", exact: true }).first());
  keepFile("architect-design.dxf", readFileSync(dxf.path), "the DXF export with two notes");
  check("the DXF export holds both notes' text", /Fire-rated wall/.test(dxf.text) && /60 min/.test(dxf.text) && /Bin store/.test(dxf.text));

  // 8. Delete, backup, restore.
  await press(page, panel.getByRole("button", { name: "Select note Fire-rated wall", exact: true })); await page.waitForTimeout(400);
  await plan.evaluate((svg) => svg.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
  await page.keyboard.press("Delete"); await page.waitForTimeout(800);
  const left = await stored();
  check("Delete removes the selected note and only that one", left.length === 1 && left[0].id === note2.id, left.map((n) => n.text));
  check("the panel counts one note on the level", /^Notes . 1 on this level$/.test(flat(await panel.locator("summary").innerText())));
  const file = await downloadOf(page, page.getByRole("button", { name: "Backup", exact: true }));
  keepFile("architect-design-backup.json", readFileSync(file.path), "the design backup with one note");
  const backup = JSON.parse(file.text);
  check("the backup holds the remaining note", (backup.placedNotes ?? []).length === 1 && backup.placedNotes[0].text === "Bin store" && near(backup.placedNotes[0].leaderTo, 1000, 6200), backup.placedNotes);
  const chooser = page.waitForEvent("filechooser");
  await press(page, page.getByRole("button", { name: "Restore", exact: true }));
  await (await chooser).setFiles(file.path);
  const dialog = page.getByRole("dialog", { name: "Review design change" });
  await dialog.waitFor({ state: "visible" });
  await press(page, dialog.getByRole("button", { name: "Confirm design change", exact: true })); await page.waitForTimeout(1500);
  const restored = await stored();
  check("restoring the backup keeps the note with its leader", restored.length === 1 && restored[0].text === "Bin store" && near(restored[0].leaderTo, 1000, 6200), restored);

  // 9. Several notes at once.
  await panel.locator("summary").scrollIntoViewIfNeeded(); if ((await panel.getAttribute("open")) === null) await panel.locator("summary").click();
  await typeText(["Third note"]); await type("Note place", "2000,2000");
  await submit("Add note");
  check("a third note is added", (await stored()).length === 2 && (await stored()).some((n) => n.text === "Third note"), (await stored()).map((n) => n.text));
  const kinds = page.locator("details.arch-select-kinds");
  await kinds.locator("summary").scrollIntoViewIfNeeded(); if ((await kinds.getAttribute("open")) === null) await kinds.locator("summary").click();
  await press(page, page.getByRole("button", { name: "Select all notes (2)", exact: true })); await page.waitForTimeout(500);
  check("Select all of a kind offers the notes and takes both", /Selected: 2 notes/.test(await page.getByTestId("selection-status").innerText()));
  const both = await storedProject(page);
  await press(page, page.getByRole("button", { name: /^Delete 2 selected/ })); await page.waitForTimeout(500);
  const several = page.getByTestId("affected-items-preview");
  check("the delete preview lists both notes by name as removed and changes nothing", (await several.getAttribute("data-count")) === "2" && /Note Bin store/.test(await several.innerText()) && /Note Third note/.test(await several.innerText()) && (await several.locator("li").allInnerTexts()).every((x) => /removed/.test(x)) && without(await storedProject(page)) === without(both), flat(await several.innerText()).slice(0, 200));
  await several.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
  await shot(page, vp.name, "03-delete-two-notes-preview.png", "the delete preview for the two selected notes: both listed by name as removed, with Delete and Cancel; nothing has changed yet");
  await several.getByRole("button", { name: "Delete", exact: true }).click(); await page.waitForTimeout(800);
  check("Delete removes both notes", (await stored()).length === 0, await stored());
  await undoButton.click(); await page.waitForTimeout(800);
  check("one Undo brings both back", (await stored()).length === 2 && (await stored()).some((n) => n.text === "Third note") && (await stored()).some((n) => n.text === "Bin store"), (await stored()).map((n) => n.text));
}

async function withBreak(b, body) {
  if (!b) return body();
  const file = join(repoRoot, b.file), bytes = readFileSync(file), text = bytes.toString("utf8");
  const count = text.split(b.from).length - 1;
  if (count !== 1) throw new Error(`${b.what}: the break must match exactly once in ${b.file}, found ${count}`);
  try { writeFileSync(file, text.replace(b.from, () => b.to)); await new Promise((r) => setTimeout(r, 2500)); return await body(); }
  finally { writeFileSync(file, bytes); await new Promise((r) => setTimeout(r, 2500)); }
}
const keep = (vp, name, bytes, what) => {
  const relative = (red ? "runs-red/" : "runs/") + vp.name + "/" + name, path = join(packageDir, relative);
  mkdirSync(join(path, ".."), { recursive: true }); writeFileSync(path, bytes);
  evidence.exports.push({ file: relative, bytes: bytes.length, what });
};
const ascii = (value) => (typeof value === "string" ? clean(value) : value === undefined ? undefined : JSON.parse(clean(JSON.stringify(value))));
const cases = red ? BREAKS.map((b) => ({ b })) : [{ b: null }];
const browser = await chromium.launch({ headless: true });
let failure = null;
try {
  for (const { b } of cases) {
    await withBreak(b, async () => {
      for (const vp of runViewports) {
        const run = { name: `${vp.name}/notes${b ? ` (${b.what})` : ""}`, viewport: vp, scenario: "notes", ...(b ? { break: b.what } : {}) };
        evidence.runs.push(run);
        const errors = [];
        const { context, page } = await boot(browser, vp, baseUrl, errors);
        const { check: record, finish: done } = checker(evidence, run);
        const check = (label, condition, detail) => record(clean(label), condition, ascii(detail));
        try { await notes({ page, vp, check, keepFile: (file, bytes, what) => keep(vp, file, bytes, what) }); } catch (e) { if (process.env.JOURNEY_DEBUG) console.log(e.stack); check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false); }
        const { total, failed } = done();
        run.browserErrors = errors.map(clean); evidence.browserErrors.push(...errors.map((e) => `${run.name}: ${clean(e)}`));
        console.log(`${red ? (failed.length ? "RED  " : "GREEN (not caught!) ") : failed.length ? "FAIL " : "ok   "}${run.name}: ${total - failed.length}/${total} checks held${errors.length ? `, ${errors.length} browser errors` : ""}`);
        for (const f of failed) console.log(`       - ${clean(f.name)}${process.env.JOURNEY_DEBUG ? " :: " + String(JSON.stringify(f.detail) ?? "").slice(0, 400) : ""}`);
        await context.close();
      }
    });
  }
  const failedAll = evidence.checks.filter((c) => !c.ok);
  if (red) { if (!cases.every(({ b }) => evidence.checks.some((c) => c.run.includes(`(${b.what})`) && !c.ok))) throw new Error("a break was not caught"); }
  else if (failedAll.length || evidence.browserErrors.length) throw new Error(`${failedAll.length} checks failed, ${evidence.browserErrors.length} browser errors`);
} catch (e) { failure = e; }
await browser.close();
finish(evidence, resultPath, failure);
console.log(failure ? "FAIL: " + clean(failure.message) : red ? "every break was caught" : "PASS: all checks held");
process.exitCode = failure ? 1 : 0;
