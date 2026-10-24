// N-08 acceptance (bounded containment import): a CSV of synthetic route segments with the circuits each route carries is pasted or uploaded into the electrical worksheet. A bad file is refused in sentences naming the lines and imports nothing; a good file adds routes and segments with their file and line as the source; the containment check judges them exactly as typed ones.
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
  schema: "xray.n08.containment-import/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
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
  const box = form.locator("[data-containment-import]");
  const status = box.locator("[data-containment-import-status]");
  const csv = box.getByLabel("Containment CSV (paste)", { exact: true });
  const routeRows = () => form.locator('fieldset:has(> legend:text-matches("^Route [0-9]+$"))');
  const segmentRows = () => form.locator('fieldset:has(> legend:text-matches("^Segment [0-9]+$"))');
  const HEAD = "route,segment,length m,circuits,allowance m";
  const GOOD = [HEAD, 'R1,S1,12.4,"C1, C2",2', 'R1,S2,3.1,"C1, C2",2', "R2,S1,5,C1,"].join("\n");
  const BAD = [HEAD, "R1,S1,Unknown,C1,", 'R1,S2,3.1,"C1, C2",2', 'R1,S3,2,C3,2', "R2,S1,5,C1,n/a"].join("\n");
  const importButton = box.getByRole("button", { name: "Import containment routes", exact: true });

  // 1. A bad file is refused in plain sentences naming its lines, and nothing is imported.
  await fill(csv, BAD);
  await press(importButton);
  assert.equal(await status.getAttribute("data-containment-import-status"), "refused");
  const refused = (await status.innerText()).replace(/\s+/g, " ");
  assert.match(refused, /Line 2: the length "Unknown" is not a plain number greater than zero, so the row was not imported\. Unknown is never turned into zero\./);
  assert.match(refused, /Line 4: route "R1" carries "C3" here but "C1, C2" on line 3\. A route's rows must agree\./);
  assert.match(refused, /Line 5: the allowance "n\/a" is neither blank nor a plain number greater than zero\./);
  assert.match(refused, /Nothing was imported/);
  assert.equal(await routeRows().count(), 0, "no route was added by a refused file");
  assert.equal(await segmentRows().count(), 0, "no segment was added by a refused file");
  await shot("01-bad-file-refused.png", "A file with an Unknown length, a route whose rows disagree and a bad allowance is refused in sentences naming the lines; nothing is imported", box);
  check("bad-file-refused", { sentences: refused.slice(0, 500) });

  // 2. A good file through a real file chooser adds routes and segments, each length sourced to its file and line.
  const upload = async () => {
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), box.getByLabel("Or upload a containment CSV file", { exact: true }).click({ force: true })]);
    await chooser.setFiles({ name: "synthetic-routes.csv", mimeType: "text/csv", buffer: Buffer.from(GOOD) });
    await page.waitForFunction(() => document.querySelector("[data-containment-import] textarea").value.includes("R2,S1,5"), null, { timeout: 10_000 });
  };
  await upload();
  await press(importButton);
  assert.equal(await status.getAttribute("data-containment-import-status"), "imported");
  assert.match((await status.innerText()).replace(/\s+/g, " "), /Imported 2 routes and 3 segments from synthetic-routes\.csv/);
  assert.equal(await routeRows().count(), 2);
  assert.equal(await segmentRows().count(), 3);
  assert.equal(await section("Route 1").getByLabel("Route circuits", { exact: true }).inputValue(), "C1, C2");
  assert.equal(await section("Segment 2").getByLabel("Segment length (m) source reference", { exact: true }).inputValue(), "Imported from synthetic-routes.csv, line 3");
  assert.equal(await section("Route 2").getByLabel("Route allowance (m, optional)", { exact: true }).inputValue(), "", "a blank allowance stays blank: none supplied");
  await shot("02-good-file-imported.png", "A good file uploaded through a file chooser: two routes and three segments, each length sourced to the file and line", section("Segment 2"));
  check("good-file-imported", { routes: 2, segments: 3 });

  // 3. The containment check judges them exactly as typed rows: R1 is 12.4 + 3.1 + 2 m allowance = 17.5 m, and C1 rides R1 and R2.
  await calculate();
  const text = await sectionText("containment");
  assert.match(text, /R1 15\.5 2 17\.5 C1, C2/, "R1 route length: " + text.slice(0, 300));
  assert.match(text, /R2 5 0 5 C1/);
  assert.match(text, /C1 R1, R2 22\.5 23/);
  assert.match(text, /C2 R1 17\.5 18/);
  await shot("03-containment-judges-imported-routes.png", "The containment check gives R1 17.5 m and puts C1 on R1 and R2 (22.5 m, order 23 m)", form.locator('[data-electrical-section="containment"]'));
  check("containment-judges-imported", { text: text.slice(0, 400) });

  // 4. The same file again is refused rather than doubled.
  await upload();
  await press(importButton);
  assert.equal(await status.getAttribute("data-containment-import-status"), "refused");
  assert.match((await status.innerText()).replace(/\s+/g, " "), /already in the list/);
  assert.equal(await routeRows().count(), 2);
  assert.equal(await segmentRows().count(), 3);
  check("same-file-refused", {});

  // 5. The imported routes and their sources survive a reload.
  await page.reload();
  await settle();
  await openWorksheet();
  assert.equal(await segmentRows().count(), 3);
  assert.equal(await section("Segment 3").getByLabel("Segment length (m) source reference", { exact: true }).inputValue(), "Imported from synthetic-routes.csv, line 4");
  await shot("04-after-reload.png", "After a reload the imported routes and their sources are still there", section("Segment 3"));
  check("survives-reload", {});

  await context.close();
}

for (const spec of RUNS) await runOne(spec);
evidence.finishedAt = new Date().toISOString();
assert.equal(evidence.browserErrors.length, 0, "browser errors: " + evidence.browserErrors.join(" | "));
evidence.result = "PASS";
evidence.screenshots = evidence.runs.flatMap((r) => r.screenshots);
evidence.source.changes = evidence.source.srcChanges ?? "";
writeFileSync(join(browserDir, "n08-containment-import.json"), JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({ result: evidence.result, runs: evidence.runs.map((r) => ({ name: r.name, checks: r.checks.length, screenshots: r.screenshots.length })), browserErrors: evidence.browserErrors.length }, null, 2));
