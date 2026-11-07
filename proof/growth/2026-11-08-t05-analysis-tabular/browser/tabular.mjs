// I-09: the Design exports as typed tables. Headless Chromium, real clicks and real downloads, fresh profile per size (desktop 1280x800, tablet 834x1112).
//   1. Design > Architectural workspace > Load demonstration. A wall is renamed (Materials & cost > its Brickwork row > Wall name) to text a spreadsheet would run.
//   2. Door & window schedule: Export schedule CSV and Export schedule XLSX. Materials & cost: Export quantities CSV and Export quantities XLSX.
//   3. Each downloaded file is read back: the CSV with a spreadsheet engine (SheetJS) and a CSV parser, the XLSX with SheetJS and the app's own workbook reader.
//   node tabular.mjs <base url> [--expect-red] [--tag=name]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import * as XLSX from "xlsx";
import { boot, clean, finish, makeEvidence, repoRootOf, sha, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `tabular-red${tag ? "-" + tag : ""}.json` : "tabular.json");
const evidence = makeEvidence({ schema: "xray.i09.tabular/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/tabular.ts", "src/studio/tabularXlsx.ts", "src/studio/architect/designTables.ts", "src/studio/architect/ArchitectWorkspace.tsx"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const HOSTILE = '=HYPERLINK("http://example.invalid","open")';
const { readPriceWorkbook } = await import("../../../../src/studio/pricing/priceWorkbook.ts");

const openDesign = async (page) => {
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click(); await page.waitForTimeout(1200);
};
const download = async (page, name) => {
  const button = page.getByRole("button", { name, exact: true });
  await button.scrollIntoViewIfNeeded();
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), button.click()]);
  return { bytes: readFileSync(await dl.path()), filename: dl.suggestedFilename() };
};
const csvSheet = (bytes) => XLSX.read(bytes.toString("utf8"), { type: "string" }).Sheets.Sheet1;
const xlsxSheet = (bytes) => { const book = XLSX.read(bytes, { type: "array", cellFormula: true }); return { names: book.SheetNames, sheet: book.Sheets[book.SheetNames[0]] }; };

