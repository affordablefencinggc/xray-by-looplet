// N-01 acceptance (bounded mentions import): a CSV of synthetic drawing and schedule circuit mentions is pasted or uploaded into the electrical worksheet. A bad file is refused in sentences naming the lines and imports nothing; a good file adds mentions with their file and line as the source; the circuit identity check judges them exactly as typed ones.
// Real pointer events and a real file chooser at desktop 1280x800 and tablet 834x1112, with a synthetic file.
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
  schema: "xray.n01.mentions-import/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: {
    commit: git(["rev-parse", "HEAD"]),
    srcChanges: git(["status", "--porcelain", "--", "src/studio/industries/electrical", "src/studio/industries/draftStorage.ts", "src/studio/industries/IndustryDraftWorkbench.tsx"]),
  },
  input: "Playwright locator clicks, which dispatch trusted mouse events at the control's position; no touch or tap events; an isolated on-disk persistent profile in installed Chrome.",
  runs: [], browserErrors: [],
};
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name);
  mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-electrical-profile-"));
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
  const openWorksheet = async () => {
    await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
    const workbench = page.locator(".industry-workbench");
    await workbench.waitFor({ timeout: 20_000 });
    const open = await workbench.evaluate((el) => el.hasAttribute("open"));
    if (!open) await press(workbench.locator("> summary"));
    await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("electrical");
    form = workbench.locator("form[data-electrical-worksheet]");
    await form.waitFor();
    return workbench;
  };
  const calculate = async () => { await press(form.getByRole("button", { name: "Calculate electrical draft", exact: true })); };
  const sectionText = async (name) => (await form.locator(`[data-electrical-section="${name}"]`).innerText()).replace(/\s+/g, " ");

  await page.goto(baseUrl);
  await settle();
  await openWorksheet();
  // Typed: two listed circuits and two documents (a drawing and a schedule). The mentions are what gets imported.
  for (const [index, id, board] of [[1, "C1", "DB-1"], [2, "C2", "DB-1"]]) {
    const circuit = await addRow("Add listed circuit", "Listed circuit " + index);
    await fill(circuit.getByLabel("Listed circuit", { exact: true }), id);
    await fill(circuit.getByLabel("Listed circuit board", { exact: true }), board);
    await fill(circuit.getByLabel("Listed circuit description", { exact: true }), "QA synthetic circuit");
    await fill(circuit.getByLabel("Listed circuit source reference", { exact: true }), "QA synthetic circuit list");
  }
  for (const [index, kind, id] of [[1, "drawing", "D1"], [2, "schedule", "S1"]]) {
    const document = await addRow("Add drawing or schedule", "Drawing or schedule " + index);
    await document.getByLabel("Document type", { exact: true }).selectOption(kind);
    await fill(document.getByLabel("Document", { exact: true }), id);
    await fill(document.getByLabel("Document revision", { exact: true }), "A");
  }

  const box = form.locator("[data-mention-import]");
  const status = box.locator("[data-mention-import-status]");
  const csv = box.getByLabel("Mentions CSV (paste)", { exact: true });
  const mentionRows = () => form.locator('fieldset:has(> legend:text-matches("^Mention [0-9]+$"))');
  const HEAD = "document,circuit,board";
  const GOOD = [HEAD, "D1,C1,DB-1", "D1,C2,DB-2", "S1,C1,DB-1", "S1,C3,DB-1"].join("\n");
  const BAD = [HEAD, ",C1,DB-1", "D1,C2,", "S1,C3"].join("\n");
  const importButton = box.getByRole("button", { name: "Import mentions", exact: true });

  // 1. A bad file is refused in plain sentences naming its lines, and nothing is imported.
  await fill(csv, BAD);
  await press(importButton);
  assert.equal(await status.getAttribute("data-mention-import-status"), "refused");
  const refused = (await status.innerText()).replace(/\s+/g, " ");
  assert.match(refused, /Line 2: the document is blank\. It is not guessed, so the row was not imported\./);
  assert.match(refused, /Line 3: the board is blank\. It is not guessed, so the row was not imported\./);
  assert.match(refused, /Line 4: the row has 2 fields but the header has 3\./);
  assert.match(refused, /Nothing was imported/);
  assert.equal(await mentionRows().count(), 0, "no mention was added by a refused file");
  await shot("01-bad-file-refused.png", "A file with a blank document, a blank board and a short row is refused in sentences naming lines 2, 3 and 4; nothing is imported", box);
  check("bad-file-refused", { sentences: refused.slice(0, 400) });

  // 2. A good file through a real file chooser adds a mention per row, each sourced to its file and line.
  const upload = async () => {
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), box.getByLabel("Or upload a mentions CSV file", { exact: true }).click({ force: true })]);
    await chooser.setFiles({ name: "synthetic-mentions.csv", mimeType: "text/csv", buffer: Buffer.from(GOOD) });
    await page.waitForFunction(() => document.querySelector("[data-mention-import] textarea").value.includes("S1,C3,DB-1"), null, { timeout: 10_000 });
  };
  await upload();
  await press(importButton);
  assert.equal(await status.getAttribute("data-mention-import-status"), "imported");
  assert.match((await status.innerText()).replace(/\s+/g, " "), /Imported 4 mentions from synthetic-mentions\.csv/);
  assert.equal(await mentionRows().count(), 4);
  assert.equal(await section("Mention 2").getByLabel("Mention board", { exact: true }).inputValue(), "DB-2");
  assert.equal(await section("Mention 2").getByLabel("Mention source reference", { exact: true }).inputValue(), "Imported from synthetic-mentions.csv, line 3");
  await shot("02-good-file-imported.png", "A good file uploaded through a file chooser: four mentions, each sourced to the file and line", section("Mention 2"));
  check("good-file-imported", { mentions: 4 });

  // 3. The circuit identity check judges them exactly as typed mentions.
  await calculate();
  const text = await sectionText("circuit-identity");
  assert.match(text, /D1 puts circuit C2 on board DB-2, but the circuit list puts it on board DB-1\./);
  assert.match(text, /S1 mentions circuit C3, which is not in the circuit list\./);
  assert.match(text, /Circuit C2 does not appear on any schedule\./);
  await shot("03-identity-check-judges-imported-mentions.png", "The identity check reports C2 on the wrong board in D1, C3 not in the circuit list, and C2 missing from the schedule", form.locator('[data-electrical-section="circuit-identity"]'));
  check("identity-judges-imported", { text: text.slice(0, 500) });

  // 4. The same file again is refused rather than doubled.
  await upload();
  await press(importButton);
  assert.equal(await status.getAttribute("data-mention-import-status"), "refused");
  assert.match((await status.innerText()).replace(/\s+/g, " "), /already in the list/);
  assert.equal(await mentionRows().count(), 4);
  check("same-file-refused", {});

  // 5. The imported mentions and their sources survive a reload.
  await page.reload();
  await settle();
  await openWorksheet();
  assert.equal(await mentionRows().count(), 4);
  assert.equal(await section("Mention 4").getByLabel("Mention source reference", { exact: true }).inputValue(), "Imported from synthetic-mentions.csv, line 5");
  await shot("04-after-reload.png", "After a reload the imported mentions and their sources are still there", section("Mention 4"));
  check("survives-reload", {});

  await context.close();
}

for (const spec of RUNS) await runOne(spec);
evidence.finishedAt = new Date().toISOString();
assert.equal(evidence.browserErrors.length, 0, "browser errors: " + evidence.browserErrors.join(" | "));
evidence.result = "PASS";
evidence.screenshots = evidence.runs.flatMap((r) => r.screenshots);
evidence.source.changes = evidence.source.srcChanges ?? "";
writeFileSync(join(browserDir, "n01-mentions-import.json"), JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({ result: evidence.result, runs: evidence.runs.map((r) => ({ name: r.name, checks: r.checks.length, screenshots: r.screenshots.length })), browserErrors: evidence.browserErrors.length }, null, 2));
