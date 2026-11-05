// T-15 "Cost code and classification binding" - the WHOLE acceptance sentence, proved at the integration tip (wk-t15, 2026-11-05):
//   "Every measured item maps to a user-definable classification hierarchy and reports with no unclassified residue."
// Headless Chromium, desktop 1280x800 and tablet 834x1112, a fresh browser context per size, real pointer clicks and key presses for everything under test.
//
// Setup (not the behaviour under test): the synthetic SC10 job from the E-08/E-09 package is seeded (a calibrated 5 m run and a 4 m run on a synthetic SVG
// source) and its seeded worksheet removed; two more synthetic runs (2.5 m and 3 m) are added to the job in the page so there are four measured runs.
//
// Usage: node t15-whole-sentence.mjs [baseUrl] [outName] [--expect-red=<variant>]
//   green (default): writes green.json, runs-green/ and exports-green/
//   --expect-red=<variant>: applies ONE named deliberate break to the source, runs the journey at both sizes, requires exactly the named checks to FAIL,
//   and restores the source byte for byte (checked by SHA-256 and by git) before it writes expect-red-<variant>.json.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { SEED } from "../../2026-10-22-e08-e09-build-up/browser/seed-source.mjs";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-11-05-t15-classification";
const argv = process.argv.slice(2);
const redFlag = argv.find((a) => a.startsWith("--expect-red="));
const positional = argv.filter((a) => !a.startsWith("--"));
const baseUrl = positional[0] ?? "http://127.0.0.1:8124/";
const redVariant = redFlag ? redFlag.split("=")[1] : null;
const outName = positional[1] ?? (redVariant ? `expect-red-${redVariant}` : "green");
const runsRoot = `runs-${outName}`;
const sha = (v) => createHash("sha256").update(v).digest("hex");

// ---------------------------------------------------------------------------------------------------------------------------
// One deliberate break per variant. Each find text must occur exactly once; the originals are restored byte for byte.
const TC = "src/studio/takeoffClassification.ts", QP = "src/studio/industries/quantity-surveying/QuantityDraftPanel.tsx", WB = "src/studio/industries/IndustryDraftWorkbench.tsx";
const GUARD_ALL = ["g1-remove-refused-for-used-leaf-nodes", "g1-refusal-names-the-items", "g1-sentence-count-matches-the-stored-items", "g2-a-forced-press-removes-nothing", "g3-after-reload-remove-refused", "g3-after-reload-refusal-names-the-items", "g4-after-a-move-remove-refused", "g4-after-a-move-refusal-names-the-items", "s2-ten-items-on-one-node-all-named"];
const BREAKS = {
  "use-map-empty": {
    layer: "takeoffClassification.ts: classificationUse counts no item as using a node",
    edits: [{ file: TC, find: "if (!key) continue;", replace: "if (!key || key) continue;" }],
    mustFail: GUARD_ALL,
  },
  "host-passes-nothing": {
    layer: "IndustryDraftWorkbench.tsx: the host hands the worksheet an empty list of used classifications",
    edits: [{ file: WB, find: "const classificationInUse = useMemo(() => classificationUse(job.takeoffItems ?? []), [job.takeoffItems]);", replace: "const classificationInUse = useMemo(() => new Map<string, string[]>(), [job.takeoffItems]);" }],
    mustFail: GUARD_ALL,
  },
  "panel-ignores-use": {
    layer: "QuantityDraftPanel.tsx: the Remove button is no longer disabled for a node takeoff items use (the sentence is still drawn)",
    edits: [{ file: QP, find: " || inUse(node.key).length > 0} title=", replace: "} title=" }],
    // s2 also asserts that B.3's Remove is disabled, so it goes red here too (and for the same reason as g1).
    mustFail: ["g1-remove-refused-for-used-leaf-nodes", "g2-a-forced-press-removes-nothing", "g3-after-reload-remove-refused", "g4-after-a-move-remove-refused", "s2-ten-items-on-one-node-all-named"],
  },
  "panel-no-sentence": {
    layer: "QuantityDraftPanel.tsx: the refusal sentence is not drawn (the button is still disabled)",
    edits: [{ file: QP, find: '{inUse(node.key).length > 0 && <p className="industry-note" data-classification-in-use', replace: '{false && <p className="industry-note" data-classification-in-use' }],
    mustFail: ["g1-refusal-names-the-items", "g1-sentence-count-matches-the-stored-items", "g3-after-reload-refusal-names-the-items", "g4-after-a-move-refusal-names-the-items", "s2-ten-items-on-one-node-all-named"],
  },
  "sentence-first-name-only": {
    layer: "QuantityDraftPanel.tsx: the refusal sentence names only the first item, so the count it implies is wrong",
    edits: [{ file: QP, find: 'names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`', replace: "names[0]" }],
    mustFail: ["g1-refusal-names-the-items", "g1-sentence-count-matches-the-stored-items", "g3-after-reload-refusal-names-the-items", "g4-after-a-move-refusal-names-the-items", "s2-ten-items-on-one-node-all-named"],
  },
  "loose-runs-not-in-residue": {
    layer: "takeoffClassification.ts: measurements assigned to no item are left out of the residue sentence",
    edits: [{ file: TC, find: "const residue = { items: residueItems, unassignedMeasurements: totals.unassigned.length, unassignedQuantities };", replace: "const residue = { items: residueItems, unassignedMeasurements: 0, unassignedQuantities: [] as UnitQuantity[] };" }],
    mustFail: ["c04-loose-runs-reported-before-any-assignment", "c05-residue-names-unclassified-items-and-the-loose-run", "c07-three-classified-leaves-only-the-loose-run"],
  },
  "complete-ignores-loose-runs": {
    layer: "takeoffClassification.ts: the report says 'complete' while a measurement still belongs to no item",
    edits: [{ file: TC, find: "&& residueItems.length === 0 && totals.unassigned.length === 0 };", replace: "&& residueItems.length === 0 };" }],
    // c01 goes red too: with no hierarchy yet and four loose runs, the report would read "complete" (data-classification-complete="yes").
    mustFail: ["c01-no-hierarchy-says-where-to-define-one", "c04-loose-runs-reported-before-any-assignment", "c07-three-classified-leaves-only-the-loose-run"],
  },
  "csv-cells-blank": {
    layer: "takeoffClassification.ts: classificationCells writes '(unclassified)' for every row, classified or not",
    edits: [{ file: TC, find: "return [state.code, state.path];", replace: 'return ["", "(unclassified)"];' }],
    mustFail: ["c12-summary-csv-code-and-path-on-every-row", "c13-evidence-csv-code-and-path-on-every-row", "c14-summary-xlsx-code-and-path-on-every-row", "c15-evidence-xlsx-code-and-path-on-every-row", "r3-summary-csv-after-reload"],
  },
  "rollup-own-node-only": {
    layer: "takeoffClassification.ts: a quantity is added to its own node only, not to the levels above it",
    edits: [{ file: TC, find: "for (const key of [node.key, ...node.ancestors]) addTo(byKey.get(key)!.rollup, total.unit, total.quantity);", replace: "for (const key of [node.key]) addTo(byKey.get(key)!.rollup, total.unit, total.quantity);" }],
    mustFail: ["c08-roll-up-through-three-depths", "c10-roll-up-with-no-residue", "c18-roll-up-after-removing-unused-nodes", "r2-residue-and-roll-up-after-reload", "m3-residue-and-roll-up-after-the-move", "f1-node-gone-elsewhere-is-counted-as-residue"],
  },
};
if (redVariant && !BREAKS[redVariant]) { console.error(`unknown --expect-red variant ${redVariant}; known: ${Object.keys(BREAKS).join(", ")}`); process.exit(2); }

