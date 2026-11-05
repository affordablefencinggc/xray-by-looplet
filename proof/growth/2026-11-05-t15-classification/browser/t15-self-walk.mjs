// T-15 self-walk beyond the main journey (wk-t15, 2026-11-05): two classifications with the same code and label, and the code of a classification
// that takeoff items use being blanked. Look at what the takeoff reports and what the worksheet refuses. Headless Chromium, both sizes, real clicks.
// Setup: the same synthetic SC10 job as t15-whole-sentence.mjs (two runs, 5 m and 4 m).
//   node t15-self-walk.mjs [baseUrl]      writes self-walk.json, runs-self-walk/ and exports-self-walk/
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
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8124/";
const sha = (v) => createHash("sha256").update(v).digest("hex");
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30000 }).trim(); } catch (e) { return `git failed: ${e.message}`; } };
const flat = (s) => clean(String(s ?? "").replace(/\u00a0/g, " ")).replace(/\s+/g, " ").trim();
const evidence = { schema: "xray.t15.self-walk/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), branch: git(["rev-parse", "--abbrev-ref", "HEAD"]), changes: git(["status", "--porcelain", "--untracked-files=all", "--", ".", `:(exclude)${packageRel}`]) },
  harness: { file: "browser/t15-self-walk.mjs", sha256: sha(readFileSync(import.meta.filename)) }, runs: [], screenshots: [], browserErrors: [] };
const shot = shotWriter({ packageDir, evidence, red: true, redDir: "runs-self-walk" });
const projectId = "job-t15-self-walk", supplierId = "10000000-0000-4000-8000-000000000016";

