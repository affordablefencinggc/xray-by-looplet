// Fire worksheet acceptance (sprinkler and hydrant schedule draft screen): the worksheet opens under Estimate >
// Industry worksheets, takes zones, sprinkler heads and hydrants, and reports coverage zone by zone. What this
// journey proves: a zone is covered only when the coverage stated for its heads adds up to its area (equal is
// covered), a zone with no heads is reported and never treated as covered, pipe length reads Unknown when not
// recorded and its order length rounds up, a head or hydrant in an unlisted zone is reported, a half-filled
// row is refused with a plain sentence, a result disappears the moment an input changes, and the draft survives
// a reload.
// Real pointer events (Playwright locator clicks) in installed Chrome with an isolated on-disk profile, at
// desktop 1280x800 and tablet 834x1112.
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
  schema: "xray.fire.worksheet/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: {
    commit: git(["rev-parse", "HEAD"]),
    srcChanges: git(["status", "--porcelain", "--", "src/studio/industries/fire", "src/studio/industries/draftStorage.ts", "src/studio/industries/IndustryDraftWorkbench.tsx"]),
  },
  input: "Playwright locator clicks, which dispatch trusted mouse events at the control's position; no touch or tap events; an isolated on-disk persistent profile in installed Chrome.",
  runs: [], browserErrors: [],
};
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name);
  mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-fire-profile-"));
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
  const operand = async (scope, label, value, ref = "QA synthetic design brief") => {
    await fill(scope.getByLabel(label, { exact: true }), value);
    await fill(scope.getByLabel(`${label} source reference`, { exact: true }), ref);
  };
  const openWorksheet = async () => {
    await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
    const workbench = page.locator(".industry-workbench");
    await workbench.waitFor({ timeout: 20_000 });
    const open = await workbench.evaluate((el) => el.hasAttribute("open"));
    if (!open) await press(workbench.locator("> summary"));
    await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("fire");
    form = workbench.locator("form[data-fire-worksheet]");
    await form.waitFor();
    return workbench;
  };
  const calculate = async () => { await press(form.getByRole("button", { name: "Calculate fire draft", exact: true })); };
  const sectionText = async (name) => (await form.locator(`[data-fire-section="${name}"]`).innerText()).replace(/\s+/g, " ");

  await page.goto(baseUrl);
  await settle();
  const workbench = await openWorksheet();
  check("worksheet-opens", { worksheet: "fire", summary: (await workbench.locator("> summary").innerText()).replace(/\s+/g, " ") });
  assert.equal(await form.locator("[data-fire-result]").count(), 0, "no result before anything is calculated");
  check("no-result-before-calculating", {});
  await shot("01-empty-worksheet.png", "the fire worksheet as it opens: nothing entered, no result", form);

  // 1. Z1 (100 m2, 10.001 m of pipe): heads H1 60 + H2 30 = 90 m2, below its area. Z2 (50 m2, no pipe recorded): H3 50 m2, exactly its area,
  //    so covered. Z3 (30 m2) has no heads. H4 is in a zone that is not listed; so is hydrant HY2.
  const z1 = section("Zone 1");
  await fill(z1.getByLabel("Zone", { exact: true }), "Z1");
  await operand(z1, "Zone area (m2)", "100");
  await operand(z1, "Zone pipe length (m, optional)", "10.001", "QA synthetic route drawing");
  const addZone = async (index, id, area) => {
    const zone = await addRow("Add zone", `Zone ${index}`);
    await fill(zone.getByLabel("Zone", { exact: true }), id);
    await operand(zone, "Zone area (m2)", area);
  };
  await addZone(2, "Z2", "50");
  await addZone(3, "Z3", "30");
  const addHead = async (index, id, zoneId, coverage) => {
    const row = await addRow("Add head", `Head ${index}`);
    await fill(row.getByLabel("Head", { exact: true }), id);
    await fill(row.getByLabel("Head zone", { exact: true }), zoneId);
    await operand(row, "Head coverage (m2)", coverage, "QA synthetic head data sheet");
  };
  await addHead(1, "H1", "Z1", "60");
  await addHead(2, "H2", "Z1", "30");
  await addHead(3, "H3", "Z2", "50");
  await addHead(4, "H4", "ZZ", "20");
  const addHydrant = async (index, id, zoneId) => {
    const row = await addRow("Add hydrant", `Hydrant ${index}`);
    await fill(row.getByLabel("Hydrant", { exact: true }), id);
    await fill(row.getByLabel("Hydrant zone", { exact: true }), zoneId);
  };
  await addHydrant(1, "HY1", "Z1");
  await addHydrant(2, "HY2", "ZZ");
  await shot("02-filled-worksheet.png", "the first zone with its area, pipe length and source references entered, not yet calculated", z1);

  await calculate();
  await form.locator("[data-fire-result]").waitFor();
  const fs = await sectionText("sprinkler-hydrant");
  assert.match(fs, /Z1 100 2 90 No 1 10\.001 11/, `Z1 row in: ${fs}`);
  assert.match(fs, /Z2 50 1 50 Yes 0 Unknown Unknown/, `Z2 row (equal is covered, pipe Unknown) in: ${fs}`);
  assert.match(fs, /Z3 30 0 No heads No 0 Unknown Unknown/, `Z3 row (no heads) in: ${fs}`);
  assert.match(fs, /Zone Z1: the heads cover 90 m2 but the zone is 100 m2\./, `below area in: ${fs}`);
  assert.match(fs, /Zone Z3 has no heads, so it is not covered\./, `no heads in: ${fs}`);
  assert.match(fs, /Head H4 is in zone ZZ, which is not in the list of zones\. It is not counted\./, `unknown-zone head in: ${fs}`);
  assert.match(fs, /Hydrant HY2 is in zone ZZ, which is not in the list of zones\. It is not counted\./, `unknown-zone hydrant in: ${fs}`);
  assert.ok(!/zone-coverage-below-area|zone-has-no-heads|head-in-unknown|\{|undefined|NaN/.test(fs), "no raw issue kind or JSON in the result");
  check("coverage-equal-is-covered-no-heads-never-covered-pipe-unknown", { z1: "90 of 100 m2: not covered; pipe 10.001 m, order 11 m", z2: "exactly 50 of 50 m2: covered; pipe Unknown", z3: "no heads: not covered", unlisted: "H4 and HY2 in zone ZZ reported" });
  await shot("03-result.png", "the zone table: one zone short, one exactly covered, one with no heads, and the unlisted-zone items in words", form.locator("[data-fire-result]"));

  // 2. Editing any input removes the result at once.
  await fill(z1.getByLabel("Zone", { exact: true }), "Z1b");
  assert.equal(await form.locator("[data-fire-result]").count(), 0, "the result must disappear when an input changes");
  check("result-disappears-on-edit", {});
  await fill(z1.getByLabel("Zone", { exact: true }), "Z1");

  // 3. A half-filled zone is refused with one plain sentence naming the row and the field.
  const zone4 = await addRow("Add zone", "Zone 4");
  await fill(zone4.getByLabel("Zone", { exact: true }), "Z4");
  await calculate();
  const error = form.locator("[data-fire-error]");
  await error.waitFor();
  const message = (await error.innerText()).trim();
  assert.equal(message, "Zone 4 area: enter the value.");
  assert.equal(await form.locator("[data-fire-result]").count(), 0, "no result is shown beside an error");
  check("half-filled-row-refused-in-plain-words", { message });
  await shot("04-plain-error.png", "a half-filled zone refused with a plain sentence, no result beside it", error, "center");
  await press(zone4.getByRole("button", { name: "Remove zone 4", exact: true }));

  // 4. The draft survives a reload.
  await page.waitForTimeout(600);
  await page.reload();
  await settle();
  await openWorksheet();
  assert.equal(await section("Zone 1").getByLabel("Zone pipe length (m, optional)", { exact: true }).inputValue(), "10.001");
  assert.equal(await section("Zone 2").getByLabel("Zone pipe length (m, optional)", { exact: true }).inputValue(), "");
  assert.equal(await section("Zone 3").getByLabel("Zone area (m2)", { exact: true }).inputValue(), "30");
  assert.equal(await section("Head 2").getByLabel("Head coverage (m2)", { exact: true }).inputValue(), "30");
  assert.equal(await section("Head 4").getByLabel("Head zone", { exact: true }).inputValue(), "ZZ");
  assert.equal(await section("Hydrant 2").getByLabel("Hydrant zone", { exact: true }).inputValue(), "ZZ");
  check("draft-survives-reload", { restored: "zones with their areas and the blank pipe length, heads and hydrants" });
  await shot("05-after-reload.png", "the same worksheet after a reload", form);
  await context.close();
}

for (const spec of RUNS) await runOne(spec);
evidence.finishedAt = new Date().toISOString();
assert.equal(evidence.browserErrors.length, 0, `browser errors: ${evidence.browserErrors.join(" | ")}`);
evidence.result = "PASS";
writeFileSync(join(browserDir, "fire-worksheet.json"), JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({ result: evidence.result, runs: evidence.runs.map((r) => ({ name: r.name, checks: r.checks.length, screenshots: r.screenshots.length })), browserErrors: evidence.browserErrors.length }, null, 2));