const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30000 }).trim(); } catch (error) { return `git failed: ${error.message}`; } };
const gitChanges = () => git(["status", "--porcelain", "--untracked-files=all", "--", ".", `:(exclude)${packageRel}`]);
const applied = [];
function applyBreak(name) {
  for (const edit of BREAKS[name].edits) {
    const abs = join(repoRoot, edit.file);
    let entry = applied.find((a) => a.abs === abs);
    if (!entry) { const original = readFileSync(abs); entry = { abs, file: edit.file, original, originalSha256: sha(original) }; applied.push(entry); }
    const text = readFileSync(abs, "utf8");
    assert.equal(text.split(edit.find).length - 1, 1, `break target must occur exactly once in ${edit.file}: ${edit.find}`);
    writeFileSync(abs, text.replace(edit.find, () => edit.replace));
  }
}
function restoreAll() {
  const out = [];
  for (const entry of applied) {
    writeFileSync(entry.abs, entry.original);
    const now = sha(readFileSync(entry.abs));
    out.push({ file: entry.file, originalSha256: entry.originalSha256, restoredSha256: now, identical: now === entry.originalSha256 });
  }
  applied.length = 0;
  return out;
}
process.on("exit", () => { if (applied.length > 0) restoreAll(); });
process.on("SIGINT", () => { restoreAll(); process.exit(130); });
process.on("SIGTERM", () => { restoreAll(); process.exit(143); });

// ---------------------------------------------------------------------------------------------------------------------------
const evidence = {
  schema: "xray.t15.whole-sentence/v1", mode: redVariant ? `expect-red:${redVariant}` : "green", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), branch: git(["rev-parse", "--abbrev-ref", "HEAD"]), changes: gitChanges() },
  harness: { file: "browser/t15-whole-sentence.mjs", sha256: sha(readFileSync(import.meta.filename)), xlsxReader: "browser/read-xlsx.py (openpyxl)", xlsxReaderSha256: sha(readFileSync(join(browserDir, "read-xlsx.py"))) },
  fixtures: {
    seed: { path: "proof/growth/2026-10-22-e08-e09-build-up/browser/seed-source.mjs", sha256: sha(readFileSync(join(repoRoot, "proof/growth/2026-10-22-e08-e09-build-up/browser/seed-source.mjs"))) },
    library: { path: "proof/growth/2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs", sha256: sha(readFileSync(join(repoRoot, "proof/growth/2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs"))) },
  },
  input: "Playwright locator clicks, typing and keyboard-driven native select choices (trusted events), headless Chromium, a fresh context per size.",
  runs: [], screenshots: [], browserErrors: [],
};
if (redVariant) evidence.break = { variant: redVariant, layer: BREAKS[redVariant].layer, edits: BREAKS[redVariant].edits.map((e) => ({ file: e.file, find: e.find, replace: e.replace })), mustFail: BREAKS[redVariant].mustFail };
const shot = shotWriter({ packageDir, evidence, red: true, redDir: runsRoot });

// ---------------------------------------------------------------------------------------------------------------------------
const projectId = "job-t15-whole-sentence", supplierId = "10000000-0000-4000-8000-000000000015";
const WORKSHEET = "Estimate > Industry worksheets > Quantity classification";
const PATH = { B: "B Superstructure", "B.2": "B Superstructure > B.2 External walls", "B.2.1": "B Superstructure > B.2 External walls > B.2.1 Cladding", "B.3": "B Superstructure > B.3 Internal walls", C: "C Services", "C.1": "C Services > C.1 Plumbing" };
const HIERARCHY = [["B", "Superstructure", ""], ["B.2", "External walls", "B"], ["B.2.1", "Cladding", "B.2"], ["B.3", "Internal walls", "B"], ["C", "Services", ""], ["C.1", "Plumbing", "C"]];
const ITEMS = ["External wall", "Partition", "Lintel", "Plinth", "Skirting"];
const EXPECT_UNCLASSIFIED = Object.fromEntries(ITEMS.map((name) => [name, ["", "(unclassified)"]]));
const cell = (code) => [code, PATH[code]];
const EXPECT_FINAL = { "External wall": cell("B.2.1"), Partition: cell("B.3"), Lintel: cell("B.2"), Plinth: cell("B"), Skirting: cell("B.3") };
const flat = (s) => clean(String(s ?? "").replace(/\u00a0/g, " ")).replace(/\s+/g, " ").trim();