let browser = null, failure = null;
const failures = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [], files: [] }; evidence.runs.push(run);
    let context = null, page = null;
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text: clean(text) }); if (!pass) throw Error(`${vp.name}: ${id}: ${clean(text)}`); };
    try {
      const booted = await boot(browser, vp, baseUrl, errors); context = booted.context; page = booted.page;
      await openDesign(page);
      await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(2500);
      await page.getByRole("button", { name: "Materials & cost" }).click(); await page.locator("section.arch-assembly").waitFor(); await page.waitForTimeout(500);
      const row = page.locator(".arch-table-scroll tbody tr").filter({ hasText: "Brickwork" }).first();
      await row.scrollIntoViewIfNeeded(); await row.click();
      const nameField = page.getByLabel("Wall name").first();
      await nameField.waitFor(); await nameField.scrollIntoViewIfNeeded(); await nameField.click(); await page.keyboard.press("Control+A"); await page.keyboard.type(HOSTILE); await page.keyboard.press("Tab"); await page.waitForTimeout(800);

      // Quantities (selecting the row opened the drawing studio with the inspector; go back to the table).
      await page.getByRole("button", { name: "Materials & cost" }).click(); await page.locator("section.arch-assembly").waitFor(); await page.waitForTimeout(500);
      const qcsv = await download(page, "Export quantities CSV"), qxlsx = await download(page, "Export quantities XLSX");
      run.files.push({ name: qcsv.filename, bytes: qcsv.bytes.length, sha256: sha(qcsv.bytes) }, { name: qxlsx.filename, bytes: qxlsx.bytes.length, sha256: sha(qxlsx.bytes) });
      const qc = csvSheet(qcsv.bytes);
      note("quantities-csv-header-declares-units", `${qc.A1.v} | ${qc.B1.v} | ${qc.C1.v} | ${qc.D1.v}`, qc.A1.v === "Design material" && qc.B1.v === "Net area (m2)" && qc.C1.v === "Material volume (m3)" && qc.D1.v === "Weight (kg)");
      const hostileRow = Object.keys(qc).find((k) => /^A\d+$/.test(k) && String(qc[k].v).includes("HYPERLINK"));
      note("quantities-csv-hostile-name-is-text-with-a-guard", `${hostileRow}: ${JSON.stringify(qc[hostileRow]?.v)} type ${qc[hostileRow]?.t} formula ${qc[hostileRow]?.f}`,
        !!hostileRow && qc[hostileRow].t === "s" && qc[hostileRow].f === undefined && String(qc[hostileRow].v).startsWith("'=HYPERLINK"));
      note("quantities-csv-numbers-are-numbers-and-unknown-weight-is-empty", `B2 ${qc.B2?.t}:${qc.B2?.v} D2 ${JSON.stringify(qc.D2)}`, qc.B2?.t === "n" && qc.B2.v > 0 && qc.D2 === undefined && !qcsv.bytes.toString("utf8").includes("Unknown"));
      const qx = xlsxSheet(qxlsx.bytes);
      const xHostile = Object.keys(qx.sheet).find((k) => /^A\d+$/.test(k) && String(qx.sheet[k].v).includes("HYPERLINK"));
      note("quantities-xlsx-is-a-workbook-with-typed-cells-and-the-hostile-name-exactly-as-typed", `${qx.names} | ${xHostile}: ${JSON.stringify(qx.sheet[xHostile]?.v)} t=${qx.sheet[xHostile]?.t} f=${qx.sheet[xHostile]?.f} | B2 ${qx.sheet.B2?.t}:${qx.sheet.B2?.v}`,
        qx.names[0] === "Design quantities" && qx.sheet[xHostile]?.v === `Wall 1 / Brickwork`.replace("Wall 1", HOSTILE) && qx.sheet[xHostile].t === "s" && qx.sheet[xHostile].f === undefined && qx.sheet.B2?.t === "n" && Math.abs(qx.sheet.B2.v - qc.B2.v) < 1e-9);
      const read = readPriceWorkbook(new Uint8Array(qxlsx.bytes));
      note("the-apps-own-workbook-reader-reads-it-with-no-formula", `sheets ${read.sheets.length} formulaCells ${read.sheets[0].formulaCells} rows ${read.sheets[0].rows.length}`, read.sheets[0].formulaCells === 0 && read.sheets[0].rows.length >= 2);
      await page.getByRole("button", { name: "Export quantities XLSX", exact: true }).scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
      await shot(page, vp.name, "01-quantities-csv-and-xlsx-buttons.png", "Materials & cost with Export quantities CSV and Export quantities XLSX; the first wall renamed to a formula-looking name");

      // Opening schedule.
      await page.getByRole("button", { name: "Door & window schedule" }).click(); await page.waitForTimeout(800);
      const scsv = await download(page, "Export schedule CSV"), sxlsx = await download(page, "Export schedule XLSX");
      run.files.push({ name: scsv.filename, bytes: scsv.bytes.length, sha256: sha(scsv.bytes) }, { name: sxlsx.filename, bytes: sxlsx.bytes.length, sha256: sha(sxlsx.bytes) });
      const sc = csvSheet(scsv.bytes), sx = xlsxSheet(sxlsx.bytes).sheet;
      note("schedule-csv-header-and-numeric-sizes", `${sc.E1.v} ${sc.F1.v} ${sc.G1.v} ${sc.H1.v} | E2 ${sc.E2.t}:${sc.E2.v}`, sc.E1.v === "Width (mm)" && sc.H1.v === "Head (mm)" && sc.E2.t === "n");
      const hostHostile = Object.keys(sc).find((k) => /^D\d+$/.test(k) && String(sc[k].v).includes("HYPERLINK"));
      note("schedule-csv-host-name-guarded", `${hostHostile}: ${JSON.stringify(sc[hostHostile]?.v)}`, !!hostHostile && String(sc[hostHostile].v).startsWith("'=HYPERLINK") && sc[hostHostile].f === undefined);
      note("schedule-xlsx-typed", `E2 ${sx.E2.t}:${sx.E2.v} H2 ${sx.H2.t}:${sx.H2.v}`, sx.E2.t === "n" && sx.E2.v === sc.E2.v && sx.H2.t === "n");
      await page.getByRole("button", { name: "Export schedule XLSX", exact: true }).scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
      await shot(page, vp.name, "02-schedule-csv-and-xlsx-buttons.png", "Door and window schedule with Export schedule CSV and Export schedule XLSX; the host column shows the renamed wall");

      await context.close();
      if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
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
if (red) { console.log(failure ? `Tabular red run failed as expected: ${evidence.failure}` : "Tabular red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`Tabular PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
