// D-12 remaining (Undo of the one-time move-in of older references), browser journey. One scenario in its own browser context from the loaded demonstration design, real clicks:
//   undoMove  a reference saved in the browser before references became part of the design is copied into the design when the sheets are opened (the panel says so); Undo takes the move back (Undo names the
//             step); after a reload the reference is NOT copied in again, the design stays as Undo left it, the old record is exactly as it was, and the references section lists none.
// Headless Chromium at desktop 1280x800 and tablet 834x1112.
//
//   node undo-move.mjs [http://127.0.0.1:8127/]               green run
//   node undo-move.mjs [http://127.0.0.1:8127/] --expect-red  against the deliberate break (restored afterwards): it must fail a check
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, press, storedProject } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "undo-move.red.json" : "undo-move.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "sheetReferenceRules.ts", A + "ArchitectSheets.tsx", A + "SheetReferences.tsx", A + "editingFeedback.ts"];
const BREAK = { file: A + "sheetReferenceRules.ts", from: "  try { storage.setItem(movedReferencesKey(project.id), \"1\"); } catch { /* the move still happens; without the mark an Undo of it is copied in again at the next reload, as before */ }\n", to: "", what: "the move is not remembered (the finding)" };

const evidence = makeEvidence({ schema: "xray.d12-undo-move.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });
const flat = (s) => String(s).replace(/\s+/g, " ").trim();
const legacyKey = (id) => `xray:sheet-references:v1:${encodeURIComponent(id)}`;
const movedKey = (id) => `xray:sheet-references:moved:v1:${encodeURIComponent(id)}`;

async function openSheets(page) {
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1800);
}
const reload = async (page) => { await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2200); };
const references = (page) => page.locator("section.arch-sheet-references");

async function undoMove({ page, vp, check }) {
  // Load the demonstration, open Drawing sheets, add a second sheet (the reference needs a target).
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(3500);
  await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Add drawing sheet", exact: true }).click(); await page.waitForTimeout(900);
  const design = await storedProject(page), [first, second] = design.sheetSet.sheets;
  check("set up: the design has two sheets and no list of references of its own", design.sheetReferences === undefined && Boolean(first && second), design.sheetSet.sheets.length);
  const record = JSON.stringify({ projectId: design.id, references: [{ id: "legacy-1", label: "Old detail", fromSheetId: first.id, toSheetId: second.id, toIssueId: null, createdAt: "2026-10-01T00:00:00.000Z" }] });
  await page.evaluate(([key, bytes]) => localStorage.setItem(key, bytes), [legacyKey(design.id), record]);
  await reload(page); await openSheets(page);
  const moved = await storedProject(page);
  check("the reference saved in the browser before is copied into the design when the sheets are opened", moved.sheetReferences?.length === 1 && moved.sheetReferences[0].id === "legacy-1", moved.sheetReferences);
  check("the panel says it was moved", /1 cross-sheet reference that was saved in this browser was moved into the design\./.test(flat(await references(page).innerText())));
  // (Choosing a sheet is itself an undo step, "change design settings", because the active sheet is saved in the design: no sheet is chosen between the move and its Undo.)
  // Undo takes the move back.
  await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click(); await page.waitForTimeout(800);
  const undoButton = page.getByRole("button", { name: /^Undo:/ }), label = flat(await undoButton.innerText());
  check("Undo names the step as a change of cross-sheet references", /^Undo: change cross-sheet references/.test(label), label);
  await press(page, undoButton); await page.waitForTimeout(900);
  const undone = await storedProject(page);
  check("Undo takes the reference out of the design", undone.sheetReferences === undefined, undone.sheetReferences);
  // The page is loaded again.
  await reload(page); await openSheets(page);
  const after = await storedProject(page);
  check("after a reload the reference is not copied in again: the design stays as Undo left it", after.sheetReferences === undefined, after.sheetReferences);
  await page.getByLabel("Active drawing sheet").selectOption(first.id); await page.waitForTimeout(900);
  check("on the sheet the reference was from, A-101, the section lists none, says 'No references from this sheet yet' and says nothing was moved", (await references(page).locator("li").count()) === 0 && /No references from this sheet yet\./.test(flat(await references(page).innerText())) && !/moved into the design/.test(flat(await references(page).innerText())), flat(await references(page).innerText()).slice(0, 200));
  check("the old record is exactly as it was, and the move is remembered for this project only", (await page.evaluate((key) => localStorage.getItem(key), legacyKey(design.id))) === record && (await page.evaluate((key) => localStorage.getItem(key), movedKey(design.id))) !== null);
  await references(page).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
  await shot(page, vp.name, "01-after-undo-and-reload.png", "the Cross-sheet references section after the move was undone and the page reloaded: no reference is listed and no notice, although the old record is still in the browser");
}

async function withBreak(b, body) {
  if (!b) return body();
  const file = join(repoRoot, b.file), bytes = readFileSync(file), text = bytes.toString("utf8");
  const count = text.split(b.from).length - 1;
  if (count !== 1) throw new Error(`${b.what}: the break must match exactly once in ${b.file}, found ${count}`);
  try { writeFileSync(file, text.replace(b.from, () => b.to)); await new Promise((r) => setTimeout(r, 2500)); return await body(); }
  finally { writeFileSync(file, bytes); await new Promise((r) => setTimeout(r, 2500)); }
}

const ascii = (value) => (typeof value === "string" ? clean(value) : value === undefined ? undefined : JSON.parse(clean(JSON.stringify(value))));
const browser = await chromium.launch({ headless: true });
let failure = null;
try {
  await withBreak(red ? BREAK : null, async () => {
    for (const vp of runViewports) {
      const run = { name: `${vp.name}/undoMove${red ? ` (${BREAK.what})` : ""}`, viewport: vp, scenario: "undoMove", ...(red ? { break: BREAK.what } : {}) };
      evidence.runs.push(run);
      const errors = [];
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      const { check: record, finish: done } = checker(evidence, run);
      const check = (label, condition, detail) => record(clean(label), condition, ascii(detail));
      try { await undoMove({ page, vp, check }); } catch (e) { if (process.env.JOURNEY_DEBUG) console.log(e.stack); check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false); }
      const { total, failed } = done();
      run.browserErrors = errors.map(clean); evidence.browserErrors.push(...errors.map((e) => `${run.name}: ${clean(e)}`));
      console.log(`${red ? (failed.length ? "RED  " : "GREEN (not caught!) ") : failed.length ? "FAIL " : "ok   "}${run.name}: ${total - failed.length}/${total} checks held${errors.length ? `, ${errors.length} browser errors` : ""}`);
      for (const f of failed) console.log(`       - ${clean(f.name)}${process.env.JOURNEY_DEBUG ? " :: " + JSON.stringify(f.detail).slice(0, 400) : ""}`);
      await context.close();
    }
  });
  const failedAll = evidence.checks.filter((c) => !c.ok);
  if (red) { if (!failedAll.length) throw new Error("the break was not caught"); }
  else if (failedAll.length || evidence.browserErrors.length) throw new Error(`${failedAll.length} checks failed, ${evidence.browserErrors.length} browser errors`);
} catch (e) { failure = e; }
await browser.close();
finish(evidence, resultPath, failure);
console.log(failure ? "FAIL: " + clean(failure.message) : red ? "the break was caught" : "PASS: all checks held");
process.exitCode = failure ? 1 : 0;
