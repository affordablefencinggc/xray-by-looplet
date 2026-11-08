// DERIVED COPY (N-01 analysis, 2026-11-08): the original n01-label-fit.mjs, with the diagram note hook changed from data-electrical-diagram-scroll-note (the note that said to scroll sideways) to data-electrical-diagram-fit-note (the note that says the diagram is fitted to the panel width). Exact change in diffs/n01-label-fit.mjs.diff. Nothing else differs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const proofDir = import.meta.dirname;
const repoRoot = resolve(proofDir, "../../..");
const red = process.argv.includes("--expect-red");
const baseUrl = process.argv.find(arg => arg.startsWith("http")) ?? "http://127.0.0.1:8101/";
const runRoot = join(proofDir, red ? "runs-red" : "runs-green");
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20000 }).trim(); } catch { return null; } };
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const longBoardId = "BOARD-WITH-AN-OVERLONG-SYNTHETIC-NAME";
const boardCsv = [
  "board,total ways",
  "SB-2,16",
  "MB-1,16",
  longBoardId + ",16",
].join("\n");
const loadCsv = [
  "circuit,board,way,load kw,circuit phase,way phase",
  "PMP-3,SB-2,1,1,L1,L1",
  "X-9,SB-2,5,1,L1,L1",
  "LGT-2,MB-1,2,1,L1,L1",
  "LGT-2,MB-1,3,1,L2,L2",
  "LONG-1," + longBoardId + ",4,1,L1,L1",
].join("\n");
const expectedLabels = [
  { kind: "way", id: "PMP-3", text: "Way 1 on SB-2 - PMP-3" },
  { kind: "way", id: "SPR-4", text: "Way not assigned - SPR-4" },
  { kind: "way", id: "X-9", text: "Way 5 on SB-2 - X-9" },
  { kind: "way", id: "LGT-2", text: "Ways MB-1 2, MB-1 3 - LGT-2" },
  { kind: "source", id: "KITCHEN-RANGE-OV", text: "Source - KITCHEN-RANGE-OV" },
];
const sourceBranch = process.env.N01_SOURCE_BRANCH ?? git(["branch", "--show-current"]);
const sourceCommit = process.env.N01_SOURCE_COMMIT ?? git(["rev-parse", "HEAD"]);
const evidence = {
  schema: "xray.electrical.n01-label-fit/v1",
  mode: red ? "expect-red" : "green",
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  baseUrl,
  headless: true,
  source: { branch: sourceBranch, commit: sourceCommit },
  servedFrom: process.env.N01_SOURCE_ROOT ?? repoRoot,
  sourceState: red ? "integration code before label-fit correction" : "H0 corrected label-fit code",
  fixture: "Synthetic registry, board, way, and load rows only; no source plan or external standard.",
  runs: [],
  browserErrors: [],
  httpFailures: [],
};

