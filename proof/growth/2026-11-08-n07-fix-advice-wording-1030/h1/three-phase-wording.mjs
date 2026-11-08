// DERIVED COPY (N-07 fix, 2026-11-08), journey updated for the shorter advice sentence: the join no longer says "or identify the 3-pole device in the way equipment fields" (nothing reads a device), so (1) `guidance` is now "record three ways, one each for L1, L2 and L3." and (2) the green branch also asserts that "3-pole" does not appear in the join section; and (3) the two hard-coded source pins (b614b730...) are replaced by the measured checkout commit, because this copy runs against a different commit and a constant would misstate it. Nothing else differs from the original; exact change in diffs/three-phase-wording.mjs.diff. The --expect-red mode still means the scoped mutation of 2026-10-30 and is not used here: the red run of this copy is the same journey, unflagged, against the source of the tip before the fix.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const h1Dir = dirname(fileURLToPath(import.meta.url));
const packageDir = dirname(h1Dir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const red = process.argv.includes("--expect-red");
const baseUrl = process.argv.find((arg) => arg.startsWith("http")) ?? "http://127.0.0.1:8106/";
const runRoot = join(h1Dir, red ? "runs-red" : "runs");
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const guidance = "record three ways, one each for L1, L2 and L3.";
const uncertainty = "The supplied records do not show which arrangement applies, so this tool cannot tell.";
const git = (args) => {
  try { return requireGit(args); } catch { return null; }
};
function requireGit(args) {
  return execGit(args);
}
function execGit(args) {
  return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20000 }).trim();
}
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const sourcePaths = [
  "src/studio/industries/electrical/circuitBoardJoin.ts",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
];
const evidence = {
  schema: "xray.electrical.n07-three-phase-unknown-wording/v1",
  mode: red ? "expect-red" : "green",
  baseUrl,
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  source: {
    branch: git(["branch", "--show-current"]),
    commit: git(["rev-parse", "HEAD"]),
    checkoutCommit: git(["rev-parse", "HEAD"]),
    mode: red ? "scoped expected-red mutation only; source at the checkout commit" : "source at the checkout commit, with the working-tree change listed in fileStatus",
    fileStatus: git(["status", "--porcelain", "--", ...sourcePaths]),
  },
  syntheticInput: {
    boardCsv: "board,total ways\nDB-1,3",
    loadCsv: "one 3-phase C3 circuit on DB-1 way 1, with way phase not stated",
  },
  runs: [],
  browserErrors: [],
};

