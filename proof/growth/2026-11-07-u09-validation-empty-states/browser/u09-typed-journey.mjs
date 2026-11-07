// U-09 "Useful validation and empty states" - "User can recover from invalid input without losing edits." (wk-b12, 2026-11-07)
// A typed-content journey across the main forms the 2026-10-22 and 2026-10-27 packages did not walk (or that moved since): a refused number, an empty required field, an empty list and
// a refused import. Headless Chromium, a fresh browser context (empty storage) per size, desktop 1280x800 and tablet 834x1112, real keystrokes and clicks, the real file chooser.
// After EVERY refusal the harness checks four things: (1) the app says something in words (not a schema or exception text), (2) that sentence names the entry or says what to do,
// (3) every typed value is still in its box, (4) correcting the one bad value lets the work go on, with the expected result computed from what was typed.
// Storage is measured with the Z-09 / I-13 technique (storage-lib.mjs, verbatim copy of 2026-11-06-i13-i14/browser/lib.mjs): SHA-256 of every record, so "a refusal wrote nothing" is
// measured and not assumed.
//   node u09-typed-journey.mjs <base url> [--viewport=desktop|tablet] [--expect-red=<break>]
// Statuses: check = an assertion that must hold (a red run must fail exactly the predicted ones); GAP = a deficiency this journey RECORDS and does not fix (never a pass).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { bootPage, clean, finish, makeEvidence, selectedViewports, sha, shotWriter, viewportFilter } from "../../2026-10-27-lifecycle-lib/lib.mjs";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";
import { snapshotStorage } from "./storage-lib.mjs";

const args = process.argv.slice(2);
const baseUrl = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8128/";
const redArg = (args.find((a) => a.startsWith("--expect-red=")) ?? "").slice(13);
const red = redArg !== "";
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const vpSuffix = viewportFilter() ? "-" + viewportFilter() : "";
const resultPath = join(import.meta.dirname, `u09-typed-journey${red ? "-red-" + redArg : ""}${vpSuffix}.json`);
const work = join(repoRoot, "node_modules", ".cache", "w-tmp", "u09-typed"); mkdirSync(work, { recursive: true });