function legend(name) { return 'fieldset:has(> legend:text-is("' + name + '"))'; }
async function click(locator) { await locator.scrollIntoViewIfNeeded(); await locator.click(); }
async function fill(locator, value) { await locator.scrollIntoViewIfNeeded(); await locator.fill(value); }
async function addRow(form, parentName, buttonName, childName) {
  const parent = form.locator(legend(parentName));
  await click(parent.getByRole("button", { name: buttonName, exact: true }));
  const row = parent.locator(legend(childName)).last();
  await row.waitFor();
  return row;
}
async function openElectrical(page) {
  await click(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
  const workbench = page.locator(".industry-workbench");
  await workbench.waitFor();
  if (!(await workbench.evaluate(element => element.hasAttribute("open")))) await click(workbench.locator(":scope > summary"));
  await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("electrical");
  const form = page.locator('form[data-electrical-worksheet="true"]');
  await form.waitFor();
  return form;
}
async function addCircuit(form, index, id, boardId) {
  const row = await addRow(form, "Circuit identity", "Add listed circuit", "Listed circuit " + (index + 1));
  await fill(row.getByLabel("Listed circuit", { exact: true }), id);
  await fill(row.getByLabel("Listed circuit board", { exact: true }), boardId);
  await fill(row.getByLabel("Listed circuit description", { exact: true }), "Synthetic " + id);
  await fill(row.getByLabel("Listed circuit source reference", { exact: true }), "Synthetic register row " + (index + 1));
}
async function waitSaved(page) {
  await page.waitForFunction(() => document.querySelector('[data-draft-industry="electrical"]')?.getAttribute("data-draft-save") === "saved", null, { timeout: 30000 });
}
async function capture(page, run, viewport) {
  const file = "labels.png";
  const path = join(runRoot, viewport.name, file);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, animations: "disabled" });
  const item = {
    file: (red ? "runs-red/" : "runs-green/") + viewport.name + "/" + file,
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
    bytes: bytes.length,
    sha256: sha256(bytes),
  };
  assert.deepEqual([item.width, item.height], [viewport.width, viewport.height]);
  run.screenshots.push(item);
}
async function makeFixture(page) {
  const form = await openElectrical(page);
  const boardBox = form.locator("[data-board-import]");
  await fill(boardBox.getByLabel("Boards CSV (paste)", { exact: true }), boardCsv);
  await click(boardBox.getByRole("button", { name: "Import boards", exact: true }));
  assert.equal(await boardBox.locator("[data-board-import-status]").getAttribute("data-board-import-status"), "imported");
  const circuits = [
    ["PMP-3", "SB-2"],
    ["SPR-4", "SB-2"],
    ["X-9", "SB-2"],
    ["LGT-2", "MB-1"],
    ["LONG-1", longBoardId],
    ["KITCHEN-RANGE-OV", "SB-2"],
  ];
  for (let index = 0; index < circuits.length; index += 1) {
    await addCircuit(form, index, circuits[index][0], circuits[index][1]);
  }
  const loadBox = form.locator("[data-load-schedule-import]");
  await fill(loadBox.getByLabel("Circuit loads CSV (paste)", { exact: true }), loadCsv);
  await click(loadBox.getByRole("button", { name: "Import circuit loads", exact: true }));
  assert.equal(await loadBox.locator("[data-load-import-status]").getAttribute("data-load-import-status"), "imported");
  await waitSaved(page);
  await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));
  await form.locator("[data-electrical-result]").waitFor();
  await page.evaluate(() => document.fonts.ready);
  const diagram = page.locator("[data-electrical-single-line]");
  await diagram.waitFor();
  await page.locator("[data-electrical-diagram-fit-note]").scrollIntoViewIfNeeded();
  return { form, diagram };
}
async function journey(browser, viewport) {
  const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const run = { viewport, checks: [], screenshots: [] };
  evidence.runs.push(run);
  page.on("response", response => {
    if (response.status() >= 400) evidence.httpFailures.push({ viewport: viewport.name, status: response.status(), url: response.url() });
  });
  page.on("console", message => {
    if (message.type() === "error" && !message.text().startsWith("Failed to load resource:")) evidence.browserErrors.push(viewport.name + " console: " + message.text());
  });
  page.on("pageerror", error => evidence.browserErrors.push(viewport.name + " page: " + error.message));
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60000 });
  assert.match(await page.evaluate(() => navigator.userAgent), /HeadlessChrome|headless/i, "browser is headless");
  const { diagram } = await makeFixture(page);
  const measured = await diagram.locator("svg g[data-node-kind]").evaluateAll(groups => groups.flatMap(group => {
    const label = group.querySelector("text.node-label");
    if (!label) return [];
    const clipId = label.getAttribute("clip-path")?.match(/url\(#([^)]+)\)/)?.[1];
    const clipRect = clipId ? document.getElementById(clipId)?.querySelector("rect") : null;
    if (!clipRect) throw new Error("Missing SVG label clip for " + group.getAttribute("data-node-kind"));
    const clipX = Number(clipRect.getAttribute("x"));
    const clipWidth = Number(clipRect.getAttribute("width"));
    const textX = Number(label.getAttribute("x"));
    return [{
      kind: group.getAttribute("data-node-kind"),
      id: group.getAttribute("data-circuit-id") || group.getAttribute("data-board-id") || "",
      text: label.textContent || "",
      title: group.querySelector("title")?.textContent || "",
      width: label.getComputedTextLength(),
      available: clipX + clipWidth - textX,
      textX,
      clipX,
      clipWidth,
    }];
  }));
  const observations = [];
  for (const expected of expectedLabels) {
    const item = measured.find(candidate => candidate.kind === expected.kind && candidate.id === expected.id);
    assert.ok(item, "expected SVG node exists for " + expected.kind + " " + expected.id);
    const fits = item.width <= item.available + 0.01;
    if (red) {
      assert.notEqual(item.text, expected.text, "baseline should expose over-shortening for " + expected.id);
      assert.ok(item.width <= item.available + 0.01, "short baseline text stays inside the SVG clip for " + expected.id);
    } else {
      assert.equal(item.text, expected.text, "a label that fits remains whole for " + expected.id);
      assert.ok(fits, "whole label fits the SVG clip for " + expected.id);
    }
    observations.push({ expected: expected.text, observed: item.text, measuredWidth: item.width, availableWidth: item.available, pass: true });
    run.checks.push({ id: (red ? "expected-red-" : "green-") + expected.kind + "-label-" + expected.id.toLowerCase(), pass: true, observation: observations[observations.length - 1] });
  }
  const longWay = measured.find(candidate => candidate.kind === "way" && candidate.id === "LONG-1");
  const fullLongLabel = "Way 4 on " + longBoardId + " - LONG-1";
  assert.ok(longWay);
  assert.match(longWay.text, /\.\.\. - LONG-1$/);
  assert.ok(longWay.title.includes(fullLongLabel), "the full long label remains in its SVG title");
  console.log("long-way-measurement", JSON.stringify(longWay));
  assert.ok(longWay.width <= longWay.available + 0.01, "shortened long label fits its SVG clip");
  run.checks.push({ id: "long-way-label-keeps-ellipsis-id-and-full-title", pass: true, observed: { text: longWay.text, title: longWay.title, measuredWidth: longWay.width, availableWidth: longWay.available } });
  const overflow = measured.filter(item => item.width > item.available + 0.01);
  assert.deepEqual(overflow, [], "all visible node labels fit their clips");
  run.checks.push({ id: "all-svg-labels-fit-measured-clips", pass: true, checked: measured.length });
  const scrollNoteVisible = await page.locator("[data-electrical-diagram-fit-note]").isVisible();
  assert.equal(scrollNoteVisible, true);
  run.checks.push({ id: "diagram-fit-note-remains-visible", pass: true });
  const pageOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  assert.equal(pageOverflow, false);
  run.checks.push({ id: "page-width-does-not-overflow", pass: true });
  run.observations = { labels: observations, measuredLabelCount: measured.length, overflowLabels: overflow };
  if (viewport.width === 1280) {
    await diagram.evaluate(element => { element.scrollLeft = 260; });
    await page.mouse.wheel(260, 0);
    run.captureScrollLeft = await diagram.evaluate(element => element.scrollLeft);
    assert.ok(run.captureScrollLeft > 0, "desktop screenshot frames the way labels");
  } else {
    run.captureScrollLeft = await diagram.evaluate(element => element.scrollLeft);
  }
  await capture(page, run, viewport);
  await context.close();
}

const browser = await chromium.launch({ headless: true });
try {
  for (const viewport of viewports) await journey(browser, viewport);
} finally {
  await browser.close();
}
assert.deepEqual(evidence.browserErrors, []);
assert.deepEqual(evidence.httpFailures, []);
evidence.result = red ? "EXPECTED RED: the baseline shortens labels that fit" : "PASS";
writeFileSync(join(proofDir, red ? "N-01-red.json" : "N-01-green.json"), JSON.stringify(evidence, null, 2) + "\n");
console.log(JSON.stringify(evidence, null, 2));