async function typeText(locator, value) { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.press("Control+A"); await locator.pressSequentially(String(value), { delay: 1 }); }
async function chooseByKeyboard(locator, wanted) {
  const values = await locator.evaluate((el) => [...el.options].filter((o) => !o.disabled).map((o) => o.value));
  if (!values.includes(wanted)) throw Error(`option ${wanted} not offered: ${values.join(",")}`);
  await locator.scrollIntoViewIfNeeded(); await locator.focus();
  for (let i = 0; i < values.length + 1 && (await locator.inputValue()) !== wanted; i++) await locator.press(values.indexOf(wanted) > values.indexOf(await locator.inputValue()) ? "ArrowDown" : "ArrowUp");
  await locator.press("Enter");
  await locator.evaluate((el) => el.blur()); // close the native list so a capture shows the page
}
const optionValue = (select, test) => select.evaluate((el, t) => { const o = [...el.options].find((x) => new RegExp(t).test(x.text.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim())); return o ? o.value : ""; }, test);
const waitSaved = (page) => page.waitForFunction(() => document.querySelector('[data-draft-industry="quantity-surveying"]')?.getAttribute("data-draft-save") === "saved", null, { timeout: 60000 });

async function openWorksheet(page) {
  await page.getByRole("button", { name: "Estimate", exact: true }).first().click(); await page.waitForTimeout(800);
  const workbench = page.locator("details.industry-workbench").first();
  if (!(await workbench.evaluate((el) => el.open))) { await workbench.locator("summary").first().click(); await page.waitForTimeout(400); }
  await chooseByKeyboard(page.locator(".industry-picker select").first(), "quantity-surveying");
  await page.waitForSelector('[data-draft-industry="quantity-surveying"]', { timeout: 60000 }); await page.waitForTimeout(800);
  return page.locator('[data-draft-industry="quantity-surveying"]');
}
async function openTakeoff(page) {
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(800);
  await page.getByRole("button", { name: "Measure", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(800);
  const section = page.locator('section[aria-label="Takeoff items"]'); await section.waitFor({ timeout: 60000 });
  return section;
}
async function reload(page) {
  await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2000);
}
const classSection = (section) => section.locator('section[aria-label="Classification of takeoff items"]');
const residue = (section) => section.locator("[data-classification-residue]").innerText().then(flat);
const complete = (section) => classSection(section).getAttribute("data-classification-complete");
const rollups = (section) => section.locator("tr[data-classification-node]").evaluateAll((rows) => rows.map((r) => [r.getAttribute("data-classification-node"), r.querySelector("[data-direct]").textContent.trim(), r.querySelector("[data-rollup]").textContent.trim()]));
// Centre the residue sentence: block "start" would leave its first line under the sticky drawing-tools bar.
const scrollToClassification = async (section) => { await section.locator("[data-classification-residue]").evaluate((el) => el.scrollIntoView({ block: "center" })); await section.page().waitForTimeout(250); };

const storedWorksheet = (page) => page.evaluate(async (id) => { const { industryDraftKey } = await import("/src/studio/industries/draftStorage.ts"); return localStorage.getItem(industryDraftKey(id)); }, projectId);
const nodesOfRaw = (raw) => { const form = JSON.parse(raw).drafts["quantity-surveying"].form, byKey = new Map(form.nodes.map((n) => [n.key, n])); return form.nodes.map((n) => [n.code, n.label, byKey.get(n.parentKey)?.code ?? ""]); };
const boundNow = (page) => page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.takeoffItems.map((i) => [i.name, i.classification?.pathAtBinding ?? null]));
const guardState = (page) => page.evaluate(() => {
  const root = document.querySelector('[data-draft-industry="quantity-surveying"]');
  return [...root.querySelectorAll('button[aria-label^="Remove classification "]')].map((b) => {
    const row = b.closest(".industry-fields");
    const code = [...row.querySelectorAll("label")].find((l) => /^Classification code/.test(l.textContent.trim()))?.querySelector("input")?.value ?? "";
    const note = row.querySelector("[data-classification-in-use]");
    return { code, disabled: b.disabled, note: note ? note.textContent.replace(/\s+/g, " ").trim() : null };
  });
});
const removeByCode = async (qs, page, code) => {
  const state = await guardState(page), index = state.findIndex((entry) => entry.code === code);
  assert.ok(index >= 0, `no classification with code ${code}`);
  return qs.getByRole("button", { name: `Remove classification ${index + 1}`, exact: true });
};

// --- CSV and XLSX reading, independent of the app's own code -----------------------------------------------------------------
function parseCsv(text) {
  const rows = []; let row = [], field = "", quoted = false;
  text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) { if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false; } else field += ch; }
    else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\r") { /* dropped; \n ends the row */ }
    else if (ch === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else field += ch;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows;
}
/** Every row about an item carries the expected code and path. Returns what it examined, what it found wrong, and how many cells read (unclassified). */
function verifyTable(rows, expectedByItem, required) {
  const header = rows[0], body = rows.slice(1);
  const col = { item: header.indexOf("Item"), code: header.indexOf("ClassificationCode"), path: header.indexOf("ClassificationPath"), type: header.indexOf("Record type") };
  const examined = {}, mismatches = []; let unclassifiedCells = 0;
  for (const row of body) {
    if (col.path >= 0 && row[col.path] === "(unclassified)") unclassifiedCells += 1;
    const item = row[col.item];
    const want = item === "(unassigned)" ? ["", "(unclassified)"] : expectedByItem[item];
    if (!want) continue;
    examined[item] = (examined[item] ?? 0) + 1;
    if (row[col.code] !== want[0] || row[col.path] !== want[1]) mismatches.push(`${item}|${row[col.type] ?? ""}|${row[col.code]}|${row[col.path]} wanted ${want.join("|")}`);
  }
  const missing = required.filter((name) => !examined[name]);
  return { columnsPresent: col.item >= 0 && col.code >= 0 && col.path >= 0, rows: body.length, examined, mismatches, missing, unclassifiedCells };
}
const verdict = (v, extra = true) => v.columnsPresent && v.mismatches.length === 0 && v.missing.length === 0 && extra;
const brief = (v) => JSON.stringify({ rows: v.rows, examined: v.examined, mismatches: v.mismatches.slice(0, 4), missing: v.missing, unclassifiedCells: v.unclassifiedCells });
function readXlsx(path) {
  const out = JSON.parse(execFileSync("python", ["-P", join(browserDir, "read-xlsx.py"), path], { encoding: "utf8", timeout: 60000, maxBuffer: 50 * 1024 * 1024 }));
  return Object.values(out.sheets)[0];
}