// ---- PREDICTIONS for the expected-red runs: written before any red run (committed first, see README)
const BREAKS = {
  // The first three predictions (committed in f7574511f) were ALL MISSED: each break was on a line the typed entry does not take, and one named a check that does not exist. The three first
  // attempts are kept in the package as ...-FIRST-ATTEMPT-prediction-missed.json. What they taught: a pack size of 0 is refused inside the Add item form (the store is never asked, so
  // `accepted === false` is only reached for a store refusal such as a duplicate name); "abc" as a quantity is refused by typedRateProblem, not by the first parse; a text file named .csv
  // is refused by the row check (`rows.errors`), not by `parseError`. The breaks below are on the paths the entries actually take; their predictions were written after that and before the re-run.
  "refused-add-clears-the-form": { file: "src/studio/TakeoffItemsView.tsx", from: "    if (accepted === false) return;\n", to: "",
    why: "the Add item form clears even when the store refused the item (the defect the 2026-10-22 U-09 fix closed)", red: ["takeoff-duplicate-name-refused-keeps-name"] },
  "typed-rate-refusal-clears-quantity": { file: "src/studio/pricing/TypedRateForm.tsx", from: "if (found) { setProblem(found); return; }", to: "if (found) { setProblem(found); change({ quantity: \"\" }); return; }",
    // SECOND MISS (kept as u09-typed-journey-red-typed-rate-refusal-clears-quantity-SECOND-ATTEMPT-prediction-missed.json): the corrected prediction above named one check; the run failed five per size.
    // The form clears its own sentence whenever the draft changes (useEffect on [description, quantity, ...] calls setProblem("")), so a break that wipes the quantity also removes the sentence,
    // and the wiped quantity then carries into every later step (reload, negative rate, corrected entry). The list below was written AFTER that run, from reading that effect; it is therefore a
    // description of what the run showed, not a blind prediction. The blind one for this form is the next entry, "typed-rate-refusal-silent".
    why: "a refused typed-rate line wipes the quantity that was typed", red: ["typed-rate-bad-quantity-says-what-to-do", "typed-rate-bad-quantity-keeps-everything", "typed-rate-half-typed-line-survives-a-reload", "typed-rate-negative-rate-names-the-rate", "typed-rate-corrected-entry-adds-the-line-with-the-computed-amount"] },
  "typed-rate-refusal-silent": { file: "src/studio/pricing/TypedRateForm.tsx", from: "if (found) { setProblem(found); return; }", to: "if (found) { return; }",
    why: "a typed-rate line refused by typedRateProblem is refused without a word (the all-empty form, the quantity abc and the rate -5 all take this path)", red: ["typed-rate-all-empty-says-what-is-missing", "typed-rate-bad-quantity-says-what-to-do", "typed-rate-negative-rate-names-the-rate"] },
  "price-import-refusal-silent": { file: "src/studio/pricing/PriceBookPanel.tsx", from: '{!!rows?.errors.length && <div className="price-notice" role="alert"><strong>Import blocked', to: '{false && !!rows?.errors.length && <div className="price-notice" role="alert"><strong>Import blocked',
    why: "a price sheet whose rows are refused is refused without a word", red: ["price-import-columns-says-why", "price-import-text-says-why"] },
};
const brk = red ? BREAKS[redArg] : null;
if (red && !brk) { console.error("unknown break; one of " + Object.keys(BREAKS).join(", ")); process.exit(2); }
const original = brk ? { path: join(repoRoot, brk.file), bytes: readFileSync(join(repoRoot, brk.file)), blob: execFileSync("git", ["hash-object", brk.file], { cwd: repoRoot, encoding: "utf8" }).trim() } : null;
if (brk) {
  const text = original.bytes.toString("utf8");
  if (text.split(brk.from).length !== 2) { console.error("the line to break must occur exactly once in " + brk.file); process.exit(2); }
  writeFileSync(original.path, text.replace(brk.from, () => brk.to));
}

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic U-09 source</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>';
// Synthetic price sheet: five rates (the expected "valid rates" count is computed from this text), and two files that are not price sheets.
const CSV_ROWS = [["P-1", "Galvanised post 65 mm", "ea", "42.50"], ["P-2", "Rail 3 m", "ea", "18.20"], ["P-3", "Concrete bag 20 kg", "ea", "9.90"], ["P-4", "Panel 1.8 m", "ea", "61.00"], ["P-5", "Gate latch", "ea", "27.75"]];
const GOOD_CSV = join(work, "u09-rates.csv"); writeFileSync(GOOD_CSV, "Code,Description,Unit,Rate\n" + CSV_ROWS.map((r) => r.join(",")).join("\n") + "\n");
const TEXT_CSV = join(work, "shopping-list.csv"); writeFileSync(TEXT_CSV, "milk, bread, eggs\nthis is not a price sheet\n");
const WRONG_COLS = join(work, "wrong-columns.csv"); writeFileSync(WRONG_COLS, "Name,Colour,Size\nfence,green,large\n");
const RAW = /Invalid input|expected (number|string)|received|ZodError|\[object |Unexpected (token|end)|is not valid JSON|QuotaExceeded|setItem|Cannot read properties|TypeError|undefined|NaN|\bat .*:\d+:\d+|pattern \/|regex|JSON/i;

const evidence = makeEvidence({ schema: "xray.u09.typed-journey/v1", baseUrl, mode: red ? "red:" + redArg : "green", repoRoot,
  sourcePaths: ["src/studio/TakeoffItemsView.tsx", "src/studio/TakeoffItemsPanel.tsx", "src/studio/pricing/TypedRateForm.tsx", "src/studio/pricing/PriceBookPanel.tsx", "src/studio/pricing/ScenariosSection.tsx", "src/studio/ProjectDetails.tsx", "src/studio/ProjectBackups.tsx", "src/studio/CalibrationPanel.tsx"] });
evidence.break = redArg || null; evidence.breakWhy = brk?.why ?? null; evidence.predictedRed = brk?.red ?? [];
evidence.fixtures = { goodCsv: { rates: CSV_ROWS.length, sha256: sha(readFileSync(GOOD_CSV)) }, textCsv: { sha256: sha(readFileSync(TEXT_CSV)) }, wrongColumns: { sha256: sha(readFileSync(WRONG_COLS)) }, svg: { sha256: sha(Buffer.from(SVG)) } };
const shotReal = shotWriter({ packageDir, evidence, red: false });
const shot = async (...a) => { if (!red) await shotReal(...a); };

const squash = (t) => clean(t).replace(/\s+/g, " ").trim();
const MAIN = (page, name) => page.getByRole("button", { name, exact: true }).first();
const tab = async (page, name) => { await MAIN(page, name).click(); await page.waitForTimeout(1000); };
const bodyText = async (page) => squash(await page.evaluate(() => document.body.innerText));
const DIALOGS = 'dialog[open], [role="dialog"]';
async function closeDialogs(page) {
  for (let i = 0; i < 6; i++) {
    const open = page.locator(DIALOGS);
    if (!(await open.count())) return;
    const closer = open.last().getByRole("button", { name: /^Close/ }).first();
    if (await closer.count()) await closer.click().catch(() => {}); else await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
  }
}
/** Real keystrokes: click the box, select what is in it, type over it (or delete it). */
async function typeInto(page, locator, text) {
  await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.keyboard.press("Control+A");
  if (text === "") await page.keyboard.press("Delete"); else await page.keyboard.type(text, { delay: 6 });
}
const val = (locator) => locator.inputValue();
/** The words the app put beside a form: alerts, statuses and anything a box points at with aria-describedby, limited to `scope` when given. */
const wordsIn = (scope) => scope.evaluate((root) => {
  const out = new Set();
  for (const el of root.querySelectorAll('[role="alert"],[role="status"],[data-typed-rate-problem],.field-error,.calibration-field-error,[id$="problems"]')) { const t = (el.textContent || "").trim().replace(/\s+/g, " "); if (t) out.add(t); }
  for (const el of root.querySelectorAll("[aria-describedby]")) for (const id of el.getAttribute("aria-describedby").split(" ")) { const d = document.getElementById(id); const t = (d?.textContent || "").trim().replace(/\s+/g, " "); if (t) out.add(t); }
  return [...out];
});
const storageDiff = (a, b) => {
  const d = { added: [], removed: [], changed: [] };
  for (const part of ["idb", "ls"]) {
    const x = a[part], y = b[part], skip = (k) => part === "ls" && /^(xray:(last-pane|top-row):v\d+:|xray\.(model-section|model-visibility)\/v\d+:|xray\.rail-layout\.v\d+$|xray:assistant-(panel|rail):v\d+$|loglevel$)/.test(k);
    for (const k of Object.keys(y)) { if (skip(k)) continue; if (!(k in x)) d.added.push(part + ":" + k); else if (x[k] !== y[k]) d.changed.push(part + ":" + k); }
    for (const k of Object.keys(x)) { if (skip(k)) continue; if (!(k in y)) d.removed.push(part + ":" + k); }
  }
  d.same = !d.added.length && !d.removed.length && !d.changed.length;
  return d;
};
const snap = async (page) => { await page.waitForTimeout(900); return snapshotStorage(page); };
const lsKeysDiff = (d) => [...d.added, ...d.removed, ...d.changed].map((k) => k.replace(/job-[0-9a-f-]+/g, "<project>"));

let browser = null;
try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  for (const vp of selectedViewports()) {
    const errors = [];
    const { context, page } = await bootPage(browser, vp, baseUrl, errors);
    page.setDefaultTimeout(20000);
    const run = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks: [], gaps: [], observed: [] };
    evidence.runs.push(run);
    const size = vp.name.split("-")[0];
    const check = (id, pass, detail = {}) => { run.checks.push({ id, pass: Boolean(pass), ...detail }); console.log(`[${size}] ${pass ? "ok   " : "FAIL "}${id}${pass ? "" : " " + JSON.stringify(detail).slice(0, 300)}`); };
    const gap = (id, expected, observed) => { run.gaps.push({ id, status: "GAP", expected, observed }); console.log(`[${size}] GAP  ${id}`); };
    const observe = (id, value) => { run.observed.push({ id, value }); console.log(`[${size}] obs  ${id} = ${JSON.stringify(value).slice(0, 220)}`); };
    const attempt = async (id, fn) => { try { await fn(); } catch (e) { check(id + "-step-error", false, { error: squash(String(e.message ?? e)).slice(0, 300) }); } };

    // ===================================================================== 1. empty states, nothing loaded
    await attempt("empty", async () => {
      const EXPECT = {
        Drawings: "Choose a plan to view its sheets, set the scale and start measuring.",
        Takeoff: "Import a PDF, DXF or SVG plan to view its source here.",
        Visualise: "Select a saved plan or import your drawing into this project.",
        Estimate: "Type a quantity and your own rate above",
        Checks: "No drawing yet, so the drawing checks do not apply.",
      };
      const said = {};
      for (const [t, phrase] of Object.entries(EXPECT)) { await tab(page, t); const body = await bodyText(page); said[t] = body.includes(phrase); if (t === "Takeoff") await shot(page, vp.name, "01-empty-takeoff.png", "Takeoff with nothing loaded"); }
      check("empty-screens-say-what-to-do-next", Object.values(said).every(Boolean), { said, expected: EXPECT });
      await tab(page, "Design");
      const design = await bodyText(page);
      // The first version of this check searched the whole page text for "Draw ... wall" and matched the tool buttons ("Drawing studio ... Wall"), so it never fired (a false pass found on the
      // second look at capture 02). It now reads only sentences: paragraph, status and note text inside the Design screen that START with an instruction verb and end in a full stop.
      // (Second correction: the first sentence-only version still matched "Add a wall, opening, slab or roof to begin the alteration schedule." inside a COLLAPSED alteration schedule panel, which no one
      // sees; only visible text counts. See browser/probe/design-sentences.mjs.)
      const sentences = await page.evaluate(() => [...document.querySelectorAll("p, [role=status], .arch-note, .arch-hint, .empty-state")].filter((e) => (e.checkVisibility ? e.checkVisibility() : e.offsetParent !== null)).map((e) => (e.textContent || "").trim().replace(/\s+/g, " ")).filter((t) => t.length > 12));
      const firstStep = sentences.filter((t) => /^(Draw|Add|Import|Start|Click|Choose|Pick|Press|Begin|Trace)\b[^.]{3,}\./.test(t));
      if (!firstStep.length) gap("empty-design-has-no-first-step-sentence", "with nothing drawn the Design screen says what to do first", { sentencesRead: sentences.slice(0, 6), header: design.match(/Design: [^]{0,80}?levels/)?.[0] ?? null, note: "it opens an empty editor with its tools and no instruction sentence; the Drawings screen points to it (No plan file? Draw it yourself in Design.)" });
      await shot(page, vp.name, "02-empty-design.png", "Design with nothing drawn: an empty editor, no first-step sentence");
      await tab(page, "Checks");
      const go = page.getByRole("button", { name: "Go to Drawings to open one" });
      check("empty-checks-button-goes-to-drawings", (await go.count()) === 1 && (await go.click().then(() => true)) && (await page.waitForTimeout(900), (await bodyText(page)).includes("Choose a plan to view its sheets")), {});
    });

    // ===================================================================== 2. empty lists in the project library and backups
    await attempt("lists", async () => {
      await closeDialogs(page);
      await MAIN(page, "Project").click(); await page.waitForTimeout(600);
      await page.getByRole("dialog").getByRole("button", { name: "Project library", exact: true }).first().click(); await page.waitForSelector(".project-library"); await page.waitForTimeout(800);
      await page.getByRole("button", { name: "Archived", exact: true }).last().click(); await page.waitForTimeout(600);
      const archived = squash(await page.locator(".project-library").innerText());
      await page.getByRole("button", { name: "Recycle bin", exact: true }).last().click(); await page.waitForTimeout(600);
      const bin = squash(await page.locator(".project-library").innerText());
      check("empty-library-lists-say-so", archived.includes("No archived projects.") && bin.includes("The recycle bin is empty."), { archived: archived.includes("No archived projects."), bin: bin.includes("The recycle bin is empty.") });
      await shot(page, vp.name, "03-empty-recycle-bin.png", "the empty Recycle bin says so");
      await closeDialogs(page);
      await MAIN(page, "Project").click(); await page.waitForTimeout(600);
      await page.locator("button.backup-trigger").first().click(); await page.getByText("Keep a named copy of this project").waitFor();
      const backups = squash(await page.locator("dialog[open]").last().innerText());
      check("empty-backup-list-says-so-and-what-to-do", /No active backups yet\. Save the current/i.test(backups), { sentence: (backups.match(/No active backups yet[^.]*\.[^.]*\./) ?? [null])[0] });
      // project backup name: empty required field
      const name = page.getByLabel("Backup name", { exact: true }), save = page.getByRole("button", { name: "Save project backup" });
      await typeInto(page, name, "");
      const disabled = await save.isDisabled();
      const reasonNear = squash(await name.evaluate((e) => e.closest("div,section,form")?.innerText ?? "")).slice(0, 200);
      check("backup-empty-name-cannot-be-saved", disabled, {});
      if (disabled && !/name|required|type|enter/i.test(reasonNear.replace("Backup name", "").replace("Save project backup", ""))) gap("backup-empty-name-gives-no-reason", "a disabled Save says why (needs a name)", { reasonNearButton: reasonNear });
      await typeInto(page, name, "Typed backup 1");
      check("backup-typed-name-enables-save-and-is-kept", !(await save.isDisabled()) && (await val(name)) === "Typed backup 1", {});
      await closeDialogs(page);
    });

    // ===================================================================== 3. project name: empty required field and a name that is too long
    await attempt("project-name", async () => {
      await closeDialogs(page);
      await page.locator(".project-name").click();
      const input = page.getByLabel("Project name", { exact: true }), save = page.getByRole("button", { name: "Save project name" });
      await typeInto(page, input, "");
      const dlg = page.locator(DIALOGS).last();
      check("project-name-empty-cannot-be-saved", await save.isDisabled(), {});
      const near = squash(await dlg.innerText());
      if (!/(name|required|type|enter)[^.]{0,40}(needed|required|to save|first)|must have a name|cannot be empty|Type a name/i.test(near.replace("Project name", "").replace("Save project name", ""))) gap("project-name-empty-gives-no-reason", "a disabled Save project name says why", { dialogText: near.slice(0, 220) });
      await typeInto(page, input, "x".repeat(250));
      const kept = (await val(input)).length;
      check("project-name-long-entry-is-limited-not-lost", kept === 200 && (await val(input)) === "x".repeat(200), { typed: 250, kept });
      await typeInto(page, input, "Typed project U-09");
      await save.click(); await page.waitForTimeout(900);
      const header = squash(await page.locator(".project-name").first().innerText());
      check("project-name-corrected-entry-is-saved", header.includes("Typed project U-09"), { header });
      await closeDialogs(page);
    });

    // ===================================================================== 4. Takeoff: a drawing is open; the Add item form
    await attempt("takeoff-items", async () => {
      await tab(page, "Drawings");
      await openSyntheticDrawing(page, "u09-typed-source.svg", SVG); await page.waitForTimeout(1200);
      await tab(page, "Takeoff");
      const name = page.getByPlaceholder("e.g. Boundary fence"), pack = page.getByPlaceholder("e.g. 6 m length, 10 m2 pack"), add = page.getByRole("button", { name: "Add item" });
      const form = page.locator(".takeoff-item-form").first();
      await typeInto(page, name, ""); await typeInto(page, pack, "6");
      check("takeoff-empty-name-cannot-be-added", await add.isDisabled(), {});
      const reason = squash(await form.innerText().catch(() => ""));
      if (!/name/i.test(reason.replace("Item name", "")) ) gap("takeoff-empty-name-gives-no-reason", "a disabled Add item says why (needs an item name)", { formText: reason.slice(0, 200) });
      await typeInto(page, name, "Keep this item name"); await typeInto(page, pack, "0");
      const before = await snap(page);
      await add.click(); await page.waitForTimeout(600);
      const said = await wordsIn(form);
      const refusal = said.find((t) => /length|pack|above zero|greater/i.test(t));
      const after = await snap(page), d = storageDiff(before, after);
      check("takeoff-refused-add-says-what-to-do", Boolean(refusal) && !RAW.test(refusal), { said });
      check("takeoff-refused-add-keeps-name", (await val(name)) === "Keep this item name" && (await val(pack)) === "0", { name: await val(name), pack: await val(pack) });
      check("takeoff-refused-add-wrote-nothing", d.same, { diff: lsKeysDiff(d) });
      await shot(page, vp.name, "04-takeoff-refused-add.png", "Add item refused (pack size 0): the sentence, name and pack kept", ".takeoff-item-form");
      await typeInto(page, pack, "6"); await add.click(); await page.waitForTimeout(700);
      const listed = (await bodyText(page)).includes("Keep this item name");
      check("takeoff-corrected-entry-is-added-and-form-clears", listed && (await val(name)) === "", { listed, nameAfter: await val(name) });
      // the STORE refuses a second item with the same name: the form must keep what was typed (this is the path `accepted === false` guards)
      await typeInto(page, name, "Keep this item name"); await typeInto(page, pack, "6");
      const beforeDup = await snap(page);
      await add.click(); await page.waitForTimeout(600);
      const dupSaid = await wordsIn(page.locator("body")), afterDup = await snap(page);
      check("takeoff-duplicate-name-refusal-names-the-item", dupSaid.some((t) => /already an item called "Keep this item name"/.test(t)) && !RAW.test(dupSaid.join(" ")), { said: dupSaid.filter((t) => /item/i.test(t)).slice(0, 3) });
      check("takeoff-duplicate-name-refused-keeps-name", (await val(name)) === "Keep this item name" && (await val(pack)) === "6", { name: await val(name), pack: await val(pack) });
      check("takeoff-duplicate-name-refusal-wrote-nothing", storageDiff(beforeDup, afterDup).same, { diff: lsKeysDiff(storageDiff(beforeDup, afterDup)) });
      await typeInto(page, name, "Second distinct item"); await add.click(); await page.waitForTimeout(600);
      check("takeoff-corrected-duplicate-is-added", (await bodyText(page)).includes("Second distinct item") && (await val(name)) === "", { nameAfter: await val(name) });
      // waste percent: the number box has min 0 / max 100
      const waste = page.getByLabel("Waste %", { exact: true });
      await typeInto(page, name, "Waste probe"); await typeInto(page, waste, "150");
      await add.click(); await page.waitForTimeout(600);
      const nativeNote = await waste.evaluate((e) => e.validationMessage);
      const appWords = (await wordsIn(page.locator("body"))).filter((t) => /waste|percent|100/i.test(t));
      const added150 = (await bodyText(page)).includes("Waste probe");
      observe("takeoff-waste-150", { browserOwnMessage: nativeNote, appWords, itemAdded: added150, wasteKept: await val(waste), nameKept: await val(name),
        note: "the box is a number field with max 100 inside a form, so the browser itself blocks the submit and draws its own bubble with this message; a headless capture draws no bubble, so what the person sees is read from the field's validationMessage, not from a capture" });
      check("takeoff-waste-150-is-stopped-and-everything-typed-is-kept", !added150 && /100/.test(nativeNote) && (await val(waste)) === "150" && (await val(name)) === "Waste probe", { itemAdded: added150, browserOwnMessage: nativeNote });
      await typeInto(page, waste, "5");
    });

    // ===================================================================== 5. Estimate: the typed-rate form
    await attempt("typed-rate", async () => {
      await tab(page, "Estimate");
      const form = page.locator('form[aria-label="Price a line with your own rate"]').first();
      await form.scrollIntoViewIfNeeded();
      const what = form.getByLabel("What is it", { exact: true }), qty = form.getByLabel("Quantity", { exact: true }), unit = form.getByLabel("Unit", { exact: true }), rate = form.getByLabel(/^Your rate for one unit/), add = form.getByRole("button", { name: "Add priced line" });
      await add.click(); await page.waitForTimeout(500);
      const emptySaid = await wordsIn(form);
      check("typed-rate-all-empty-says-what-is-missing", emptySaid.length > 0 && !RAW.test(emptySaid.join(" ")), { said: emptySaid });
      await typeInto(page, what, "Posts"); await typeInto(page, qty, "abc"); await typeInto(page, unit, "m"); await typeInto(page, rate, "85");
      const before = await snap(page);
      await add.click(); await page.waitForTimeout(500);
      const said = await wordsIn(form), after = await snap(page);
      check("typed-rate-bad-quantity-says-what-to-do", said.length > 0 && !RAW.test(said.join(" ")) && /quantity|abc/i.test(said.join(" ")), { said });
      check("typed-rate-bad-quantity-keeps-everything", (await val(what)) === "Posts" && (await val(qty)) === "abc" && (await val(unit)) === "m" && (await val(rate)) === "85", { what: await val(what), qty: await val(qty), unit: await val(unit), rate: await val(rate) });
      check("typed-rate-bad-quantity-wrote-nothing-to-the-worksheet", !storageDiff(before, after).changed.some((k) => /price-books/.test(k)) && !storageDiff(before, after).added.some((k) => /price-books/.test(k)), { diff: lsKeysDiff(storageDiff(before, after)) });
      await shot(page, vp.name, "05-typed-rate-bad-quantity.png", "typed-rate line refused (quantity abc): the sentence and everything typed kept", 'form[aria-label="Price a line with your own rate"]');
      // does the half-typed line survive a reload?
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2000);
      await tab(page, "Estimate");
      const form2 = page.locator('form[aria-label="Price a line with your own rate"]').first(); await form2.scrollIntoViewIfNeeded();
      const kept = { what: await val(form2.getByLabel("What is it", { exact: true })), qty: await val(form2.getByLabel("Quantity", { exact: true })), rate: await val(form2.getByLabel(/^Your rate for one unit/)) };
      check("typed-rate-half-typed-line-survives-a-reload", kept.what === "Posts" && kept.qty === "abc" && kept.rate === "85", kept);
      const qty2 = form2.getByLabel("Quantity", { exact: true }), rate2 = form2.getByLabel(/^Your rate for one unit/), add2 = form2.getByRole("button", { name: "Add priced line" });
      await typeInto(page, qty2, "12"); await typeInto(page, rate2, "-5"); await add2.click(); await page.waitForTimeout(500);
      const rateSaid = await wordsIn(form2);
      check("typed-rate-negative-rate-names-the-rate", rateSaid.length > 0 && /rate|-5|below zero|zero or more/i.test(rateSaid.join(" ")) && !RAW.test(rateSaid.join(" ")), { said: rateSaid });
      await typeInto(page, rate2, "85"); await add2.click(); await page.waitForTimeout(900);
      // expected: 12 x 85.00 = 1,020.00 (computed from what was typed)
      const body = await bodyText(page);
      const expected = (12 * 85).toFixed(2), withComma = Number(expected).toLocaleString("en-US", { minimumFractionDigits: 2 });
      check("typed-rate-corrected-entry-adds-the-line-with-the-computed-amount", /Priced worksheet \(1\)/.test(body) && (body.includes(withComma) || body.includes(expected)), { expected: withComma, worksheetCount: (body.match(/Priced worksheet \((\d+)\)/) ?? [])[1] ?? null });
    });

    // ===================================================================== 6. Estimate: a refused import (files that are not price sheets), then a bad tax percent, then a good file
    await attempt("price-import", async () => {
      const section = page.locator('section[aria-label="Project price books"]');
      await section.getByRole("button", { name: "Import price sheet" }).click(); await page.waitForTimeout(500);
      const fileInput = section.locator('input[aria-label="Supplier price file"]');
      for (const [id, path, label] of [["text", TEXT_CSV, "a text file named .csv"], ["columns", WRONG_COLS, "a CSV with other columns"]]) {
        const before = await snap(page);
        await fileInput.setInputFiles(path); await page.waitForTimeout(900);
        // the refusal sentence itself (not the status lines that are always on this screen, such as "Saved to this device" or the search provider's note)
        const said = (await wordsIn(section)).filter((t) => /Import blocked|could not be read|cannot be read|Line \d+/i.test(t));
        const after = await snap(page), d = storageDiff(before, after);
        check("price-import-" + id + "-says-why", said.length > 0 && !RAW.test(said.join(" ")) && /No rates have been saved/.test(said.join(" ")), { file: label, said: said.slice(0, 3) });
        const box = await section.locator('[role="alert"]', { hasText: "Import blocked" }).first().boundingBox().catch(() => null), vh = page.viewportSize().height;
        if (box && (box.y + box.height > vh || box.y < 0)) gap("price-import-" + id + "-refusal-is-below-the-fold", "the refusal sentence is on screen when the file is chosen (the person does not have to scroll to find out why nothing happened)", { file: label, alertTop: Math.round(box.y), alertBottom: Math.round(box.y + box.height), viewportHeight: vh });
        check("price-import-" + id + "-wrote-nothing", d.same, { diff: lsKeysDiff(d) });
        if (id === "text") await shot(page, vp.name, "06-price-import-refused-file.png", "a text file named .csv refused in words; nothing stored", '[aria-label="Project price books"] .price-notice[role="alert"]');
      }
      // a good file: fields, then a refused tax percent that keeps every typed value, then the corrected import reaches its review
      await fileInput.setInputFiles(GOOD_CSV); await page.waitForTimeout(900);
      const nameBox = section.getByLabel("Price book name", { exact: true }), supplier = section.getByLabel("Supplier", { exact: true }), currency = section.getByLabel("Currency code", { exact: true }), source = section.getByLabel("Source reference", { exact: true });
      await typeInto(page, nameBox, "Typed price book"); await typeInto(page, supplier, "Typed Supplier Pty"); await typeInto(page, currency, "AUD"); await typeInto(page, source, "Quote U-09-1");
      await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
      const tax = section.getByLabel("Tax percent (optional)", { exact: true });
      await typeInto(page, tax, "-5");
      await section.getByLabel("Effective date", { exact: true }).fill("2026-11-07");
      const rev = section.getByRole("button", { name: "Review import" }); await rev.click(); await page.waitForTimeout(700);
      const taxSaid = (await wordsIn(section)).find((t) => /tax percent/i.test(t));
      check("price-import-bad-tax-says-what-to-do", Boolean(taxSaid) && !RAW.test(taxSaid) && /0 to 100/.test(taxSaid), { said: taxSaid ?? null });
      check("price-import-bad-tax-keeps-every-typed-value", (await val(nameBox)) === "Typed price book" && (await val(supplier)) === "Typed Supplier Pty" && (await val(currency)) === "AUD" && (await val(source)) === "Quote U-09-1" && (await val(tax)) === "-5",
        { name: await val(nameBox), supplier: await val(supplier), currency: await val(currency), source: await val(source), tax: await val(tax) });
      await typeInto(page, tax, "10"); await rev.click(); await page.waitForTimeout(800);
      const reviewText = squash(await section.innerText());
      const m = reviewText.match(/Create (.+?) \| (\d+) rates/); // clean() writes the middle dot as a bar
      check("price-import-corrected-entry-reaches-review-with-the-computed-rate-count", Boolean(m) && m[1].trim() === "Typed price book" && Number(m[2]) === CSV_ROWS.length && /Typed Supplier Pty/.test(reviewText) && /\(10%\)/.test(reviewText), { review: m ? m.slice(1, 3) : null, expectedRates: CSV_ROWS.length });
      await shot(page, vp.name, "07-price-import-review.png", "the corrected import reaches its review step with the typed values and the computed rate count", '[aria-label="Project price books"]');
      await section.getByRole("button", { name: "Save reviewed price book" }).click(); await page.waitForTimeout(1200);
    });

    // ===================================================================== 7. Estimate: Scenarios quantity (the 2026-10-27 package's recorded gap, re-measured)
    await attempt("scenarios", async () => {
      await page.locator('section[aria-label="Project price books"]').getByRole("button", { name: /^Priced worksheet/ }).click(); await page.waitForTimeout(800);
      const sc = page.locator('[aria-label="Tender alternates and scenarios"]').first();
      if (!(await sc.count())) { observe("scenarios-section-not-reachable", true); return; }
      await sc.scrollIntoViewIfNeeded();
      await typeInto(page, sc.getByLabel("Scenario name", { exact: true }), "Option A"); await typeInto(page, sc.getByLabel("Scenario reason", { exact: true }), "Typed reason"); await typeInto(page, sc.getByLabel("Scenario source", { exact: true }), "Typed source");
      const options = await sc.getByLabel("Scenario rate", { exact: true }).locator("option").count();
      if (options < 2) { observe("scenarios-no-rates-to-choose", options); return; }
      await sc.getByLabel("Scenario rate", { exact: true }).selectOption({ index: 1 });
      await typeInto(page, sc.getByLabel("Scenario quantity", { exact: true }), "abc");
      await sc.getByRole("button", { name: "Add line to scenario" }).click(); await page.waitForTimeout(300);
      await sc.getByRole("button", { name: "Add scenario" }).click(); await page.waitForTimeout(700);
      const said = (await wordsIn(sc)).filter((t) => t.length > 5);
      const raw = said.some((t) => RAW.test(t));
      observe("scenarios-quantity-abc", { said: said.slice(0, 2), nameKept: await val(sc.getByLabel("Scenario name", { exact: true })) });
      check("scenarios-bad-quantity-keeps-what-was-typed", (await val(sc.getByLabel("Scenario name", { exact: true }))) === "Option A" && (await val(sc.getByLabel("Scenario reason", { exact: true }))) === "Typed reason", {});
      if (raw || !said.length) gap("scenarios-bad-quantity-shows-schema-text-or-nothing", "the quantity abc is named in words and refused at Add line to scenario", { said: said.slice(0, 2) });
      await shot(page, vp.name, "08-scenarios-bad-quantity.png", "Scenarios: the quantity abc", '[aria-label="Tender alternates and scenarios"]');
    });

    check("no-browser-errors", errors.length === 0, { errors: errors.slice(0, 4) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    await context.close();
  }
  evidence.counts = evidence.runs.map((r) => ({ viewport: r.name, checks: r.checks.length, passed: r.checks.filter((c) => c.pass).length, gaps: r.gaps.length }));
  const failed = [...new Set(evidence.runs.flatMap((r) => r.checks.filter((c) => !c.pass).map((c) => c.id)))].sort();
  evidence.failedChecks = failed;
  const perSize = Object.fromEntries(evidence.runs.map((r) => [r.name, r.checks.filter((c) => !c.pass).map((c) => c.id).sort()]));
  evidence.failedPerSize = perSize;
  if (!brk) assert.deepEqual(failed, [], "every check holds: " + failed.join(", "));
  else assert.ok(Object.values(perSize).every((ids) => JSON.stringify(ids) === JSON.stringify([...brk.red].sort())), `the break failed exactly its checks; failed ${JSON.stringify(perSize)} expected ${JSON.stringify(brk.red)}`);
  finish(evidence, resultPath, null);
} catch (error) { finish(evidence, resultPath, error); }
finally {
  await browser?.close();
  if (original) {
    writeFileSync(original.path, original.bytes);
    const restored = execFileSync("git", ["hash-object", brk.file], { cwd: repoRoot, encoding: "utf8" }).trim() === original.blob && execFileSync("git", ["diff", "--stat", "--", brk.file], { cwd: repoRoot, encoding: "utf8" }) === "";
    evidence.restored = { [brk.file]: restored };
    evidence.result = evidence.result === "PASS" && restored ? "RED AS EXPECTED" : "UNEXPECTED";
    writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
    if (!restored) { console.error("THE BREAK WAS NOT RESTORED: " + brk.file); process.exitCode = 3; }
  }
}
console.log(`U-09 typed journey ${red ? "(red " + redArg + ") " : ""}${evidence.result}` + (evidence.failure ? " " + evidence.failure.slice(0, 500) : ""));
process.exit(evidence.result === "PASS" || evidence.result === "RED AS EXPECTED" ? (process.exitCode ?? 0) : 1);
