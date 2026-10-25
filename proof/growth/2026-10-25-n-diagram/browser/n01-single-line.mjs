import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const red = process.argv.includes("--expect-red");
const baseUrl = process.argv.find(arg => arg.startsWith("http")) ?? "http://127.0.0.1:8101/";
const sourceArg = process.argv.find(arg => arg.startsWith("--source-commit="));
const sourceCommit = sourceArg?.slice("--source-commit=".length) ?? git(["rev-parse", "HEAD"]);
const sourceBranch = git(["branch", "--show-current"]) ?? "baseline";
const runRoot = join(browserDir, red ? "runs-red" : "runs-green");
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const evidence = {
  schema: "xray.electrical.n01-single-line/v1",
  mode: red ? "expect-red" : "green",
  baseUrl,
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  source: { branch: sourceBranch, commit: sourceCommit, baselineCommit: red ? sourceCommit : null, workingTree: git(["status", "--porcelain", "--", "src/studio/industries/electrical", "src/studio/industries/industryDrafts.css"]) ?? "" },
  input: "Synthetic DB-1, one circuit, one typed drawing mention, one imported schedule mention, one load and one way. No customer or standards data.",
  runs: [],
  browserErrors: [],
  httpErrors: [],
};

function git(args) {
  try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20000 }).trim(); }
  catch { return null; }
}

const boardCsv = "board,total ways\nDB-1,12";
const loadCsv = [
  "circuit,board,way,load kw,diversity,circuit phase,way phase,device,rating a,rating source,revision",
  "C1,DB-1,3,1.25,,L1,L1,,,,",
].join("\n");
const mentionCsv = "document,circuit,board\nS-1,C1,DB-1";

