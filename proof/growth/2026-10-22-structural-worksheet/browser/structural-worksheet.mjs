// Structural worksheet acceptance (S-02 member schedule draft screen): the worksheet opens under
// Estimate > Industry worksheets, takes sections and members, and reports draft arithmetic. The
// fail-closed behaviour is what this journey proves: the order length rounds up, a section with no
// mass per metre reads "Unknown" rather than zero (and so does the total), a half-filled row is
// refused with a plain sentence, and a result disappears the moment an input changes. The draft
// survives a reload.
// Real pointer events (Playwright locator clicks) in installed Chrome with an isolated on-disk
// profile, at desktop 1280x800 and tablet 834x1112.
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
  schema: "xray.structural.worksheet/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: {
    commit: git(["rev-parse", "HEAD"]),
    srcChanges: git(["status", "--porcelain", "--", "src/studio/industries/structural", "src/studio/industries/draftStorage.ts", "src/studio/industries/IndustryDraftWorkbench.tsx"]),
  },
  input: "Playwright locator clicks, which dispatch trusted mouse events at the control's position; no touch or tap events; an isolated on-disk persistent profile in installed Chrome.",
  runs: [], browserErrors: [],
};
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name);
  mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-structural-profile-"));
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
  const shot = async (file, label, target, block = "start") => {
    if (target) { await target.evaluate((e, b) => e.scrollIntoView({ block: b }), block); await page.waitForTimeout(250); }
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.waitForTimeout(200); };
  const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.fill(value); await page.waitForTimeout(80); };
  let form;
  const section = (legend) => form.locator(`fieldset:has(> legend:text-is("${legend}"))`);
  const addRow = async (buttonName, legend) => {
    await press(form.getByRole("button", { name: buttonName, exact: true }));
    const added = section(legend);
    await added.waitFor({ timeout: 20_000 });
    return added;
  };
  const operand = async (scope, label, value, ref = "QA synthetic section table") => {
    await fill(scope.getByLabel(label, { exact: true }), value);
    await fill(scope.getByLabel(`${label} source reference`, { exact: true }), ref);
  };
  const openWorksheet = async () => {
    await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
    const workbench = page.locator(".industry-workbench");
    await workbench.waitFor({ timeout: 20_000 });
    const open = await workbench.evaluate((el) => el.hasAttribute("open"));
    if (!open) await press(workbench.locator("> summary"));
    await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("structural");
    form = workbench.locator("form[data-structural-worksheet]");
    await form.waitFor();
    return workbench;
  };
  const calculate = async () => { await press(form.getByRole("button", { name: "Calculate structural draft", exact: true })); };
  const sectionText = async (name) => (await form.locator(`[data-structural-section="${name}"]`).innerText()).replace(/\s+/g, " ");

  await page.goto(baseUrl);
  await settle();
  const workbench = await openWorksheet();
  check("worksheet-opens", { worksheet: "structural", summary: (await workbench.locator("> summary").innerText()).replace(/\s+/g, " ") });
  assert.equal(await form.locator("[data-structural-result]").count(), 0, "no result before anything is calculated");
  check("no-result-before-calculating", {});
  await shot("01-empty-worksheet.png", "the structural worksheet as it opens: nothing entered, no result", form);

  // 1. Two sections: UC with a mass per metre, PFC with none.
  const uc = section("Section 1");
  await fill(uc.getByLabel("Section", { exact: true }), "UC");
  await fill(uc.getByLabel("Description", { exact: true }), "Universal column");
  await operand(uc, "Mass per metre (kg/m, optional)", "23.4");
  const pfc = await addRow("Add section", "Section 2");
  await fill(pfc.getByLabel("Section", { exact: true }), "PFC");
  await fill(pfc.getByLabel("Description", { exact: true }), "Parallel flange channel");

  // 2. Four members: three on UC (3.2 + 3.2 + 1.1 = 7.5 m, order 8 m, mass 175.5 kg) and one on PFC (4 m).
  const addMember = async (index, id, sectionId, length) => {
    const member = await addRow("Add member", `Member ${index}`);
    await fill(member.getByLabel("Member", { exact: true }), id);
    await fill(member.getByLabel("Section used", { exact: true }), sectionId);
    await operand(member, "Length (m)", length, "QA synthetic frame drawing");
  };
  await addMember(1, "M1", "UC", "3.2");
  await addMember(2, "M2", "UC", "3.2");
  await addMember(3, "M3", "UC", "1.1");
  await addMember(4, "M4", "PFC", "4");
  await shot("02-filled-worksheet.png", "the first section with its mass per metre and source reference entered, not yet calculated", uc);

  await calculate();
  await form.locator("[data-structural-result]").waitFor();
  const ms = await sectionText("member-schedule");
  assert.match(ms, /UC 3 7\.5 8 175\.5/, `UC row in: ${ms}`);
  assert.match(ms, /PFC 1 4 4 Unknown/, `PFC row in: ${ms}`);
  assert.match(ms, /Total mass Unknown/, `total mass in: ${ms}`);
  assert.match(ms, /Order length rounds up to a whole metre for each section/, `rounding note in: ${ms}`);
  assert.match(ms, /No issues reported by this check\./, `no issues in: ${ms}`);
  assert.ok(!/\{|undefined|NaN/.test(ms), "no raw JSON or undefined in the result");
  check("order-rounds-up-and-unknown-mass-not-zero", { uc: "3 members, 7.5 m, order 8 m, 175.5 kg", pfc: "1 member, 4 m, order 4 m, mass Unknown", total: "Unknown because PFC has no mass per metre" });
  await shot("03-result.png", "the member schedule: order length rounded up, one mass Unknown, total mass Unknown", form.locator("[data-structural-result]"));

  // 2b. Bar schedule: 12 mm has a mass per metre, 16 mm has none. 13 bars of 12 mm = 27.3 m, order 28 m, 24.2424 kg
  // (shown 24.242); two 16 mm bars of 3 m = 6 m with mass Unknown, and so is the total.
  await addRow("Add bar size", "Bar size 1");
  const size12 = section("Bar size 1");
  await fill(size12.getByLabel("Bar size diameter (mm)", { exact: true }), "12");
  await operand(size12, "Bar size mass per metre (kg/m)", "0.888", "QA synthetic bar table");
  const addBar = async (index, mark, dia, count, length) => {
    const bar = await addRow("Add bar", `Bar ${index}`);
    await fill(bar.getByLabel("Bar mark", { exact: true }), mark);
    await fill(bar.getByLabel("Bar diameter (mm)", { exact: true }), dia);
    await fill(bar.getByLabel("Bar count", { exact: true }), count);
    await operand(bar, "Cut length (m)", length, "QA synthetic bar drawing");
  };
  await addBar(1, "B1", "12", "10", "2.4");
  await addBar(2, "B2", "12", "3", "1.1");
  await addBar(3, "B3", "16", "2", "3");
  await calculate();
  await form.locator("[data-structural-result]").waitFor();
  const bs = await sectionText("bar-schedule");
  assert.match(bs, /12 13 27\.3 28 24\.242/, `12 mm row in: ${bs}`);
  assert.match(bs, /16 2 6 6 Unknown/, `16 mm row in: ${bs}`);
  assert.match(bs, /Total mass Unknown/, `bar total mass in: ${bs}`);
  assert.match(bs, /Bar B3 is 16 mm, which has no mass per metre in the bar sizes list\./, `unknown-mass issue in: ${bs}`);
  assert.ok(!/\{|undefined|NaN/.test(bs), "no raw JSON or undefined in the bar result");
  check("bar-order-rounds-up-and-missing-size-mass-unknown", { d12: "13 bars, 27.3 m, order 28 m, 24.242 kg", d16: "2 bars, 6 m, order 6 m, mass Unknown", total: "Unknown", issue: "B3 has no bar size entry" });
  await shot("03b-bar-result.png", "the bar schedule: order length rounded up, the 16 mm mass Unknown, the issue in words", form.locator('[data-structural-section="bar-schedule"]'));

  // 2c. Load combinations: DL 10 kN, UP -3 kN (opposing), LL 5 kN (used by nothing).
  // C1 = 1.2 x DL + 1.5 x UP = 12 - 4.5 = 7.5 kN. C2 names ZZ, which is not a load case, so its total is Unknown.
  const addCase = async (index, id, description, magnitude) => {
    const loadCase = await addRow("Add load case", `Load case ${index}`);
    await fill(loadCase.getByLabel("Load case", { exact: true }), id);
    await fill(loadCase.getByLabel("Load case description", { exact: true }), description);
    await fill(loadCase.getByLabel("Load case unit", { exact: true }), "kN");
    await fill(loadCase.getByLabel("Load case magnitude", { exact: true }), magnitude);
    await fill(loadCase.getByLabel("Load case source reference", { exact: true }), "QA synthetic loads schedule");
  };
  await addCase(1, "DL", "Dead load", "10");
  await addCase(2, "UP", "Uplift", "-3");
  await addCase(3, "LL", "Live load", "5");
  const addCombination = async (index, id, description) => {
    const combination = await addRow("Add combination", `Combination ${index}`);
    await fill(combination.getByLabel("Combination", { exact: true }), id);
    await fill(combination.getByLabel("Combination description", { exact: true }), description);
  };
  await addCombination(1, "C1", "Combination one");
  await addCombination(2, "C2", "Combination two");
  const addFactor = async (index, combinationId, caseId, factor) => {
    const row = await addRow("Add factor", `Factor ${index}`);
    await fill(row.getByLabel("Factor combination", { exact: true }), combinationId);
    await fill(row.getByLabel("Factor load case", { exact: true }), caseId);
    await operand(row, "Factor value", factor, "QA synthetic basis");
  };
  await addFactor(1, "C1", "DL", "1.2");
  await addFactor(2, "C1", "UP", "1.5");
  await addFactor(3, "C2", "DL", "1");
  await addFactor(4, "C2", "ZZ", "1");
  await calculate();
  await form.locator("[data-structural-result]").waitFor();
  const lc = await sectionText("load-combinations");
  assert.match(lc, /C1 7\.5 kN/, `C1 row in: ${lc}`);
  assert.match(lc, /C2 Unknown Unknown/, `C2 row in: ${lc}`);
  assert.match(lc, /Combination C2 names load case ZZ, which is not in the list of load cases\. Its total is Unknown\./, `unknown-case issue in: ${lc}`);
  assert.match(lc, /Load case LL is not used by any combination\./, `unused-case issue in: ${lc}`);
  assert.ok(!/\{|undefined|NaN/.test(lc), "no raw JSON or undefined in the load result");
  check("negative-load-combined-and-unknown-case-gives-unknown-total", { c1: "1.2 x 10 + 1.5 x -3 = 7.5 kN", c2: "Unknown, ZZ is not a load case", unused: "LL" });
  await shot("03c-load-result.png", "load combinations: C1 7.5 kN with an opposing load, C2 Unknown, two issues in words", form.locator('[data-structural-section="load-combinations"]'));

  // 2d. Model connectivity: A(0,0,0) B(3,0,0) C(3,4,0) joined by M1 (3), M2 (4), M3 (5); D is not used by any member;
  // M4 names a node ZZ that does not exist. 4 nodes, 3 members, one connected part, total length 12.
  const addNode = async (index, id, x, y, z) => {
    const node = await addRow("Add node", `Node ${index}`);
    await fill(node.getByLabel("Node", { exact: true }), id);
    await fill(node.getByLabel("Node x", { exact: true }), x);
    await fill(node.getByLabel("Node y", { exact: true }), y);
    await fill(node.getByLabel("Node z", { exact: true }), z);
  };
  await addNode(1, "A", "0", "0", "0");
  await addNode(2, "B", "3", "0", "0");
  await addNode(3, "C", "3", "4", "0");
  await addNode(4, "D", "10", "10", "10");
  const addModelMember = async (index, id, start, end) => {
    const row = await addRow("Add model member", `Model member ${index}`);
    await fill(row.getByLabel("Model member", { exact: true }), id);
    await fill(row.getByLabel("Model member start node", { exact: true }), start);
    await fill(row.getByLabel("Model member end node", { exact: true }), end);
  };
  await addModelMember(1, "M1", "A", "B");
  await addModelMember(2, "M2", "B", "C");
  await addModelMember(3, "M3", "A", "C");
  await addModelMember(4, "M4", "B", "ZZ");
  await calculate();
  await form.locator("[data-structural-result]").waitFor();
  const mc = await sectionText("model-connectivity");
  assert.match(mc, /4 nodes, 3 members, 1 connected part\. Total member length: 12/, `counts in: ${mc}`);
  assert.match(mc, /M3 5/, `diagonal length in: ${mc}`);
  assert.match(mc, /Model member M4 names node ZZ, which is not in the list of nodes\. It is left out\./, `unknown-node issue in: ${mc}`);
  assert.match(mc, /Node D is not used by any member\./, `unused-node issue in: ${mc}`);
  assert.ok(!/\{|undefined|NaN/.test(mc), "no raw JSON or undefined in the model result");
  check("model-lengths-and-two-problems-in-words", { counts: "4 nodes, 3 members, 1 part, total 12", m3: "5 (3-4-5)", issues: "M4 names unknown node ZZ; D is unused" });
  await shot("03d-model-result.png", "model connectivity: 4 nodes, 3 members, total 12, an unknown node and an unused node in words", form.locator('[data-structural-section="model-connectivity"]'));

  // 3. Editing any input removes the result at once.
  await fill(uc.getByLabel("Description", { exact: true }), "Universal column 203");
  assert.equal(await form.locator("[data-structural-result]").count(), 0, "the result must disappear when an input changes");
  check("result-disappears-on-edit", {});
  await fill(uc.getByLabel("Description", { exact: true }), "Universal column");

  // 4. A half-filled member row is refused with one plain sentence naming the row and the field.
  const member5 = await addRow("Add member", "Member 5");
  await fill(member5.getByLabel("Member", { exact: true }), "M5");
  await calculate();
  const error = form.locator("[data-structural-error]");
  await error.waitFor();
  const message = (await error.innerText()).trim();
  assert.equal(message, "Member 5 section: enter the identifier.");
  assert.equal(await form.locator("[data-structural-result]").count(), 0, "no result is shown beside an error");
  check("half-filled-row-refused-in-plain-words", { message });
  await shot("04-plain-error.png", "a half-filled row refused with a plain sentence, no result beside it", error, "center");
  await press(member5.getByRole("button", { name: "Remove member 5", exact: true }));

  // 5. The draft survives a reload.
  await page.waitForTimeout(600);
  await page.reload();
  await settle();
  await openWorksheet();
  assert.equal(await section("Section 1").getByLabel("Section", { exact: true }).inputValue(), "UC");
  assert.equal(await section("Section 1").getByLabel("Mass per metre (kg/m, optional)", { exact: true }).inputValue(), "23.4");
  assert.equal(await section("Section 2").getByLabel("Mass per metre (kg/m, optional)", { exact: true }).inputValue(), "");
  assert.equal(await section("Member 3").getByLabel("Length (m)", { exact: true }).inputValue(), "1.1");
  assert.equal(await section("Member 4").getByLabel("Section used", { exact: true }).inputValue(), "PFC");
  assert.equal(await section("Bar size 1").getByLabel("Bar size mass per metre (kg/m)", { exact: true }).inputValue(), "0.888");
  assert.equal(await section("Bar 3").getByLabel("Bar diameter (mm)", { exact: true }).inputValue(), "16");
  assert.equal(await section("Bar 2").getByLabel("Cut length (m)", { exact: true }).inputValue(), "1.1");
  assert.equal(await section("Load case 2").getByLabel("Load case magnitude", { exact: true }).inputValue(), "-3");
  assert.equal(await section("Combination 2").getByLabel("Combination", { exact: true }).inputValue(), "C2");
  assert.equal(await section("Factor 4").getByLabel("Factor load case", { exact: true }).inputValue(), "ZZ");
  assert.equal(await section("Node 3").getByLabel("Node y", { exact: true }).inputValue(), "4");
  assert.equal(await section("Model member 4").getByLabel("Model member end node", { exact: true }).inputValue(), "ZZ");
  check("draft-survives-reload", { restored: "sections, the blank mass per metre, member lengths and sections, bar sizes and bars, load cases, combinations and factors, nodes and model members" });
  await shot("05-after-reload.png", "the same worksheet after a reload", form);
  await context.close();
}

for (const spec of RUNS) await runOne(spec);
evidence.finishedAt = new Date().toISOString();
assert.equal(evidence.browserErrors.length, 0, `browser errors: ${evidence.browserErrors.join(" | ")}`);
evidence.result = "PASS";
writeFileSync(join(browserDir, "structural-worksheet.json"), JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({ result: evidence.result, runs: evidence.runs.map((r) => ({ name: r.name, checks: r.checks.length, screenshots: r.screenshots.length })), browserErrors: evidence.browserErrors.length }, null, 2));
