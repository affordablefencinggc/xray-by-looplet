// Chrome-walk defects H-08 and H-11 (desktop): the plumbing result tables were clipped by the right panel. Every result table must stay
// inside the workbench column and keep all its columns reachable by scrolling, at desktop 1280x800 and tablet 834x1112, with real pointer events.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const evidence = {
  schema: "xray.plumbing.table-fit/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: {
    commit: git(["rev-parse", "HEAD"]),
    srcChanges: git(["status", "--porcelain", "--", "src/studio/industries/plumbing"]),
  },
  input: "Playwright locator clicks, which dispatch trusted mouse events (pointerType mouse) at the control's position; no touch or tap events; an isolated on-disk persistent profile in installed Chrome",
  runs: [], browserErrors: [],
};

const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name);
  mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-plumbing-scroll-cue-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, {
    headless: true, channel: "chrome", viewport: spec.viewport, acceptDownloads: true,
    args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
  });
  const page = context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(20_000);
  page.on("console", (m) => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, detail) => run.checks.push({ id, pass: true, ...detail });
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  const shot = async (file, label, target) => {
    if (target) { await target.evaluate((e) => e.scrollIntoView({ block: "start" })); await page.waitForTimeout(250); }
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.waitForTimeout(200); };
  const addRow = async (buttonName, legend) => {
    await press(form.getByRole("button", { name: buttonName, exact: true }));
    const added = form.locator(`fieldset:has(> legend:text-is("${legend}"))`);
    await added.waitFor({ timeout: 20_000 });
    return added;
  };
  const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.fill(value); await page.waitForTimeout(80); };
  const operand = async (scope, label, value) => {
    await fill(scope.getByLabel(label, { exact: true }), value);
    await fill(scope.getByLabel(`${label} source reference`, { exact: true }), "QA synthetic plumbing basis");
  };

  await page.goto(baseUrl);
  await settle();
  await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
  const workbench = page.locator(".industry-workbench");
  await workbench.waitFor({ timeout: 20_000 });
  await press(workbench.locator("> summary"));
  await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("plumbing");
  const form = workbench.locator("form.industry-form");
  await form.waitFor();
  const section = (legend) => form.locator(`fieldset:has(> legend:text-is("${legend}"))`);

  // 1. A process service whose consumer needs a different fluid.
  const service = section("Process service");
  await fill(service.getByLabel("Service fluid", { exact: true }), "heating water");
  await operand(service, "Supply pressure (kPa)", "6");
  await operand(service, "Supply temperature (C)", "80");
  await operand(service, "Fluid density (kg/m3)", "950");
  const processBranch = await addRow("Add process branch", "Process branch 1");
  await fill(processBranch.getByLabel("Branch id", { exact: true }), "PB-1");
  await fill(processBranch.getByLabel("Material", { exact: true }), "steel");
  await operand(processBranch, "Nominal diameter (mm)", "50");
  await operand(processBranch, "Length (m)", "20");
  await operand(processBranch, "Pressure drop per metre (kPa/m)", "0.1");
  await operand(processBranch, "Maximum velocity (m/s)", "3");
  await operand(processBranch, "Allowable pressure (kPa)", "10");
  await operand(processBranch, "Allowable temperature (C)", "90");
  const processConsumer = await addRow("Add process consumer", "Process consumer 1");
  await fill(processConsumer.getByLabel("Consumer id", { exact: true }), "CN-1");
  await fill(processConsumer.getByLabel("Branch id", { exact: true }), "PB-1");
  await fill(processConsumer.getByLabel("Fluid", { exact: true }), "chilled water");
  await operand(processConsumer, "Demand (m3/h)", "12");
  await operand(processConsumer, "Minimum supply pressure (kPa)", "2");
  await operand(processConsumer, "Allowable pressure (kPa)", "10");
  await operand(processConsumer, "Allowable temperature (C)", "90");

  // 2. A reference case the engine does not match.
  const reference = await addRow("Add reference case", "Reference case 1");
  await fill(reference.getByLabel("Case id", { exact: true }), "RC-1");
  await fill(reference.getByLabel("Description", { exact: true }), "QA synthetic published case");
  await operand(reference, "Fluid density (kg/m3)", "1000");
  await operand(reference, "Gravity (m/s2)", "9.81");
  await operand(reference, "Computed flow (L/s)", "5");
  await operand(reference, "Computed pressure drop (kPa)", "10");
  await operand(reference, "Reference flow (L/s)", "5.4");
  await operand(reference, "Reference head loss (m)", "1");
  await operand(reference, "Reference operating point (L/s)", "6");
  await operand(reference, "Flow tolerance (%)", "1");
  await operand(reference, "Head loss tolerance (%)", "1");

  // 3. An outlet over its stated capacity.
  const outletSection = section("Outlet capacity");
  await operand(outletSection, "Design rainfall intensity (mm/h)", "45");
  const outlet = await addRow("Add outlet", "Outlet 1");
  await fill(outlet.getByLabel("Outlet id", { exact: true }), "OUT-2");
  await operand(outlet, "Outlet capacity (m3/s)", "1");
  const catchment = outlet.locator('fieldset:has(> legend:text-is("Outlet 1 catchment 1"))');
  await fill(catchment.getByLabel("Catchment id", { exact: true }), "RC-2");
  await operand(catchment, "Catchment area (m2)", "120");

  // 4. A support run whose design count disagrees with the spacing.
  const support = await addRow("Add support run", "Support run 1");
  await fill(support.getByLabel("Run id", { exact: true }), "PR-2");
  await fill(support.getByLabel("Material", { exact: true }), "Copper");
  await operand(support, "Nominal diameter (mm)", "22");
  await operand(support, "Run length (m)", "30");
  await operand(support, "Maximum support spacing (m)", "3");
  await operand(support, "Bare pipe length (m)", "30");
  await operand(support, "Insulation length (m)", "12");
  await operand(support, "Designed support count", "11");

  await shot("fit-00-inputs.png", "Plumbing services worksheet inputs", form);

  await press(form.getByRole("button", { name: "Calculate plumbing draft", exact: true }));
  const result = form.locator('section[aria-label="Plumbing draft result"]');
  await result.waitFor({ timeout: 20_000 });
  // H-08 and H-11: every result table must sit inside the workbench column and keep all its columns reachable.
  const fit = await result.evaluate((root) => {
    const limit = root.closest(".industry-workbench").getBoundingClientRect().right;
    return [...root.querySelectorAll(".industry-table-wrap")].map((wrap) => {
      const box = wrap.getBoundingClientRect();
      const heads = [...wrap.querySelectorAll("th")];
      wrap.scrollLeft = wrap.scrollWidth;
      const after = wrap.getBoundingClientRect();
      const last = heads.length ? heads[heads.length - 1].getBoundingClientRect() : null;
      return {
        headers: heads.map((th) => th.textContent.trim()),
        wrapRight: Math.round(box.right), limit: Math.round(limit),
        scrolls: wrap.scrollWidth > wrap.clientWidth + 1,
        lastHeaderInside: last ? last.right <= after.right + 1 : true,
      };
    });
  });
  const outletTable = fit.find((t) => t.headers.some((h) => /utilisation/i.test(h)));
  const supportTable = fit.find((t) => t.headers.some((h) => /support count/i.test(h)));
  assert.ok(outletTable, "the outlet table is present: " + JSON.stringify(fit.map((t) => t.headers)));
  assert.ok(supportTable, "the support table is present");
  for (const table of fit) assert.ok(table.wrapRight <= table.limit + 1, "a table stays inside the workbench column: " + JSON.stringify(table));
  for (const table of [outletTable, supportTable]) assert.equal(table.lastHeaderInside, true, "the last column can be scrolled into view: " + JSON.stringify(table));
  check("tables-fit-and-reachable", { tables: fit.length, outlet: outletTable, support: supportTable });

  // H-11 re-walk: a table that scrolls says so while columns are hidden, and stops saying so at the end or when it fits.
  const cue = await result.evaluate(async (root) => {
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const out = [];
    for (const wrap of root.querySelectorAll(".industry-table-wrap")) {
      wrap.scrollLeft = 0; await wait(200);
      // The cue ignores overflow of a few pixels (nothing is hidden by it): same 8 px tolerance as src/studio/scrollCue.ts.
      const overflow = wrap.scrollWidth > wrap.clientWidth + 8;
      const hint = wrap.nextElementSibling && wrap.nextElementSibling.matches("[data-scroll-hint]") ? wrap.nextElementSibling : null;
      const before = { overflow, hint: !!hint, hintVisible: hint ? hint.getBoundingClientRect().height > 0 : false, hintText: hint ? hint.textContent : null, attr: wrap.dataset.moreColumns ?? null, shadow: getComputedStyle(wrap).boxShadow !== "none" };
      wrap.scrollLeft = wrap.scrollWidth; await wait(200);
      out.push({ ...before, hintAtEnd: !!(wrap.nextElementSibling && wrap.nextElementSibling.matches("[data-scroll-hint]")), attrAtEnd: wrap.dataset.moreColumns ?? null });
    }
    return out;
  });
  const overflowing = cue.filter((c) => c.overflow);
  if (spec.name.startsWith("desktop")) assert.ok(overflowing.length >= 1, "at desktop at least one result table overflows its column: " + JSON.stringify(cue.map((c) => c.overflow)));
  for (const c of overflowing) {
    assert.equal(c.hint && c.hintVisible, true, "an overflowing table shows the scroll hint: " + JSON.stringify(c));
    assert.match(c.hintText, /Scroll sideways/);
    assert.equal(c.attr, "right");
    assert.equal(c.shadow, true, "an overflowing table has the edge shadow");
    assert.equal(c.hintAtEnd, false, "the hint goes away at the last column: " + JSON.stringify(c));
    assert.equal(c.attrAtEnd, null);
  }
  for (const c of cue.filter((x) => !x.overflow)) assert.deepEqual([c.hint, c.attr], [false, null], "a table that fits shows no cue: " + JSON.stringify(c));
  check("scroll-cue", { tables: cue.length, overflowing: overflowing.length });
  const firstOverflow = result.locator(".industry-table-wrap").nth(cue.findIndex((c) => c.overflow));
  if (overflowing.length) {
    await firstOverflow.evaluate((wrap) => { wrap.scrollLeft = 0; });
    await page.waitForTimeout(300);
    await shot("cue-01-scroll-hint.png", "A result table that overflows shows an edge shadow and a line saying more columns are to the right", firstOverflow);
  }

  // The utilisation percent and the support count are readable once the table is scrolled to its end.
  const utilisationCell = await result.locator("tr").filter({ hasText: "OUT-2" }).locator("td").nth(4);
  await utilisationCell.evaluate((cell) => { const wrap = cell.closest(".industry-table-wrap"); wrap.scrollLeft = wrap.scrollWidth; });
  assert.match(await utilisationCell.innerText(), /150/, "the outlet utilisation reads 150 percent");
  const supportRow = result.locator("tr").filter({ hasText: "PR-2" });
  await supportRow.evaluate((row) => { const wrap = row.closest(".industry-table-wrap"); wrap.scrollLeft = wrap.scrollWidth; });
  assert.match((await supportRow.innerText()).replace(/\s+/g, " "), /\b10\b/, "the computed support count is reachable");
  check("values-reachable", { outletRow: (await result.locator("tr").filter({ hasText: "OUT-2" }).innerText()).replace(/\s+/g, " ") });

  await result.locator(".industry-table-wrap").filter({ hasText: "Utilisation" }).evaluate((wrap) => { wrap.scrollLeft = wrap.scrollWidth; });
  await shot("fit-01-outlet-table.png", "The outlet table sits inside the column and its Utilisation column is reachable", result.locator(".industry-table-wrap").filter({ hasText: "Utilisation" }));
  await result.locator(".industry-table-wrap").filter({ hasText: "Support count" }).evaluate((wrap) => { wrap.scrollLeft = wrap.scrollWidth; });
  await shot("fit-02-support-table.png", "The support table sits inside the column and its bare pipe, insulation and support count columns are reachable", result.locator(".industry-table-wrap").filter({ hasText: "Support count" }));

  await context.close();
}

for (const spec of RUNS) {
  await runOne(spec);
}

assert.deepEqual(evidence.browserErrors, [], "the browser reported errors");
writeFileSync(join(browserDir, "plumbing-scroll-cue.json"), JSON.stringify(evidence, null, 2) + "\n", "utf8");
console.log(JSON.stringify({
  result: "PASS",
  runs: evidence.runs.map((run) => ({ name: run.name, checks: run.checks.length, screenshots: run.screenshots.length })),
  browserErrors: evidence.browserErrors.length,
}, null, 2));