async function journey(spec, browser) {
  const dir = join(runRoot, spec.name);
  mkdirSync(dir, { recursive: true });
  const context = await browser.newContext({ viewport: { width: spec.width, height: spec.height } });
  await context.addInitScript(() => {
    Element.prototype.requestPointerLock = function () {
      return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError"));
    };
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const run = { name: spec.name, viewport: spec, checks: [], screenshots: [] };
  evidence.runs.push(run);
  page.on("console", (message) => {
    if (message.type() === "error") evidence.browserErrors.push("console[" + spec.name + "]: " + message.text());
  });
  page.on("pageerror", (error) => evidence.browserErrors.push("page[" + spec.name + "]: " + error.message));

  const click = async (locator) => {
    await locator.scrollIntoViewIfNeeded();
    await locator.click();
  };
  const fill = async (locator, value) => {
    await locator.scrollIntoViewIfNeeded();
    await locator.fill(value);
  };
  const check = (id, facts = {}) => run.checks.push({ id, pass: true, ...facts });
  const openElectrical = async () => {
    await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
    const workbench = page.locator(".industry-workbench");
    await workbench.waitFor();
    if (!(await workbench.evaluate((element) => element.hasAttribute("open")))) {
      await click(workbench.locator(":scope > summary"));
    }
    await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("electrical");
    const form = workbench.locator('form[data-electrical-worksheet="true"]');
    await form.waitFor();
    return form;
  };
  const waitSaved = () => page.waitForFunction(
    () => document.querySelector('[data-draft-industry="electrical"]')?.getAttribute("data-draft-save") === "saved",
    null,
    { timeout: 30000 },
  );
  const checkResult = async (joinSection) => {
    const text = (await joinSection.innerText()).replace(/\s+/g, " ");
    assert.ok(text.includes("Phase comparison for circuit C3 at board DB-1 way 1 could not be checked"), text);
    if (red) {
      assert.ok(text.includes("circuit phase 3-phase, way phase not stated."), text);
      assert.ok(!text.includes(guidance), "pre-H0 UI has no three-way / 3-pole-device guidance");
      assert.ok(!text.includes(uncertainty), "pre-H0 UI does not say it cannot tell which arrangement applies");
    } else {
      assert.ok(text.includes(guidance), text);
      assert.ok(!text.includes("3-pole"), "the advice no longer offers a 3-pole device that nothing reads: " + text);
      assert.ok(text.includes(uncertainty), text);
    }
    check(red ? "baseline-lacks-arrangement-guidance" : "3-phase-arrangement-guidance-visible", {
      visibleSentence: text.slice(text.indexOf("Phase comparison"), text.indexOf("Phase comparison") + 360),
    });
    return text;
  };
  const capture = async (name, label, joinSection) => {
    await joinSection.evaluate((element) => element.scrollIntoView({ block: "start", inline: "nearest" }));
    const bytes = await page.screenshot({ path: joinPath(dir, name), animations: "disabled" });
    assert.ok(bytes.length > 24 && bytes[0] === 0x89 && bytes.toString("ascii", 1, 4) === "PNG");
    run.screenshots.push({
      file: (red ? "runs-red" : "runs") + "/" + spec.name + "/" + name,
      label,
      bytes: bytes.length,
      sha256: digest(bytes),
      width: bytes.readUInt32BE(16),
      height: bytes.readUInt32BE(20),
      viewport: spec,
    });
  };
  const joinPath = (folder, name) => join(folder, name);

  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('.workbench[data-hydration-status="ready"]', { timeout: 60000 });
  let form = await openElectrical();
  const boardBox = form.locator("[data-board-import]");
  await fill(boardBox.getByLabel("Boards CSV (paste)", { exact: true }), "board,total ways\nDB-1,3");
  await click(boardBox.getByRole("button", { name: "Import boards", exact: true }));
  assert.equal(await boardBox.locator("[data-board-import-status]").getAttribute("data-board-import-status"), "imported");
  check("synthetic-board-imported", { boardId: "DB-1", totalWays: 3 });

  const loadBox = form.locator("[data-load-schedule-import]");
  const loadCsv = [
    "circuit,board,way,load kw,diversity,circuit phase,way phase,device,rating a,rating source,revision",
    "C3,DB-1,1,3,,3-phase,not stated,,,,",
  ].join("\n");
  await fill(loadBox.getByLabel("Circuit loads CSV (paste)", { exact: true }), loadCsv);
  await click(loadBox.getByRole("button", { name: "Import circuit loads", exact: true }));
  assert.equal(await loadBox.locator("[data-load-import-status]").getAttribute("data-load-import-status"), "imported");
  check("synthetic-3-phase-way-imported", { circuit: "C3", circuitPhase: "3-phase", wayPhase: "not stated" });

  await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));
  let joinSection = form.locator('[data-electrical-section="circuit-board-join"]');
  await joinSection.locator("[data-electrical-phase-unknown]").waitFor();
  let text = await checkResult(joinSection);
  await waitSaved();
  await capture("00-phase-unknown.png", red
    ? "Baseline only says the 3-phase comparison could not be checked"
    : "3-phase finding explains the records needed and what the tool cannot tell", joinSection);

  await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('.workbench[data-hydration-status="ready"]', { timeout: 60000 });
  form = await openElectrical();
  assert.equal(await form.locator('fieldset:has(> legend:text-is("Circuit load 1"))').count(), 1);
  assert.equal(await form.locator('fieldset:has(> legend:text-is("Circuit way 1"))').count(), 1);
  check("synthetic-circuit-and-way-survive-reload", {});
  await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));
  joinSection = form.locator('[data-electrical-section="circuit-board-join"]');
  await joinSection.locator("[data-electrical-phase-unknown]").waitFor();
  text = await checkResult(joinSection);
  await capture("01-after-reload.png", red
    ? "Baseline wording remains after reload"
    : "The same uncertainty guidance remains after reload", joinSection);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  assert.equal(overflow, false, "no page-width horizontal overflow at " + spec.name);
  check("no-page-width-horizontal-overflow", { overflow, viewport: spec });
  await context.close();
}

function mkdirRunRoot() { mkdirSync(runRoot, { recursive: true }); }
mkdirRunRoot();
const browser = await chromium.launch({ headless: true });
try {
  for (const spec of viewports) await journey(spec, browser);
} finally {
  await browser.close();
}
evidence.finishedAt = new Date().toISOString();
assert.equal(evidence.browserErrors.length, 0, "browser errors: " + evidence.browserErrors.join(" | "));
evidence.result = red ? "EXPECTED RED: baseline has no arrangement guidance" : "PASS";
evidence.screenshots = evidence.runs.flatMap((run) => run.screenshots);
writeFileSync(join(h1Dir, red ? "red-harness.json" : "green-harness.json"), JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({
  result: evidence.result,
  branch: evidence.source.branch,
  commit: evidence.source.commit,
  runs: evidence.runs.map((run) => ({ name: run.name, checks: run.checks.length, screenshots: run.screenshots.length })),
  browserErrors: evidence.browserErrors.length,
}, null, 2));