// ---------------------------------------------------------------------------------------------------------------------------
async function runOne(browser, vp) {
  const errors = [], run = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks: [], exports: [], observations: [], failure: null };
  evidence.runs.push(run);
  const dlDir = mkdtempSync(join(tmpdir(), "xray-t15-dl-"));
  const check = (id, pass, detail = "") => { run.checks.push({ id, pass: Boolean(pass), detail: flat(detail).slice(0, 1800) }); };
  const observe = (id, detail) => run.observations.push({ id, detail: flat(detail).slice(0, 1800) });
  let context = null, page = null;
  async function download(section, buttonName, label) {
    const [dl] = await Promise.all([page.waitForEvent("download"), section.getByRole("button", { name: buttonName, exact: true }).click()]);
    const path = join(dlDir, `${label}-${dl.suggestedFilename()}`); await dl.saveAs(path);
    const bytes = readFileSync(path);
    run.exports.push({ label, file: dl.suggestedFilename(), bytes: bytes.length, sha256: sha(bytes) });
    if (!redVariant) {
      const keep = join(packageDir, `exports-${outName}`, vp.name); mkdirSync(keep, { recursive: true });
      copyFileSync(path, join(keep, `${label}-${dl.suggestedFilename()}`));
    }
    return { path, bytes };
  }
  const csvTable = async (section, buttonName, label) => parseCsv((await download(section, buttonName, label)).bytes.toString("utf8"));
  const xlsxTable = async (section, buttonName, label) => readXlsx((await download(section, buttonName, label)).path);

  try {
    const booted = await boot(browser, vp, baseUrl, errors); context = booted.context; page = booted.page;
    const seeded = await page.evaluate("(" + SEED + ")(" + JSON.stringify(projectId) + "," + JSON.stringify(supplierId) + ",\"t15-whole-proof\")");
    await page.evaluate(async (id) => { const { industryDraftKey } = await import("/src/studio/industries/draftStorage.ts"); localStorage.removeItem(industryDraftKey(id)); }, projectId);
    // Setup: two more synthetic runs (2.5 m and 3 m), cloned from the seeded run so they carry the same source reference and calibration.
    const runs = await page.evaluate(async () => {
      const { useStudio } = await import("/src/studio/store.ts");
      const job = useStudio.getState().job, base = job.runs[0];
      const more = (id, letter, y, endX, lengthM, assembly) => ({ ...structuredClone(base), id, label: "Measured wall " + letter, points: [{ x: 100, y }, { x: endX, y }], lengthM, grossLengthM: lengthM, netLengthM: lengthM,
        specification: { ...structuredClone(base.specification), construction: { ...structuredClone(base.specification.construction), assembly } } });
      useStudio.setState({ job: { ...job, runs: [...job.runs, more("run-t15-c", "C", 200, 300, 2.5, "wall"), more("run-t15-d", "D", 330, 340, 3, "generic")] } });
      return useStudio.getState().job.runs.map((r) => [r.label, r.lengthM]);
    });
    observe("setup", `seeded ${JSON.stringify(seeded.measuredQuantities)} m; runs now ${JSON.stringify(runs)}`);
    assert.equal(runs.length, 4, "four synthetic runs");
    await page.waitForTimeout(1500);
    const unsaved = await page.evaluate(() => /failed validation|not confirmed saved/i.test(document.body.innerText));
    assert.equal(unsaved, false, "the seeded job with four runs was accepted and saved (setup)");

    // 1. Takeoff: five items, no hierarchy yet.
    let section = await openTakeoff(page);
    for (const name of ITEMS) { await typeText(section.getByPlaceholder("e.g. Boundary fence"), name); await section.getByRole("button", { name: "Add item", exact: true }).click(); await page.waitForTimeout(450); }
    let text = await classSection(section).locator("p").first().innerText().then(flat);
    check("c01-no-hierarchy-says-where-to-define-one", text === `No classification hierarchy yet. Define one in ${WORKSHEET}.` && (await complete(section)) === "no", `${text} | complete=${await complete(section)}`);

    // 2. The hierarchy, typed into the worksheet: three depths.
    let qs = await openWorksheet(page);
    await typeText(qs.getByLabel("Hierarchy name", { exact: true }), "Synthetic elements");
    await typeText(qs.getByLabel("Hierarchy revision", { exact: true }), "R1");
    for (const [i, [code, label]] of HIERARCHY.entries()) {
      await qs.getByRole("button", { name: "Add classification", exact: true }).click(); await page.waitForTimeout(250);
      await typeText(qs.getByLabel(`Classification code ${i + 1}`, { exact: true }), code);
      await typeText(qs.getByLabel(`Classification label ${i + 1}`, { exact: true }), label);
    }
    for (const [i, [, , parent]] of HIERARCHY.entries()) {
      if (!parent) continue;
      const select = qs.locator("label").filter({ hasText: new RegExp(`^Parent classification ${i + 1}`) }).locator("select").first();
      await chooseByKeyboard(select, await optionValue(select, `^${parent.replace(/\./g, "\\.")} \\u00b7 `));
    }
    await page.waitForTimeout(600); await waitSaved(page);
    const nodes = nodesOfRaw(await storedWorksheet(page));
    check("c02-hierarchy-three-depths-stored", JSON.stringify(nodes) === JSON.stringify(HIERARCHY), JSON.stringify(nodes));
    let guard = await guardState(page);
    const enabledNow = guard.filter((g) => !g.disabled).map((g) => g.code);
    check("c03-before-any-item-is-classified-only-childless-nodes-are-removable", JSON.stringify(enabledNow) === JSON.stringify(["B.2.1", "B.3", "C.1"]) && guard.every((g) => g.note === null), JSON.stringify(guard.map((g) => [g.code, g.disabled, g.note])));

    // 3. Takeoff: four loose runs, nothing assigned yet.
    section = await openTakeoff(page);
    text = await residue(section);
    check("c04-loose-runs-reported-before-any-assignment", text === "Unclassified residue: 0 measured items are not classified, and 4 measurements belong to no item (14.50 m). 0 of 0 measured items are classified." && (await complete(section)) === "no", `${text} | complete=${await complete(section)}`);
    for (const [measured, item] of [["Measured wall A", "External wall"], ["Measured wall B", "Partition"], ["Measured wall C", "Lintel"]]) {
      const select = section.getByLabel(`Item for ${measured}`, { exact: true });
      await chooseByKeyboard(select, await optionValue(select, `^${item}$`)); await page.waitForTimeout(450);
    }
    text = await residue(section);
    check("c05-residue-names-unclassified-items-and-the-loose-run", text === "Unclassified residue: 3 measured items are not classified (External wall, 5.00 m; Partition, 4.00 m; Lintel, 2.50 m), and 1 measurement belongs to no item (3.00 m). 0 of 3 measured items are classified." && (await complete(section)) === "no", `${text} | complete=${await complete(section)}`);
    await scrollToClassification(section);
    await shot(page, vp.name, "01-residue-before.png", "Takeoff, Classification: three measured items unclassified and one loose 3 m run named");

    // 3b. Exports while the residue is open: every row about an item, and the loose run, reads (unclassified).
    const sumCsv0 = verifyTable(await csvTable(section, "Download summary CSV", "residue-summary"), EXPECT_UNCLASSIFIED, ["External wall", "Partition", "Lintel", "(unassigned)"]);
    const evCsv0 = verifyTable(await csvTable(section, "Download evidence CSV", "residue-evidence"), EXPECT_UNCLASSIFIED, ["External wall", "Partition", "Lintel", "(unassigned)"]);
    check("c06-residue-state-exports-read-unclassified", verdict(sumCsv0, sumCsv0.unclassifiedCells > 0) && verdict(evCsv0, evCsv0.unclassifiedCells > 0), `summary ${brief(sumCsv0)} | evidence ${brief(evCsv0)}`);

    // 4. Classify three items (depths 3, 2 and 2).
    const classify = async (item, pattern) => {
      const select = section.getByLabel(`Classification for ${item}`, { exact: true });
      await chooseByKeyboard(select, await optionValue(select, pattern)); await page.waitForTimeout(550);
    };
    await classify("External wall", "^B\\.2\\.1 Cladding"); await classify("Partition", "^B\\.3 Internal walls"); await classify("Lintel", "^B\\.2 External walls");
    text = await residue(section);
    check("c07-three-classified-leaves-only-the-loose-run", text === "Unclassified residue: 0 measured items are not classified, and 1 measurement belongs to no item (3.00 m). 3 of 3 measured items are classified." && (await complete(section)) === "no", `${text} | complete=${await complete(section)}`);
    let roll = await rollups(section);
    check("c08-roll-up-through-three-depths", JSON.stringify(roll) === JSON.stringify([["B", "nothing yet", "11.50 m"], ["B.2", "2.50 m", "7.50 m"], ["B.2.1", "5.00 m", "5.00 m"], ["B.3", "4.00 m", "4.00 m"], ["C", "nothing yet", "nothing yet"], ["C.1", "nothing yet", "nothing yet"]]), JSON.stringify(roll));

    // 5. The loose run goes to a new item, classified at the top level: no residue.
    const runD = section.getByLabel("Item for Measured wall D", { exact: true });
    await chooseByKeyboard(runD, await optionValue(runD, "^Plinth$")); await page.waitForTimeout(450);
    await classify("Plinth", "^B Superstructure");
    text = await residue(section);
    check("c09-loose-run-assigned-and-classified-no-residue", text === "Every measured quantity is classified: 4 of 4 measured items, no unclassified residue." && (await complete(section)) === "yes", `${text} | complete=${await complete(section)}`);
    // Skirting has no measurement yet and no classification: it is not residue (it is not a measured item).
    const skirtingBefore = await section.getByLabel("Classification for Skirting", { exact: true }).evaluate((el) => el.options[el.selectedIndex].text);
    check("c11-an-unmeasured-unclassified-item-is-not-residue", flat(skirtingBefore) === "Not classified" && (await complete(section)) === "yes", `Skirting reads "${flat(skirtingBefore)}"; complete=${await complete(section)}`);
    await classify("Skirting", "^B\\.3 Internal walls");
    roll = await rollups(section);
    check("c10-roll-up-with-no-residue", JSON.stringify(roll) === JSON.stringify([["B", "3.00 m", "14.50 m"], ["B.2", "2.50 m", "7.50 m"], ["B.2.1", "5.00 m", "5.00 m"], ["B.3", "4.00 m", "4.00 m"], ["C", "nothing yet", "nothing yet"], ["C.1", "nothing yet", "nothing yet"]]) && (await residue(section)) === "Every measured quantity is classified: 4 of 4 measured items, no unclassified residue.", `${JSON.stringify(roll)} | ${await residue(section)}`);
    await scrollToClassification(section);
    await shot(page, vp.name, "02-no-residue.png", "Takeoff, Classification: every measured quantity classified, B rolls up 14.50 m, no residue");

    // 6. Exports at zero residue: all four, read back by an independent reader.
    const REQ_SUM = ["External wall", "Partition", "Lintel", "Plinth", "Skirting"], REQ_EV = ["External wall", "Partition", "Lintel", "Plinth"];
    const sumCsv = verifyTable(await csvTable(section, "Download summary CSV", "zero-summary"), EXPECT_FINAL, REQ_SUM);
    const evCsv = verifyTable(await csvTable(section, "Download evidence CSV", "zero-evidence"), EXPECT_FINAL, REQ_EV);
    const sumXlsx = verifyTable(await xlsxTable(section, "Download summary XLSX", "zero-summary"), EXPECT_FINAL, REQ_SUM);
    const evXlsx = verifyTable(await xlsxTable(section, "Download evidence XLSX", "zero-evidence"), EXPECT_FINAL, REQ_EV);
    check("c12-summary-csv-code-and-path-on-every-row", verdict(sumCsv, sumCsv.unclassifiedCells === 0), brief(sumCsv));
    check("c13-evidence-csv-code-and-path-on-every-row", verdict(evCsv, evCsv.unclassifiedCells === 0), brief(evCsv));
    check("c14-summary-xlsx-code-and-path-on-every-row", verdict(sumXlsx, sumXlsx.unclassifiedCells === 0), brief(sumXlsx));
    check("c15-evidence-xlsx-code-and-path-on-every-row", verdict(evXlsx, evXlsx.unclassifiedCells === 0), brief(evXlsx));

    // 7. The worksheet refuses to remove a classification that takeoff items use.
    qs = await openWorksheet(page);
    const snapshot = await storedWorksheet(page), itemsBefore = JSON.stringify(await boundNow(page));
    guard = await guardState(page);
    const byCode = Object.fromEntries(guard.map((g) => [g.code, g]));
    const one = (name) => `Takeoff item ${name} uses this classification. Reclassify it in Takeoff > Takeoff items before removing it.`;
    const many = (names) => `Takeoff items ${names.slice(0, -1).join(", ")} and ${names[names.length - 1]} use this classification. Reclassify them in Takeoff > Takeoff items before removing it.`;
    const sentences1 = { "B.2.1": one("External wall"), "B.3": many(["Partition", "Skirting"]), B: one("Plinth"), "B.2": one("Lintel") };
    check("g1-remove-refused-for-used-leaf-nodes", byCode["B.2.1"].disabled && byCode["B.3"].disabled && byCode.B.disabled && byCode["B.2"].disabled && !byCode["C.1"].disabled,
      JSON.stringify(guard.map((g) => [g.code, g.disabled])));
    check("g1-refusal-names-the-items", Object.entries(sentences1).every(([code, want]) => byCode[code].note === want) && byCode["C.1"].note === null && byCode.C.note === null, JSON.stringify(guard.map((g) => [g.code, g.note])));
    // Independent of the expected strings above: who uses what is read from the stored takeoff items, and each sentence is compared with that
    // (every user named, singular for one and plural for several, no sentence where nothing uses the node).
    const storedItems = await boundNow(page), useByCode = {};
    for (const [name, path] of storedItems) { const code = Object.keys(PATH).find((k) => PATH[k] === path); if (code) (useByCode[code] ??= []).push(name); }
    const sentenceMatchesStore = guard.every((g) => {
      const names = useByCode[g.code] ?? [];
      if (!names.length) return g.note === null;
      return g.note !== null && names.every((n) => g.note.includes(n)) && g.note.startsWith(names.length === 1 ? "Takeoff item " : "Takeoff items ");
    });
    check("g1-sentence-count-matches-the-stored-items", sentenceMatchesStore, JSON.stringify(useByCode));
    await (await removeByCode(qs, page, "B.3")).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(250);
    await shot(page, vp.name, "03-remove-refused.png", "Worksheet: Remove is refused for B.2.1, B.3, B and B.2 and each row names the takeoff items that use it; C.1 is removable");
    // A press on a refused button (forced past the disabled state) must change nothing; the harness puts the worksheet back if it did.
    for (const code of ["B.2.1", "B.3"]) await (await removeByCode(qs, page, code)).click({ force: true, timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(700); await waitSaved(page).catch(() => {});
    const rawAfterPress = await storedWorksheet(page);
    const nodesSame = JSON.stringify(nodesOfRaw(rawAfterPress)) === JSON.stringify(HIERARCHY), itemsSame = JSON.stringify(await boundNow(page)) === itemsBefore;
    check("g2-a-forced-press-removes-nothing", nodesSame && itemsSame, `nodes ${JSON.stringify(nodesOfRaw(rawAfterPress).map((n) => n[0]))}; items unchanged=${itemsSame}`);
    if (!nodesSame) {
      // What removal does when it is allowed: the items point at a classification that is gone. Recorded, then the worksheet is put back so the later checks stay independent.
      const t = await openTakeoff(page); await t.page().waitForTimeout(500);
      observe("what-removal-did", `${await residue(t)} | roll-up ${JSON.stringify(await rollups(t))} | Lintel/External wall/Partition choice text: ${(await t.locator("small.takeoff-warning").allInnerTexts()).map(flat).join(" ; ")}`);
      await scrollToClassification(t); await shot(page, vp.name, "98-what-removal-did.png", "Takeoff after the worksheet allowed the removal: the items are reported as not in the worksheet and counted as residue");
      await page.evaluate(async ({ id, raw }) => { const { industryDraftKey } = await import("/src/studio/industries/draftStorage.ts"); localStorage.setItem(industryDraftKey(id), raw); }, { id: projectId, raw: snapshot });
      await reload(page);
    }

    // 8. A classification no item uses can be removed (C.1, then C); the roll-up and residue stay right.
    qs = await openWorksheet(page);
    guard = await guardState(page);
    const c1Free = !(await removeByCode(qs, page, "C.1").then((b) => b.isDisabled()));
    await (await removeByCode(qs, page, "C.1")).click(); await page.waitForTimeout(600); await waitSaved(page);
    const cFree = !(await removeByCode(qs, page, "C").then((b) => b.isDisabled()));
    await (await removeByCode(qs, page, "C")).click(); await page.waitForTimeout(600); await waitSaved(page);
    const left = nodesOfRaw(await storedWorksheet(page)).map((n) => n[0]);
    check("c17-unused-leaf-removed-then-its-emptied-parent", c1Free && cFree && JSON.stringify(left) === JSON.stringify(["B", "B.2", "B.2.1", "B.3"]), `C.1 removable=${c1Free}; C removable once empty=${cFree}; left ${JSON.stringify(left)}`);
    section = await openTakeoff(page);
    roll = await rollups(section);
    check("c18-roll-up-after-removing-unused-nodes", JSON.stringify(roll) === JSON.stringify([["B", "3.00 m", "14.50 m"], ["B.2", "2.50 m", "7.50 m"], ["B.2.1", "5.00 m", "5.00 m"], ["B.3", "4.00 m", "4.00 m"]]) && (await residue(section)) === "Every measured quantity is classified: 4 of 4 measured items, no unclassified residue." && (await complete(section)) === "yes", `${JSON.stringify(roll)} | ${await residue(section)}`);

    // 9. A reload keeps all of it, and the guard.
    await reload(page);
    const bound = await boundNow(page);
    check("r1-items-keep-classification-after-reload", JSON.stringify(bound) === JSON.stringify(ITEMS.map((name) => [name, EXPECT_FINAL[name][1]])), JSON.stringify(bound));
    section = await openTakeoff(page);
    roll = await rollups(section);
    check("r2-residue-and-roll-up-after-reload", JSON.stringify(roll) === JSON.stringify([["B", "3.00 m", "14.50 m"], ["B.2", "2.50 m", "7.50 m"], ["B.2.1", "5.00 m", "5.00 m"], ["B.3", "4.00 m", "4.00 m"]]) && (await residue(section)) === "Every measured quantity is classified: 4 of 4 measured items, no unclassified residue." && (await complete(section)) === "yes", `${JSON.stringify(roll)} | ${await residue(section)}`);
    await scrollToClassification(section);
    await shot(page, vp.name, "04-after-reload-takeoff.png", "Takeoff after a reload: classifications, roll-up and the no-residue sentence are the same; C and C.1 are gone");
    const sumReload = verifyTable(await csvTable(section, "Download summary CSV", "reload-summary"), EXPECT_FINAL, REQ_SUM);
    check("r3-summary-csv-after-reload", verdict(sumReload, sumReload.unclassifiedCells === 0), brief(sumReload));
    qs = await openWorksheet(page);
    guard = await guardState(page); const g3 = Object.fromEntries(guard.map((g) => [g.code, g]));
    check("g3-after-reload-remove-refused", g3["B.2.1"].disabled && g3["B.3"].disabled && g3.B.disabled && g3["B.2"].disabled, JSON.stringify(guard.map((g) => [g.code, g.disabled])));
    check("g3-after-reload-refusal-names-the-items", Object.entries(sentences1).every(([code, want]) => g3[code].note === want), JSON.stringify(guard.map((g) => [g.code, g.note])));
    await (await removeByCode(qs, page, "B.3")).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(250);
    await shot(page, vp.name, "05-after-reload-worksheet.png", "Worksheet after a reload: B, B.2, B.2.1 and B.3 remain, Remove still refused for each with the items named");

    // 10. Move the items: the refusal follows them, and a node nobody uses any more can be removed.
    section = await openTakeoff(page);
    await classify("External wall", "^B\\.2 External walls");
    qs = await openWorksheet(page);
    guard = await guardState(page); const g4 = Object.fromEntries(guard.map((g) => [g.code, g]));
    check("g4-after-a-move-remove-refused", !g4["B.2.1"].disabled && g4["B.2"].disabled && g4["B.3"].disabled && g4.B.disabled, JSON.stringify(guard.map((g) => [g.code, g.disabled])));
    check("g4-after-a-move-refusal-names-the-items", g4["B.2"].note === many(["External wall", "Lintel"]) && g4["B.2.1"].note === null, JSON.stringify(guard.map((g) => [g.code, g.note])));
    const freeNow = !(await (await removeByCode(qs, page, "B.2.1")).isDisabled());
    if (freeNow) { await (await removeByCode(qs, page, "B.2.1")).click(); await page.waitForTimeout(600); await waitSaved(page); }
    const left2 = nodesOfRaw(await storedWorksheet(page)).map((n) => n[0]);
    check("m2-a-node-released-by-the-move-is-removed", freeNow && JSON.stringify(left2) === JSON.stringify(["B", "B.2", "B.3"]), `removable=${freeNow}; left ${JSON.stringify(left2)}`);
    section = await openTakeoff(page);
    roll = await rollups(section);
    check("m3-residue-and-roll-up-after-the-move", JSON.stringify(roll) === JSON.stringify([["B", "3.00 m", "14.50 m"], ["B.2", "7.50 m", "7.50 m"], ["B.3", "4.00 m", "4.00 m"]]) && (await residue(section)) === "Every measured quantity is classified: 4 of 4 measured items, no unclassified residue.", `${JSON.stringify(roll)} | ${await residue(section)}`);

    // 11. If a classification vanishes behind the guard (the stored worksheet changed elsewhere), the report counts the item as residue and says why.
    const before = await storedWorksheet(page);
    const edited = JSON.parse(before), form = edited.drafts["quantity-surveying"].form, gone = form.nodes.find((n) => n.code === "B.3");
    form.nodes = form.nodes.filter((n) => n.code !== "B.3");
    await page.evaluate(async ({ id, raw }) => { const { industryDraftKey } = await import("/src/studio/industries/draftStorage.ts"); localStorage.setItem(industryDraftKey(id), raw); }, { id: projectId, raw: JSON.stringify(edited) });
    await section.getByRole("button", { name: "Read the worksheet again", exact: true }).click(); await page.waitForTimeout(600);
    text = await residue(section); roll = await rollups(section);
    const missingNotes = (await section.locator("small.takeoff-warning").allInnerTexts()).map(flat);
    check("f1-node-gone-elsewhere-is-counted-as-residue", text === "Unclassified residue: 1 measured item is not classified (Partition, 4.00 m), and 0 measurements belong to no item. 3 of 4 measured items are classified." && (await complete(section)) === "no"
      && JSON.stringify(roll) === JSON.stringify([["B", "3.00 m", "10.50 m"], ["B.2", "7.50 m", "7.50 m"]]) && missingNotes.some((n) => n === `Classified as ${PATH["B.3"]}, which is no longer in the worksheet`),
      `${text} | ${JSON.stringify(roll)} | ${missingNotes.join(" ; ")} (node ${gone?.code})`);
    await scrollToClassification(section);
    await shot(page, vp.name, "06-node-gone-elsewhere.png", "Takeoff when B.3 is missing from the stored worksheet: Partition is counted as residue and says it is no longer in the worksheet");
    await page.evaluate(async ({ id, raw }) => { const { industryDraftKey } = await import("/src/studio/industries/draftStorage.ts"); localStorage.setItem(industryDraftKey(id), raw); }, { id: projectId, raw: before });
    await section.getByRole("button", { name: "Read the worksheet again", exact: true }).click(); await page.waitForTimeout(600);
    check("f2-putting-the-worksheet-back-clears-it", (await residue(section)) === "Every measured quantity is classified: 4 of 4 measured items, no unclassified residue." && (await complete(section)) === "yes", `${await residue(section)} | complete=${await complete(section)}`);

    // 12. Self-walk: a blank classification cannot be chosen; ten items on one node are all named, with no sideways overflow.
    qs = await openWorksheet(page);
    await qs.getByRole("button", { name: "Add classification", exact: true }).click(); await page.waitForTimeout(400); await waitSaved(page);
    section = await openTakeoff(page);
    const blankOption = await section.getByLabel("Classification for Skirting", { exact: true }).evaluate((el) => [...el.options].map((o) => [o.text.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim(), o.disabled]).filter((o) => o[0].includes("cannot be used")));
    check("s1-a-blank-classification-cannot-be-chosen", blankOption.length === 1 && blankOption[0][1] === true, JSON.stringify(blankOption));
    qs = await openWorksheet(page);
    guard = await guardState(page);
    const blankIndex = guard.findIndex((g) => g.code === "");
    if (blankIndex >= 0 && !guard[blankIndex].disabled) { await qs.getByRole("button", { name: `Remove classification ${blankIndex + 1}`, exact: true }).click(); await page.waitForTimeout(500); await waitSaved(page); }

    section = await openTakeoff(page);
    for (let n = 1; n <= 8; n++) {
      const name = `Bulk fixing item ${n} with a long descriptive name`;
      await typeText(section.getByPlaceholder("e.g. Boundary fence"), name); await section.getByRole("button", { name: "Add item", exact: true }).click(); await page.waitForTimeout(350);
      await classify(name, "^B\\.3 Internal walls");
    }
    qs = await openWorksheet(page);
    guard = await guardState(page);
    const b3 = guard.find((g) => g.code === "B.3");
    const names10 = ["Partition", "Skirting", ...Array.from({ length: 8 }, (_, i) => `Bulk fixing item ${i + 1} with a long descriptive name`)];
    // The sentence element may be absent (that is what a break of the sentence looks like): then the check fails instead of the run stopping.
    const overflow = await page.evaluate(() => { const el = document.querySelector('[data-classification-in-use]'); if (!el) return { right: 0, inner: window.innerWidth, docScroll: document.documentElement.scrollWidth, elClipped: false, missing: true }; const r = el.getBoundingClientRect(); return { right: Math.round(r.right), inner: window.innerWidth, docScroll: document.documentElement.scrollWidth, elClipped: el.scrollWidth > el.clientWidth + 1 }; });
    check("s2-ten-items-on-one-node-all-named", b3 && b3.disabled && b3.note === many(names10) && !overflow.missing && overflow.right <= overflow.inner && !overflow.elClipped && overflow.docScroll <= overflow.inner + 1, `${b3?.disabled} | ${overflow.right}/${overflow.inner} doc ${overflow.docScroll} clipped=${overflow.elClipped} | ${(b3?.note ?? "").slice(0, 400)}`);
    await (await removeByCode(qs, page, "B.3")).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(250);
    await shot(page, vp.name, "07-ten-items-one-node.png", "Worksheet: B.3 is used by ten takeoff items, all named in the refusal sentence");

    await context.close(); context = null;
    const real = errors.filter((e) => !/pricing-research|Failed to load resource/.test(e));
    for (const e of real) evidence.browserErrors.push(`${vp.name}: ${e}`);
  } catch (error) {
    run.failure = flat(error instanceof Error ? (error.stack ?? error.message) : error).slice(0, 1500);
    if (page) await shot(page, vp.name, "99-state-at-the-failure.png", "the page where the run stopped").catch(() => {});
    await context?.close().catch(() => {});
  } finally {
    rmSync(dlDir, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------------------------------------------------------
let browser = null, restored = [], setupFailure = null;
try {
  if (evidence.source.changes !== "") throw new Error(`the source is not clean before the run: ${evidence.source.changes}`);
  if (redVariant) { applyBreak(redVariant); await new Promise((r) => setTimeout(r, 2500)); evidence.break.diffWhileBroken = git(["diff", "--stat", "--", "src"]); }
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) await runOne(browser, vp);
} catch (error) { setupFailure = error; }
finally { await browser?.close().catch(() => {}); restored = restoreAll(); await new Promise((r) => setTimeout(r, 1500)); }

evidence.completedAt = new Date().toISOString();
evidence.source.changesAfterRun = gitChanges();
if (redVariant) evidence.break.restored = restored;
const failedIds = (r) => r.checks.filter((c) => !c.pass).map((c) => c.id);
let ok, result;
if (setupFailure) { result = "FAIL"; evidence.failure = String(setupFailure.stack ?? setupFailure).split("\n").slice(0, 6).join("\n"); ok = false; }
else if (!redVariant) {
  ok = evidence.runs.length === viewports.length && evidence.runs.every((r) => !r.failure && failedIds(r).length === 0 && r.checks.length >= 30) && evidence.browserErrors.length === 0 && evidence.source.changes === "" && evidence.source.changesAfterRun === "";
  result = ok ? "PASS" : "FAIL";
} else {
  const must = BREAKS[redVariant].mustFail;
  evidence.break.perRun = evidence.runs.map((r) => ({ name: r.name, failedChecks: failedIds(r), passedChecks: r.checks.filter((c) => c.pass).length, totalChecks: r.checks.length, threw: r.failure }));
  ok = evidence.runs.length === viewports.length && evidence.runs.every((r) => !r.failure && r.checks.length >= 30 && must.every((id) => failedIds(r).includes(id)) && failedIds(r).every((id) => must.includes(id)))
    && restored.length > 0 && restored.every((x) => x.identical) && evidence.source.changesAfterRun === "" && git(["diff", "--stat", "--", "src"]) === "";
  result = ok ? "EXPECTED-RED-CONFIRMED" : "EXPECTED-RED-NOT-CONFIRMED";
}
evidence.result = result;
writeFileSync(join(browserDir, `${outName}.json`), `${JSON.stringify(evidence, null, 2)}\n`);
console.log(`${result} (${evidence.mode}): ${evidence.runs.map((r) => `${r.name} ${r.checks.filter((c) => c.pass).length}/${r.checks.length} passed${failedIds(r).length ? ", failed: " + failedIds(r).join(" ") : ""}${r.failure ? ", THREW: " + r.failure.slice(0, 300) : ""}`).join("; ")}; browser errors ${evidence.browserErrors.length}; source clean after run: ${evidence.source.changesAfterRun === ""}`);
process.exit(ok ? 0 : 1);
