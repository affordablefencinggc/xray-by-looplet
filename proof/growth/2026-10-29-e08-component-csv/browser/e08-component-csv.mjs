// E-08 (third slice): each assembly component has its own columns in the cost-plan package's schedule.csv.
// Headless Chromium, desktop 1280x800 and tablet 834x1112, fresh profile.
// Setup (as in proof/growth/2026-10-29-e08-assembly-rate, not the behaviour under test): the synthetic SC10 job is seeded with one extra
// supplier line (RAIL, each, 12.50), the 5 m wall is bound, and with real clicks and keys the rate gets material, hourly labour, hourly
// plant and three assembly components (Rails, material, 0.5 each per m; Capping crew, labour, 0.1 h per m; Auger, plant, 0.05 h per m);
// cost revision 1 is saved (net 434.56, assembly rate 86.91 per m).
// Under test, with real clicks and keys: the cost plan package is prepared from the saved revision; "Download CSV" gives schedule.csv,
// whose row has three component column groups matching the worksheet's build-up lines, and the assembly rate 86.91; "Download package
// ZIP" gives the package, which reopens in the app as verified (its CSV is rebuilt and compared byte for byte).
//   node e08-component-csv.mjs <base url> [--expect-red] [--tag=name]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { HELPERS, SEED } from "../../2026-10-22-e08-e09-build-up/browser/seed-source.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `e08-csv-red${tag ? "-" + tag : ""}.json` : "e08-csv.json");
const evidence = makeEvidence({ schema: "xray.e08.component-csv/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  fixtures: { seed: "proof/growth/2026-10-22-e08-e09-build-up/browser/seed-source.mjs" },
  sourcePaths: ["src/studio/industries/quantity-surveying/qsPackageExport.ts", "src/studio/industries/quantity-surveying/qsRateBook.ts", "src/studio/industries/quantity-surveying/QSCostPlanPackagePanel.tsx"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const projectId = "job-e08-component-csv", supplierId = "10000000-0000-4000-8000-000000000010";
const anchor = "PLANT-H,Plant per hour,h,100" + String.fromCharCode(92) + "r" + String.fromCharCode(92) + "n";
if (!SEED.includes(anchor)) throw Error("seed anchor missing");
const seed = SEED.replace(anchor, anchor + "RAIL,Rail each,ea,12.5" + String.fromCharCode(92) + "r" + String.fromCharCode(92) + "n");
const expr = (fn, ...args) => "(" + fn.toString() + ")((" + HELPERS + ")()" + args.map((a) => "," + JSON.stringify(a)).join("") + ")";
const ui = (page, fn, ...args) => page.evaluate(expr(fn, ...args));

async function typeText(locator, value) { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.press("Control+A"); await locator.pressSequentially(String(value), { delay: 1 }); }
async function chooseByKeyboard(locator, wanted) {
  const values = await locator.evaluate((el) => [...el.options].filter((o) => !o.disabled).map((o) => o.value));
  if (!values.includes(wanted)) throw Error(`option ${wanted} not offered: ${values.join(",")}`);
  await locator.scrollIntoViewIfNeeded(); await locator.focus();
  for (let i = 0; i < values.length + 1 && (await locator.inputValue()) !== wanted; i++) await locator.press(values.indexOf(wanted) > values.indexOf(await locator.inputValue()) ? "ArrowDown" : "ArrowUp");
  await locator.press("Enter");
  if ((await locator.inputValue()) !== wanted) throw Error(`could not choose ${wanted}`);
}
const field = (page, name) => page.locator("label").filter({ hasText: name }).locator("select, input, textarea").first();
async function pin(page, component, line) {
  await chooseByKeyboard(field(page, `${component} supplier book`), supplierId);
  await chooseByKeyboard(field(page, `${component} supplier revision`), "1");
  await chooseByKeyboard(field(page, `${component} supplier source line`), String(line));
}
const waitSaved = (page) => page.waitForFunction(() => document.querySelector('[data-draft-industry="quantity-surveying"]')?.getAttribute("data-draft-save") === "saved", null, { timeout: 60000 });
const upRow = (page) => page.locator('[data-testid="qs-build-up-QS-WALL-A"]');
const buildUp = (page) => upRow(page).locator("[data-build-up-line]").evaluateAll((els) => els.map((e) => [...e.children].map((c) => c.textContent.trim())));
function csvRows(text) {
  const rows = []; let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') { if (quoted && text[i + 1] === '"') { cell += '"'; i++; } else quoted = !quoted; }
    else if (!quoted && c === ",") { row.push(cell); cell = ""; }
    else if (!quoted && c === "\r" && text[i + 1] === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; i++; }
    else cell += c;
  }
  return rows;
}
const COMPONENTS = [["Rails", "material", 5, "0.5", "One rail for every 2 m of wall."], ["Capping crew", "labour", 3, "0.1", "Six minutes per metre to fit capping."], ["Auger", "plant", 4, "0.05", "Three minutes of auger per metre."]];
const FIELDS = ["", " kind", " units per measured unit", " basis", " quantity", " unit", " net", " markup", " tax", " rate", " currency", " source", " book revision", " source line"];
/** The CSV's assembly columns drawn as a table in a page of the same origin, so the capture shows what a spreadsheet would hold. */
async function captureCsv(context, header, row, vpName, file, kind) {
  const view = await context.newPage();
  await view.goto(baseUrl + "node_modules/pdfjs-dist/package.json", { waitUntil: "domcontentloaded" });
  await view.evaluate(([h, r]) => {
    document.body.replaceChildren(); document.body.style.cssText = "margin:0;padding:12px;background:#fff;font:13px Arial,sans-serif";
    const title = document.createElement("h3"); title.textContent = "schedule.csv - the item row's assembly columns"; title.style.margin = "0 0 8px"; document.body.append(title);
    const table = document.createElement("table"); table.style.cssText = "border-collapse:collapse;width:100%";
    h.forEach((name, i) => { if (!/^(Component \d|Assembly rate|Item$|Net$|Material$|Labour$|Plant$)/.test(name)) return;
      const tr = table.insertRow(); for (const value of [name, r[i]]) { const td = tr.insertCell(); td.textContent = value; td.style.cssText = "border:1px solid #bbb;padding:3px 6px;vertical-align:top"; } });
    document.body.append(table);
  }, [header, row]);
  await shot(view, vpName, file, kind, view.locator("body"));
  await view.close();
}

let browser = null, failure = null;
const failures = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    let context = null, page = null;
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text: clean(text) }); if (!pass) throw Error(`${vp.name}: ${id}: ${clean(text)}`); };
    try {
      const booted = await boot(browser, vp, baseUrl, errors); context = booted.context; page = booted.page;
      // Setup, as in the assembly-rate package.
      await page.evaluate("(" + seed + ")(" + JSON.stringify(projectId) + "," + JSON.stringify(supplierId) + ",\"e08-component-csv-proof\")");
      await page.waitForFunction(() => !!document.querySelector(".industry-workbench"), null, { timeout: 60000 });
      await ui(page, () => {
        document.querySelector(".industry-workbench").open = true;
        const picker = document.querySelector(".industry-picker select");
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(picker, "quantity-surveying");
        picker.dispatchEvent(new Event("change", { bubbles: true }));
      });
      await page.waitForFunction(() => !!document.querySelector('[data-testid="qs-cost-worksheet"]') && document.querySelector('[aria-label="Quantity cost pricing"]')?.getAttribute("aria-disabled") === "false", null, { timeout: 60000 });
      await waitSaved(page);
      await page.waitForFunction(() => !!document.querySelector('[data-testid="qs-entity-select-1"] option[value="run-sc10-a"]:not([disabled])'), null, { timeout: 60000 });
      await ui(page, (u) => u.set("Measured entity 1", "run-sc10-a"));
      await ui(page, (u) => u.click("Calculate classification"));
      await page.waitForFunction(() => document.querySelector('[data-testid="qs-binding-row-QS-WALL-A"]')?.getAttribute("data-binding-status") === "verified", null, { timeout: 60000 });
      await typeText(field(page, "Cost preparer"), "QA estimator");
      await pin(page, "Material", 2);
      await chooseByKeyboard(field(page, "Labour treatment"), "pinned");
      await pin(page, "Labour", 3);
      await typeText(field(page, "Labour basis or exclusion reason"), "Two crew-hours per four measured metres.");
      await typeText(page.getByLabel("Supplier units used per measured unit", { exact: true }), "1.05");
      await typeText(page.getByLabel("Labour hours per measured unit", { exact: true }), "0.5");
      await chooseByKeyboard(page.getByLabel("Plant treatment", { exact: true }), "pinned");
      await pin(page, "Plant", 4);
      await typeText(page.getByLabel("Plant hours per measured unit", { exact: true }), "0.25");
      await typeText(page.getByLabel("Plant basis", { exact: true }), "One excavator hour per four measured metres.");
      for (const [index, [name, kind, line, perUnit, basis]] of COMPONENTS.entries()) {
        await page.getByRole("button", { name: "Add assembly component", exact: true }).click();
        const n = index + 1;
        await typeText(page.getByLabel(`Component ${n} name`, { exact: true }), name);
        await chooseByKeyboard(page.getByLabel(`Component ${n} kind`, { exact: true }), kind);
        await pin(page, `Component ${n}`, line);
        await typeText(page.getByLabel(`Component ${n} supplier units per measured unit`, { exact: true }), perUnit);
        await typeText(page.getByLabel(`Component ${n} basis`, { exact: true }), basis);
      }
      await typeText(field(page, "Material wastage %"), "10");
      await typeText(field(page, "Net cost markup %"), "20");
      await page.getByRole("button", { name: "Save rate revision for QS-WALL-A", exact: true }).click();
      await page.waitForTimeout(800); await waitSaved(page);
      await page.getByRole("button", { name: "Save immutable cost revision 1", exact: true }).click();
      await page.waitForFunction(() => document.querySelector('[data-testid="qs-cost-history"]')?.textContent.startsWith("1 recorded cost revision"), null, { timeout: 30000 });
      await waitSaved(page);
      const lines = await buildUp(page);
      note("setup-assembly-saved-as-cost-revision-1", JSON.stringify(lines), lines.length === 6);

      // Under test: the package and its CSV.
      const panel = page.locator('section[aria-label="Cost plan package"]');
      await panel.scrollIntoViewIfNeeded();
      // The cost revision was saved at the real time just now, and neither the delivery nor the transmittal may predate it.
      const stamp = (minutes) => new Date(Date.now() + minutes * 60000).toISOString().replace(/\.\d{3}Z$/, "Z");
      const deliveryCreated = stamp(1), transmittalCreated = stamp(2);
      for (const [label, value] of [["Cost plan title", "Synthetic wall cost plan"], ["Transmittal reference", "CP-E08"], ["Revision label", "Revision 1"], ["Prepared by", "QA estimator"],
        ["Intended recipient", "QA reviewer"], ["Purpose", "Assembly CSV check"], ["Transmittal created at", transmittalCreated]]) await typeText(panel.getByLabel(label, { exact: true }), value);
      for (const [label, value] of [["Basis of estimate", "Synthetic measured wall."], ["Assumptions", "None"], ["Exclusions", "None"]]) await typeText(panel.getByLabel(label, { exact: true }), value);
      await panel.locator("summary", { hasText: "Delivery identity and review record" }).click();
      await typeText(panel.getByLabel("Delivery identifier", { exact: true }), "delivery-e08-csv");
      await chooseByKeyboard(panel.locator("label").filter({ hasText: "Delivery state" }).locator("select"), "saved-draft");
      await typeText(panel.getByLabel("Delivery created at", { exact: true }), deliveryCreated);
      await panel.getByRole("button", { name: "Prepare package from saved revision", exact: true }).click();
      const prepared = page.locator('section[aria-label="Prepared cost package"]'); await prepared.waitFor({ timeout: 60000 });
      await prepared.scrollIntoViewIfNeeded(); await shot(page, vp.name, "01-package-prepared.png", "the cost plan package prepared from cost revision 1, with Download package ZIP, PDF and CSV");
      const [csvDownload] = await Promise.all([page.waitForEvent("download"), prepared.getByRole("button", { name: "Download CSV", exact: true }).click()]);
      const csvText = readFileSync(await csvDownload.path(), "utf8"), rows = csvRows(csvText), header = rows[0], row = rows[1], col = (name) => header.indexOf(name);
      evidence.exports.push({ viewport: vp.name, name: csvDownload.suggestedFilename(), bytes: Buffer.byteLength(csvText), check: "the item row's assembly columns read back" });
      await captureCsv(context, header, row, vp.name, "02-schedule-csv-assembly-columns.png", "schedule.csv, the item row's assembly columns as a spreadsheet holds them");
      const group = (n) => FIELDS.map((f) => row[col(`Component ${n}${f}`)]);
      const groups = [1, 2, 3].map(group);
      // The worksheet's build-up rows: label / kind / quantity unit / net / markup / tax.
      const fromWorksheet = lines.slice(3).map((l) => [l[0], l[2].split(" ")[0], l[2].split(" ")[1], l[3].replace("AUD ", ""), l[4].replace("AUD ", ""), l[5].replace("AUD ", "")]);
      const fromCsv = groups.map((g) => [g[0], g[4], g[5], g[6], g[7], g[8]]);
      note("three-component-column-groups-match-the-worksheet-build-up", `${JSON.stringify(fromCsv)} vs ${JSON.stringify(fromWorksheet)}`,
        header.filter((h) => /^Component \d+$/.test(h)).length === 3 && JSON.stringify(fromCsv) === JSON.stringify(fromWorksheet));
      note("each-group-names-its-kind-units-basis-and-source", JSON.stringify(groups.map((g) => [g[1], g[2], g[3], g[9], g[10], g[12], g[13]])),
        JSON.stringify(groups.map((g) => [g[1], g[2], g[3], g[13]])) === JSON.stringify(COMPONENTS.map(([, kind, line, perUnit, basis]) => [kind, perUnit, basis, String(line)]))
        && groups.every((g) => g[10] === "AUD" && g[12] === "1" && g[11] === row[col("Material source reference")]) && JSON.stringify(groups.map((g) => g[9])) === JSON.stringify(["12.5", "40", "100"]));
      note("the-assembly-rate-and-net", `${row[col("Assembly rate (net per measured unit)")]} per m, net ${row[col("Net")]}`, row[col("Assembly rate (net per measured unit)")] === "86.91" && row[col("Net")] === "434.56");

      // The package reopens as verified: its CSV is rebuilt and compared byte for byte.
      const [zipDownload] = await Promise.all([page.waitForEvent("download"), prepared.getByRole("button", { name: "Download package ZIP", exact: true }).click()]);
      const zipBytes = readFileSync(await zipDownload.path());
      evidence.exports.push({ viewport: vp.name, name: zipDownload.suggestedFilename(), bytes: zipBytes.length, check: "reopened in the app" });
      const reopen = page.locator('section[aria-label="Reopen cost package"]');
      await reopen.locator('input[type="file"]').setInputFiles({ name: zipDownload.suggestedFilename(), mimeType: "application/zip", buffer: zipBytes });
      const verified = page.locator('[aria-label="Verified package file hashes"]');
      await verified.waitFor({ timeout: 60000 }).catch(() => {});
      const verifiedFiles = (await verified.count()) ? await verified.locator("tbody tr th, tbody tr td:first-child").evaluateAll((els) => els.map((e) => e.textContent.trim())) : [];
      const reopenError = clean(await reopen.locator('[role="alert"]').first().innerText().catch(() => ""));
      note("the-package-reopens-as-verified", `${JSON.stringify(verifiedFiles)} | ${reopenError}`, verifiedFiles.includes("schedule.csv") && !reopenError);
      await verified.scrollIntoViewIfNeeded().catch(() => {}); await shot(page, vp.name, "03-package-reopened.png", "the downloaded package reopened: every file verified, schedule.csv included");
      await context.close();
      const real = errors.filter((e) => !/pricing-research|Failed to load resource|get-session/.test(e));
      if (real.length) throw Error(`${vp.name}: browser errors: ${real.slice(0, 3).join(" | ")}`);
    } catch (error) {
      run.failure = clean(error instanceof Error ? error.message : error); failures.push(run.failure);
      if (page) await shot(page, vp.name, "99-state-at-the-failing-check.png", "the page at the check that failed").catch(() => {});
      await context?.close().catch(() => {});
    }
  }
  if (failures.length) throw Error(failures.map((m) => m.slice(0, 700)).join(" || "));
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `E-08 CSV red run failed as expected: ${evidence.failure}` : "E-08 CSV red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`E-08 CSV PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
