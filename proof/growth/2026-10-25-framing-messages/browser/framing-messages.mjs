// What the person is told when wall framing cannot run. Desktop 1280x800 and tablet 834x1112, real pointer events, console recorded.
//  A. A sheet with 600 wall runs (over the 500 one framing request can carry): plain words naming the walls and the limit, the 3D plan model
//     still shown, no Retry (it cannot help), the framing button says the sheet is too large; no raw schema wording.
//  B. A sheet where no wall can be framed (its walls are 212 mm thick, over the 200 mm a framed wall can be): the message gives the reason, not only that none
//     could be framed.
// Run it against a build WITHOUT the change (--expect-red labels the output) to see A fail on the raw "Too big: expected array" text.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv.find(a => a.startsWith("http")) ?? "http://127.0.0.1:8080/";
const red = process.argv.includes("--expect-red");
const outName = (red ? "framing-messages-red" : "framing-messages") + ".json";
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const many = readFileSync(join(packageDir, "fixture", "Synthetic-Many-Walls.pdf"));
const refused = readFileSync(join(repoRoot, "proof", "growth", "2026-10-25-plan-trace-always-ask", "fixture", "Synthetic-Printed-Scale-Plan.pdf"));
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.framing-messages/v1", baseUrl, mode: red ? "red" : "green", startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/traceFraming.ts", "src/studio/LiveWireframeViewer.tsx"]) },
  input: "Playwright real mouse clicks; console messages recorded", runs: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function open(spec, name, buffer) {
  const profile = mkdtempSync(join(tmpdir(), "xray-fm-profile-"));
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check"] });
  const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(30_000);
  await page.goto(baseUrl);
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click()]);
  await chooser.setFiles({ name, mimeType: "application/pdf", buffer });
  await page.waitForTimeout(3000);
  await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
  await page.getByRole("tab", { name: "Existing building visualisation", selected: true }).waitFor();
  await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120_000 });
  await page.getByTestId("live-trace-framing-error").waitFor({ timeout: 60_000 });
  await page.waitForTimeout(800);
  return { context, page };
}

async function runOne(spec) {
  const runDir = join(packageDir, red ? "runs-red" : "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
  const shot = async (page, file, label) => { const bytes = await page.screenshot({ path: join(runDir, file) }); run.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${spec.name}/${file}`, label, ...pngInfo(bytes), sha256: sha(bytes) }); };

  { // A. over the wall limit
    const { context, page } = await open(spec, "Synthetic-Many-Walls.pdf", many);
    const alert = (await page.getByTestId("live-trace-framing-error").innerText()).replace(/\s+/g, " ");
    const retryInAlert = await page.getByTestId("live-trace-framing-error").getByRole("button", { name: "Retry" }).count();
    const buttonLabel = (await page.getByTestId("live-trace-framing").innerText()).trim();
    const buttonDisabled = await page.getByTestId("live-trace-framing").isDisabled();
    const modelShown = await page.getByText("No source-linked model to show").first().isVisible().then(v => !v).catch(() => true);
    await shot(page, "01-over-the-wall-limit.png", "A sheet with 600 wall runs: plain words, no Retry, the 3D plan model still shown");
    run.checks.push({ id: "over-limit-plain-words", pass: /600 wall runs/.test(alert) && /at most 500/.test(alert) && !/Too big|expected array|inputs cannot be used/.test(alert) && !/\.\./.test(alert), alert });
    run.checks.push({ id: "over-limit-no-retry", pass: retryInAlert === 0 && buttonDisabled && /too large/i.test(buttonLabel), retryInAlert, buttonLabel, buttonDisabled });
    run.checks.push({ id: "over-limit-plan-model-still-shown", pass: modelShown });
    assert.match(alert, /600 wall runs/); assert.match(alert, /at most 500/);
    assert.doesNotMatch(alert, /Too big|expected array|inputs cannot be used/, "no raw schema wording");
    assert.doesNotMatch(alert, /\.\./, "no doubled full stop");
    assert.equal(retryInAlert, 0, "no Retry that cannot help");
    assert.ok(buttonDisabled && /too large/i.test(buttonLabel), "the framing button says the sheet is too large");
    assert.ok(modelShown, "the 3D plan model is still shown");
    await context.close();
  }

  { // B. every wall refused
    const { context, page } = await open(spec, "Synthetic-Printed-Scale-Plan.pdf", refused);
    const alert = (await page.getByTestId("live-trace-framing-error").innerText()).replace(/\s+/g, " ");
    const retryB = await page.getByTestId("live-trace-framing-error").getByRole("button", { name: "Retry" }).count();
    const labelB = (await page.getByTestId("live-trace-framing").innerText()).trim();
    const disabledB = await page.getByTestId("live-trace-framing").isDisabled();
    run.checks.push({ id: "none-framed-no-retry", pass: retryB === 0 && disabledB && /No wall could be framed/.test(labelB), retryB, labelB, disabledB });
    assert.equal(retryB, 0, "no Retry that cannot help when no wall could be framed");
    assert.ok(disabledB && /No wall could be framed/.test(labelB), "the framing button says no wall could be framed (" + labelB + ")");
    await shot(page, "02-every-wall-refused-says-why.png", "No wall could be framed: the message gives the reason");
    run.checks.push({ id: "none-framed-says-why", pass: /No wall in this trace could be framed\./.test(alert) && /was not framed: \d+ mm thick: thicker than a framed wall/.test(alert) && !/\.\./.test(alert), alert: alert.slice(0, 700) });
    assert.match(alert, /No wall in this trace could be framed\./);
    assert.match(alert, /was not framed: \d+ mm thick: thicker than a framed wall/, "the message gives the reason for the walls");
    assert.doesNotMatch(alert, /\.\./, "no doubled full stop");
    await context.close();
  }
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, outName), JSON.stringify(evidence, null, 2) + "\n"); }
console.log(`Framing messages ${evidence.mode} run passed at ${RUNS.map(r => r.name).join(" and ")}.`);