async function typeText(locator, value) { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.press("Control+A"); await locator.pressSequentially(String(value), { delay: 1 }); }
async function chooseByKeyboard(locator, wanted) {
  const values = await locator.evaluate((el) => [...el.options].filter((o) => !o.disabled).map((o) => o.value));
  if (!values.includes(wanted)) throw Error(`option ${wanted} not offered: ${values.join(",")}`);
  await locator.scrollIntoViewIfNeeded(); await locator.focus();
  for (let i = 0; i < values.length + 1 && (await locator.inputValue()) !== wanted; i++) await locator.press(values.indexOf(wanted) > values.indexOf(await locator.inputValue()) ? "ArrowDown" : "ArrowUp");
  await locator.press("Enter"); await locator.evaluate((el) => el.blur());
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
  const section = page.locator('section[aria-label="Takeoff items"]'); await section.waitFor({ timeout: 60000 }); return section;
}
const residue = (section) => section.locator("[data-classification-residue]").innerText().then(flat);
const rollups = (section) => section.locator("tr[data-classification-node]").evaluateAll((rows) => rows.map((r) => [r.getAttribute("data-classification-node"), r.querySelector("[data-itemcount]")?.textContent.trim() ?? r.children[1].textContent.trim(), r.querySelector("[data-direct]").textContent.trim(), r.querySelector("[data-rollup]").textContent.trim()]));
const center = async (section) => { await section.locator("[data-classification-residue]").evaluate((el) => el.scrollIntoView({ block: "center" })); await section.page().waitForTimeout(250); };
const guardState = (page) => page.evaluate(() => {
  const root = document.querySelector('[data-draft-industry="quantity-surveying"]');
  return [...root.querySelectorAll('button[aria-label^="Remove classification "]')].map((b) => {
    const row = b.closest(".industry-fields");
    const code = [...row.querySelectorAll("label")].find((l) => /^Classification code/.test(l.textContent.trim()))?.querySelector("input")?.value ?? "";
    const label = [...row.querySelectorAll("label")].find((l) => /^Classification label/.test(l.textContent.trim()))?.querySelector("input")?.value ?? "";
    const note = row.querySelector("[data-classification-in-use]");
    return { code, label, disabled: b.disabled, note: note ? note.textContent.replace(/\s+/g, " ").trim() : null };
  });
});
function parseCsv(text) {
  const rows = []; let row = [], field = "", quoted = false; text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) { const ch = text[i];
    if (quoted) { if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false; } else field += ch; }
    else if (ch === '"') quoted = true; else if (ch === ",") { row.push(field); field = ""; } else if (ch === "\r") { /* dropped */ }
    else if (ch === "\n") { row.push(field); rows.push(row); row = []; field = ""; } else field += ch; }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows;
}

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks: [], observations: [], failure: null }; evidence.runs.push(run);
    const check = (id, pass, detail = "") => run.checks.push({ id, pass: Boolean(pass), detail: flat(detail).slice(0, 1500) });
    const dlDir = mkdtempSync(join(tmpdir(), "xray-t15-sw-"));
    let context = null, page = null;
    try {
      const booted = await boot(browser, vp, baseUrl, errors); context = booted.context; page = booted.page;
      await page.evaluate("(" + SEED + ")(" + JSON.stringify(projectId) + "," + JSON.stringify(supplierId) + ",\"t15-self-walk\")");
      await page.evaluate(async (id) => { const { industryDraftKey } = await import("/src/studio/industries/draftStorage.ts"); localStorage.removeItem(industryDraftKey(id)); }, projectId);
      // Two items, one run each.
      let section = await openTakeoff(page);
      for (const name of ["Wall one", "Wall two"]) { await typeText(section.getByPlaceholder("e.g. Boundary fence"), name); await section.getByRole("button", { name: "Add item", exact: true }).click(); await page.waitForTimeout(450); }
      for (const [measured, item] of [["Measured wall A", "Wall one"], ["Measured wall B", "Wall two"]]) {
        const select = section.getByLabel(`Item for ${measured}`, { exact: true }); await chooseByKeyboard(select, await optionValue(select, `^${item}$`)); await page.waitForTimeout(450);
      }
      // Two classifications with the SAME code and label, both top level.
      let qs = await openWorksheet(page);
      await typeText(qs.getByLabel("Hierarchy name", { exact: true }), "Duplicate codes"); await typeText(qs.getByLabel("Hierarchy revision", { exact: true }), "R1");
      for (const n of [1, 2]) {
        await qs.getByRole("button", { name: "Add classification", exact: true }).click(); await page.waitForTimeout(250);
        await typeText(qs.getByLabel(`Classification code ${n}`, { exact: true }), "X.1"); await typeText(qs.getByLabel(`Classification label ${n}`, { exact: true }), "Twin");
      }
      await page.waitForTimeout(600); await waitSaved(page);
      section = await openTakeoff(page);
      for (const [item, which] of [["Wall one", 0], ["Wall two", 1]]) {
        const select = section.getByLabel(`Classification for ${item}`, { exact: true });
        const values = await select.evaluate((el) => [...el.options].filter((o) => o.value).map((o) => o.value));
        await chooseByKeyboard(select, values[which]); await page.waitForTimeout(550);
      }
      const text = await residue(section), roll = await rollups(section);
      run.observations.push({ id: "twin-codes-takeoff", detail: flat(`${text} | ${JSON.stringify(roll)}`) });
      check("d1-twin-codes-each-item-has-its-own-row-and-the-sum-is-right", text === "Every measured quantity is classified: 2 of 2 measured items, no unclassified residue." && roll.length === 2 && roll.map((r) => r[3]).join(",") === "5.00 m,4.00 m", `${text} | ${JSON.stringify(roll)}`);
      await center(section);
      await shot(page, vp.name, "01-twin-codes-takeoff.png", "Takeoff: two classifications with the same code and label each carry their own item and quantity");
      // The CSV: both items read the same code and path, which is the honest limit of identical codes.
      const [dl] = await Promise.all([page.waitForEvent("download"), section.getByRole("button", { name: "Download summary CSV", exact: true }).click()]);
      const csvPath = join(dlDir, "summary.csv"); await dl.saveAs(csvPath);
      const keep = join(packageDir, "exports-self-walk", vp.name); mkdirSync(keep, { recursive: true }); copyFileSync(csvPath, join(keep, "twin-codes-summary.csv"));
      const rows = parseCsv(readFileSync(csvPath, "utf8")), h = rows[0];
      const cells = rows.slice(1).filter((r) => r[h.indexOf("Sheet")] === "all").map((r) => [r[h.indexOf("Item")], r[h.indexOf("ClassificationCode")], r[h.indexOf("ClassificationPath")]]);
      run.observations.push({ id: "twin-codes-csv", detail: JSON.stringify(cells) });
      check("d2-twin-codes-csv-rows-carry-code-and-path", JSON.stringify(cells) === JSON.stringify([["Wall one", "X.1", "X.1 Twin"], ["Wall two", "X.1", "X.1 Twin"]]), JSON.stringify(cells));
      // The worksheet refuses each twin and names ITS item.
      qs = await openWorksheet(page);
      let guard = await guardState(page);
      const twoSentences = guard.map((g) => g.note);
      check("d3-twin-codes-each-refusal-names-its-own-item", guard.every((g) => g.disabled) && twoSentences[0]?.startsWith("Takeoff item Wall one uses") && twoSentences[1]?.startsWith("Takeoff item Wall two uses"), JSON.stringify(guard));
      // Blank the code of the first twin (an item uses it): the item can no longer be counted as classified, the report says so.
      const codeField = qs.getByLabel("Classification code 1", { exact: true }); await codeField.scrollIntoViewIfNeeded(); await codeField.click(); await codeField.press("Control+A"); await codeField.press("Backspace"); await page.waitForTimeout(600); await waitSaved(page);
      guard = await guardState(page);
      check("d4-blanking-a-used-code-still-leaves-remove-refused", guard[0].code === "" && guard[0].disabled && guard[0].note?.startsWith("Takeoff item Wall one uses"), JSON.stringify(guard));
      section = await openTakeoff(page); await page.waitForTimeout(600);
      const text2 = await residue(section), warn = (await section.locator("small.takeoff-warning").allInnerTexts()).map(flat);
      run.observations.push({ id: "blank-code-takeoff", detail: flat(`${text2} | ${warn.join(" ; ")}`) });
      check("d5-blank-code-on-a-used-node-is-counted-as-residue-with-the-reason", /^Unclassified residue: 1 measured item is not classified \(Wall one, 5\.00 m\), and 0 measurements belong to no item\. 1 of 2 measured items are classified\.$/.test(text2) && warn.some((w) => w.includes("cannot be used: This classification has no code or label yet.")), `${text2} | ${warn.join(" ; ")}`);
      await center(section);
      await shot(page, vp.name, "02-blank-code-takeoff.png", "Takeoff after the code of a used classification was blanked: the item is counted as residue and the reason is given");
      await context.close(); context = null;
      for (const e of errors.filter((x) => !/pricing-research|Failed to load resource/.test(x))) evidence.browserErrors.push(`${vp.name}: ${e}`);
    } catch (error) {
      run.failure = flat(error instanceof Error ? (error.stack ?? error.message) : error).slice(0, 1500);
      if (page) await shot(page, vp.name, "99-state-at-the-failure.png", "the page where the run stopped").catch(() => {});
      await context?.close().catch(() => {});
    } finally { rmSync(dlDir, { recursive: true, force: true }); }
  }
} catch (error) { failure = error; }
finally { await browser?.close().catch(() => {}); }
evidence.completedAt = new Date().toISOString();
evidence.source.changesAfterRun = git(["status", "--porcelain", "--untracked-files=all", "--", ".", `:(exclude)${packageRel}`]);
const failed = (r) => r.checks.filter((c) => !c.pass).map((c) => c.id);
const ok = !failure && evidence.runs.length === 2 && evidence.runs.every((r) => !r.failure && failed(r).length === 0 && r.checks.length === 5) && evidence.browserErrors.length === 0 && evidence.source.changes === "" && evidence.source.changesAfterRun === "";
evidence.result = ok ? "PASS" : "FAIL"; if (failure) evidence.failure = String(failure.stack ?? failure).split("\n").slice(0, 5).join("\n");
writeFileSync(join(browserDir, "self-walk.json"), `${JSON.stringify(evidence, null, 2)}\n`);
console.log(`${evidence.result} (self-walk): ${evidence.runs.map((r) => `${r.name} ${r.checks.filter((c) => c.pass).length}/${r.checks.length}${failed(r).length ? " failed: " + failed(r).join(" ") : ""}${r.failure ? " THREW: " + r.failure.slice(0, 250) : ""}`).join("; ")}; browser errors ${evidence.browserErrors.length}`);
process.exit(ok ? 0 : 1);