async function journey(spec, browser) {
  const dir = join(runRoot, spec.name);
  mkdirSync(dir, { recursive: true });
  const context = await browser.newContext({ viewport: { width: spec.width, height: spec.height }, acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const run = { name: spec.name, viewport: { width: spec.width, height: spec.height }, checks: [], screenshots: [], downloads: [] };
  evidence.runs.push(run);
  page.on("console", message => { if (message.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${message.text()}`); });
  page.on("pageerror", error => evidence.browserErrors.push(`page[${spec.name}]: ${error.message}`));
  page.on("response", response => { if (response.status() >= 400) evidence.httpErrors.push(`http[${spec.name}] ${response.status()} ${response.url()}`); });
  const click = async locator => { await locator.scrollIntoViewIfNeeded(); await locator.click(); };
  const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.fill(value); };
  const check = (id, facts = {}) => run.checks.push({ id, pass: true, ...facts });
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60000 });
  const saved = () => page.waitForFunction(() => document.querySelector('[data-draft-industry="electrical"]')?.getAttribute("data-draft-save") === "saved", null, { timeout: 30000 });
  const formRef = () => page.locator("form[data-electrical-worksheet]");
  const section = legend => formRef().locator(`fieldset:has(> legend:text-is("${legend}"))`);
  const addRow = async (buttonName, legend) => {
    await click(formRef().getByRole("button", { name: buttonName, exact: true }));
    const row = section(legend);
    await row.waitFor();
    return row;
  };
  const openWorksheet = async () => {
    await click(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
    const workbench = page.locator(".industry-workbench");
    await workbench.waitFor();
    if (!(await workbench.evaluate(el => el.hasAttribute("open")))) await click(workbench.locator("> summary"));
    await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("electrical");
    await formRef().waitFor();
    return formRef();
  };
  const calculate = async form => {
    await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));
    const result = form.locator('[data-electrical-result="true"]');
    await result.waitFor();
    return result;
  };
  const capture = async (file, label, target) => {
    await target.evaluate(el => el.scrollIntoView({ block: "center", inline: "nearest" }));
    await page.waitForTimeout(120);
    const bytes = await page.screenshot({ path: join(dir, file), animations: "disabled" });
    assert.ok(bytes.length > 24 && bytes[0] === 0x89 && bytes.toString("ascii", 1, 4) === "PNG");
    const record = { file: `${red ? "runs-red" : "runs-green"}/${spec.name}/${file}`, label, bytes: bytes.length, sha256: digest(bytes), width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
    run.screenshots.push(record);
    return record;
  };
  const importCsv = async (box, textareaLabel, buttonLabel, data, filename) => {
    const [chooser] = await Promise.all([
      page.waitForEvent("filechooser"),
      box.getByLabel("Or upload a mentions CSV file", { exact: true }).click(),
    ]);
    await chooser.setFiles({ name: filename, mimeType: "text/csv", buffer: Buffer.from(data) });
    await click(box.getByRole("button", { name: buttonLabel, exact: true }));
    const status = box.locator("[data-mention-import-status]");
    await page.waitForFunction(() => document.querySelector("[data-mention-import-status]")?.getAttribute("data-mention-import-status") === "imported", null, { timeout: 10000 });
    return status;
  };

  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 90000 });
  await settle();
  let form = await openWorksheet();

  const circuit = await addRow("Add listed circuit", "Listed circuit 1");
  await fill(circuit.getByLabel("Listed circuit", { exact: true }), "C1");
  await fill(circuit.getByLabel("Listed circuit board", { exact: true }), "DB-1");
  await fill(circuit.getByLabel("Listed circuit description", { exact: true }), "Synthetic kitchen lighting");
  await fill(circuit.getByLabel("Listed circuit source reference", { exact: true }), "Synthetic circuit register row 2");

  const document1 = await addRow("Add drawing or schedule", "Drawing or schedule 1");
  await document1.getByLabel("Document type", { exact: true }).selectOption("drawing");
  await fill(document1.getByLabel("Document", { exact: true }), "D-1");
  await fill(document1.getByLabel("Document revision", { exact: true }), "A");
  const document2 = await addRow("Add drawing or schedule", "Drawing or schedule 2");
  await document2.getByLabel("Document type", { exact: true }).selectOption("schedule");
  await fill(document2.getByLabel("Document", { exact: true }), "S-1");
  await fill(document2.getByLabel("Document revision", { exact: true }), "A");
  const typedMention = await addRow("Add mention", "Mention 1");
  await fill(typedMention.getByLabel("Mention document", { exact: true }), "D-1");
  await fill(typedMention.getByLabel("Mention circuit", { exact: true }), "C1");
  await fill(typedMention.getByLabel("Mention board", { exact: true }), "DB-1");

  const mentionBox = form.locator("[data-mention-import]");
  const imported = await importCsv(mentionBox, "Mentions CSV (paste)", "Import mentions", mentionCsv, "synthetic-stale.csv");
  const importedRow = form.locator('fieldset:has(> legend:text-is("Mention 2"))');
  assert.equal(await imported.getAttribute("data-mention-import-status"), "imported");
  assert.equal(await importedRow.getByLabel("Mention source reference", { exact: true }).inputValue(), "Imported from synthetic-stale.csv, line 2");
  check("typed-and-imported-mentions-entered", { importedSource: "Imported from synthetic-stale.csv, line 2" });

  const boardBox = form.locator("[data-board-import]");
  await fill(boardBox.getByLabel("Boards CSV (paste)", { exact: true }), boardCsv);
  await click(boardBox.getByRole("button", { name: "Import boards", exact: true }));
  assert.equal(await boardBox.locator("[data-board-import-status]").getAttribute("data-board-import-status"), "imported");
  const loadBox = form.locator("[data-load-schedule-import]");
  await fill(loadBox.getByLabel("Circuit loads CSV (paste)", { exact: true }), loadCsv);
  await click(loadBox.getByRole("button", { name: "Import circuit loads", exact: true }));
  assert.equal(await loadBox.locator("[data-load-import-status]").getAttribute("data-load-import-status"), "imported");
  check("synthetic-board-way-and-load-entered", { board: "DB-1", way: 3, connectedKw: 1.25 });

  let result = await calculate(form);
  if (red) {
    assert.equal(await result.locator('[data-electrical-section="single-line-diagram"]').count(), 0, "baseline has no generated diagram");
    const circuitId = circuit.getByLabel("Listed circuit", { exact: true });
    await fill(circuitId, "C9");
    await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));
    result = form.locator('[data-electrical-result="true"]');
    await result.waitFor();
    assert.equal(await result.locator('[data-electrical-section="single-line-diagram"]').count(), 0);
    assert.equal(await result.locator("[data-electrical-way-equipment]").getByText("C1", { exact: true }).count(), 1, "baseline way schedule stays on C1");
    assert.match(await result.locator('[data-electrical-section="load-schedule"]').innerText(), /C1/);
    assert.equal(await result.getByRole("button", { name: "Export diagram SVG", exact: true }).count(), 0);
    const unknowns = (await result.locator('[data-electrical-section="circuit-identity"]').innerText()).replace(/\s+/g, " ");
    assert.match(unknowns, /D-1 mentions circuit C1, which is not in the circuit list/);
    check("expected-red-no-diagram-or-export", { observed: "No diagram or SVG export in baseline" });
    check("expected-red-rename-does-not-propagate", { registryId: await circuitId.inputValue(), wayStill: "C1", loadStill: "C1" });
    await capture("baseline-misses-diagram-and-rename.png", "Pre-feature source has no single-line diagram and rename leaves board/load schedules on C1", result.locator('[data-electrical-section="circuit-identity"]'));
  } else {
    const svgLocator = result.locator("[data-electrical-single-line] svg");
    await svgLocator.waitFor();
    const initialSvg = await svgLocator.evaluate(el => el.outerHTML);
    const nodes = await svgLocator.locator("g[data-node-kind]").evaluateAll(elements => elements.map(el => ({ kind: el.getAttribute("data-node-kind"), id: el.getAttribute("data-circuit-id"), label: el.textContent })));
    assert.deepEqual(nodes.map(node => node.kind), ["source", "board", "way", "circuit", "load"]);
    assert.ok(nodes.every(node => node.id === "C1" && node.label.includes("C1")), "every diagram node names C1");
    assert.match(initialSvg, /Synthetic circuit register row 2/);
    assert.match(initialSvg, /Imported from pasted CSV, line 2/);
    assert.match(initialSvg, /1\.25 kW/);
    check("initial-svg-has-sourced-nodes", { nodeKinds: nodes.map(node => node.kind), circuitId: "C1" });

    const [initialDownload] = await Promise.all([
      page.waitForEvent("download"),
      click(result.getByRole("button", { name: "Export diagram SVG", exact: true })),
    ]);
    const initialExportPath = join(dir, "electrical-single-line-initial.svg");
    await initialDownload.saveAs(initialExportPath);
    const initialExportBytes = readFileSync(initialExportPath);
    const initialExported = initialExportBytes.toString("utf8");
    assert.equal(initialDownload.suggestedFilename(), "electrical-single-line.svg");
    assert.match(initialExported, /C1/);
    assert.match(initialExported, /<svg /);
    run.downloads.push({ file: `runs-green/${spec.name}/electrical-single-line-initial.svg`, filename: initialDownload.suggestedFilename(), bytes: initialExportBytes.length, sha256: digest(initialExportBytes), contentType: "image/svg+xml" });
    check("svg-download-works", { filename: initialDownload.suggestedFilename(), source: "synthetic circuit, board, way and load records" });

    const circuitId = circuit.getByLabel("Listed circuit", { exact: true });
    await fill(circuitId, "C9");
    result = await calculate(form);
    const identityText = (await result.locator('[data-electrical-section="circuit-identity"]').innerText()).replace(/\s+/g, " ");
    assert.equal(await typedMention.getByLabel("Mention circuit", { exact: true }).inputValue(), "C9", "typed drawing mention follows the registry rename");
    assert.match(identityText, /S-1 mentions circuit C1, which is not in the circuit list\. Source: Imported from synthetic-stale\.csv, line 2\./);
    assert.match(identityText, /Circuit C9 does not appear on any schedule\./);
    assert.equal(await importedRow.getByLabel("Mention circuit", { exact: true }).inputValue(), "C1", "imported source stays unchanged");
    assert.equal(await importedRow.getByLabel("Mention source reference", { exact: true }).inputValue(), "Imported from synthetic-stale.csv, line 2");
    const waysText = await result.locator('[data-electrical-way-equipment]').innerText();
    const loadsText = await result.locator('[data-electrical-section="load-schedule"]').innerText();
    assert.match(waysText, /C9/);
    assert.match(loadsText, /C9/);
    const renamedSvg = await result.locator("[data-electrical-single-line] svg").evaluate(el => el.outerHTML);
    assert.match(renamedSvg, /Circuit C9/);
    assert.doesNotMatch(renamedSvg, /C1/);
    check("rename-propagates-and-stale-import-is-reported", { registry: "C9", typedDrawing: "C9", boardWay: "C9", loadSchedule: "C9", staleCsvSource: "Imported from synthetic-stale.csv, line 2" });

    await saved();
    await page.reload({ waitUntil: "domcontentloaded" });
    await settle();
    form = await openWorksheet();
    assert.equal(await form.locator('fieldset:has(> legend:text-is("Listed circuit 1"))').getByLabel("Listed circuit", { exact: true }).inputValue(), "C9");
    result = await calculate(form);
    const persistedIdentity = (await result.locator('[data-electrical-section="circuit-identity"]').innerText()).replace(/\s+/g, " ");
    assert.match(persistedIdentity, /Imported from synthetic-stale\.csv, line 2/);
    assert.match(await result.locator('[data-electrical-way-equipment]').innerText(), /C9/);
    assert.match(await result.locator('[data-electrical-section="load-schedule"]').innerText(), /C9/);
    const diagramWrap = result.locator("[data-electrical-single-line]");
    const scroll = await diagramWrap.evaluate(el => ({ clientWidth: el.clientWidth, scrollWidth: el.scrollWidth, documentWidth: document.documentElement.scrollWidth, viewportWidth: innerWidth }));
    assert.ok(scroll.documentWidth <= scroll.viewportWidth + 1, `diagram does not widen the page: ${JSON.stringify(scroll)}`);
    if (spec.width < 1100) assert.ok(scroll.scrollWidth > scroll.clientWidth, `diagram has its own horizontal scroll: ${JSON.stringify(scroll)}`);
    check("rename-and-import-source-survive-reload", { circuitId: "C9", diagramScroll: scroll });
    await capture("renamed-diagram-left-after-reload.png", "The reloaded C9 source, registry board and way nodes appear in the scrollable diagram", diagramWrap);
    const diagramBounds = await diagramWrap.boundingBox();
    assert.ok(diagramBounds, "diagram wrapper has a visible bounding box");
    await page.mouse.move(diagramBounds.x + diagramBounds.width / 2, diagramBounds.y + diagramBounds.height / 2);
    await page.mouse.wheel(900, 0);
    await page.waitForTimeout(150);
    const scrollRight = await diagramWrap.evaluate(el => el.scrollLeft);
    const rightBounds = await diagramWrap.boundingBox();
    const loadBounds = await result.locator('[data-node-kind="load"]').boundingBox();
    assert.ok(scrollRight > 0, `mouse wheel scrolls diagram right: ${scrollRight}`);
    assert.ok(rightBounds && loadBounds && loadBounds.x >= rightBounds.x - 1 && loadBounds.x + loadBounds.width <= rightBounds.x + rightBounds.width + 1, "the load node is reachable inside the scroller");
    check("load-node-reachable-by-horizontal-scroll", { scrollLeft: scrollRight, loadNodeVisible: true });
    await capture("renamed-diagram-right-after-reload.png", "Horizontal scrolling reveals the C9 circuit and connected-load nodes", diagramWrap);
    await page.mouse.move(rightBounds.x + rightBounds.width / 2, rightBounds.y + rightBounds.height / 2);
    await page.mouse.wheel(-900, 0);
    await page.waitForTimeout(100);
    await capture("stale-import-after-reload.png", "The imported schedule mention retains its source line and is reported unknown after rename", result.locator('[data-electrical-section="circuit-identity"]'));

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      click(result.getByRole("button", { name: "Export diagram SVG", exact: true })),
    ]);
    const exportPath = join(dir, "electrical-single-line-renamed.svg");
    await download.saveAs(exportPath);
    const exportBytes = readFileSync(exportPath);
    const exported = exportBytes.toString("utf8");
    assert.equal(download.suggestedFilename(), "electrical-single-line.svg");
    assert.match(exported, /Circuit C9/);
    assert.doesNotMatch(exported, /C1/);
    run.downloads.push({ file: `runs-green/${spec.name}/electrical-single-line-renamed.svg`, filename: download.suggestedFilename(), bytes: exportBytes.length, sha256: digest(exportBytes), contentType: "image/svg+xml" });
    check("renamed-svg-download-uses-current-id", { filename: download.suggestedFilename(), circuitId: "C9" });
  }

  await context.close();
}

const browser = await chromium.launch({ headless: true, channel: "chrome" });
try { for (const spec of viewports) await journey(spec, browser); }
finally { await browser.close(); }
evidence.finishedAt = new Date().toISOString();
assert.equal(evidence.browserErrors.length, 0, "browser errors: " + evidence.browserErrors.join(" | ") + " ; HTTP: " + evidence.httpErrors.join(" | "));
assert.equal(evidence.httpErrors.length, 0, "failed HTTP responses: " + evidence.httpErrors.join(" | "));
evidence.result = red ? "EXPECTED_RED" : "PASS";
evidence.screenshots = evidence.runs.flatMap(run => run.screenshots);
const output = join(browserDir, red ? "N-01-red.json" : "N-01-green.json");
writeFileSync(output, JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({ result: evidence.result, runs: evidence.runs.map(run => ({ name: run.name, checks: run.checks.length, screenshots: run.screenshots.length, downloads: run.downloads.length })), browserErrors: evidence.browserErrors.length, output }, null, 2));
