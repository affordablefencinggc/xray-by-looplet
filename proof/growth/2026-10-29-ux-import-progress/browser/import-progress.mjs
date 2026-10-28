// U-08 browser journey: opening drawings says what it is doing and can be stopped (w-services,
// 2026-10-29). Headless installed Chrome, a fresh on-disk profile per viewport, desktop 1280x800
// and tablet 834x1112, real file chooser and real pointer clicks.
//
// Two synthetic 45 MB PDFs are generated at run time by ../fixture/make-large-synthetic-pdf.mjs
// (seeds "a" and "b"; sizes and SHA-256 in the evidence), so reading them takes long enough to see.
// 1. Both chosen: the status line names a file, "of 2", its size and the step, with Stop opening.
//    Stop opening is clicked: the line says "Opening stopped. Nothing was added to this project."
//    and the empty project's Open a drawing card is still there.
// 2. Both chosen again and left alone: the line goes, the drawing is in, and the project lists
//    both files.
// --expect-red: the run passes only if every viewport fails (used with the fix broken).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "http://127.0.0.1:8131/";
const expectRed = process.argv.includes("--expect-red");
const runsName = expectRed ? "runs-red" : "runs";
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const fixtureDir = mkdtempSync(join(tmpdir(), "xray-large-pdf-"));
const files = ["a", "b"].map((seed) => {
  const path = join(fixtureDir, `synthetic-large-${seed}.pdf`);
  execFileSync(process.execPath, [join(packageDir, "fixture", "make-large-synthetic-pdf.mjs"), path, "45", seed]);
  const bytes = readFileSync(path);
  return { path, name: `synthetic-large-${seed}.pdf`, bytes: bytes.length, sha256: sha(bytes) };
});
const evidence = {
  schema: "xray.ux.import-progress/v1", baseUrl, expectRed, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: files.map(({ name, bytes, sha256 }) => ({ name, bytes, sha256, generator: "proof/growth/2026-10-29-ux-import-progress/fixture/make-large-synthetic-pdf.mjs <out> 45 <seed>" })),
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  input: "real file chooser (Playwright setFiles), Playwright locator clicks; headless installed Chrome; fresh on-disk profile per viewport",
  runs: [], browserErrors: [], failures: [],
};
const pngInfo = (b) => ({ width: b.readUInt32BE(16), height: b.readUInt32BE(20) });
let currentContext = null;

async function runOne(spec) {
  const runDir = join(packageDir, runsName, spec.name);
  mkdirSync(runDir, { recursive: true });
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "xray-import-progress-")), {
    headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
  });
  currentContext = context;
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(60_000);
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|status of 422/.test(m.text())) evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, detail) => run.checks.push({ id, pass: true, ...detail });
  const shot = async (file, label) => {
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `${runsName}/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const status = page.locator("p.import-status");
  const choose = async () => {
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await chooser.setFiles(files.map((f) => f.path));
  };

  await page.goto(baseUrl);
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 90_000 });
  await page.waitForTimeout(1500);

  // 1. Choose both, see the line, stop.
  await choose();
  await page.locator('p.import-status[data-import-phase="working"]').waitFor({ timeout: 20_000 });
  const working = (await status.innerText()).replace(/\s+/g, " ").trim();
  await shot("import-01-working.png", "Opening two 45 MB drawings: the status line and Stop opening");
  assert.match(working, /^Opening synthetic-large-[ab]\.pdf \([12] of 2, 45\.0 MB\): (reading and checking the file|preparing its sheets)\. Nothing is saved until every file is checked\./);
  await status.getByRole("button", { name: "Stop opening", exact: true }).click();
  await page.locator('p.import-status[data-import-phase="stopped"]').waitFor({ timeout: 30_000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const after = (await status.count()) ? (await status.innerText()).replace(/\s+/g, " ").trim() : "(no status line)";
  const stillEmpty = await page.getByRole("heading", { name: "Open a drawing", exact: true }).count();
  await shot("import-02-stopped.png", "After Stop opening: nothing added");
  assert.equal(after, "Opening stopped. Nothing was added to this project.", `after Stop the line reads: ${after}`);
  assert.equal(stillEmpty, 1, "the empty project's Open a drawing card must still be there");
  check("stop-adds-nothing", { working, after });

  // 2. Choose both again and let it finish.
  await choose();
  await page.getByText("Your drawing is in. What next?").waitFor({ timeout: 90_000 });
  await page.waitForTimeout(1500);
  assert.equal(await status.count(), 0, "the status line goes when the drawings are in");
  await page.getByRole("button", { name: "Project", exact: true }).first().click();
  const dialog = page.locator("dialog.workspace-dialog[open]");
  await dialog.waitFor();
  const listed = (await dialog.innerText());
  await shot("import-03-both-in.png", "Left alone: both drawings are in the project");
  assert.match(listed, /2 of 2 plans|of 2 plans/, "the project lists two plans");
  check("finishes-when-left-alone", {});
  await context.close();
}

for (const spec of RUNS) {
  try { await runOne(spec); }
  catch (error) {
    evidence.failures.push({ run: spec.name, error: String(error?.message ?? error).split("\n").slice(0, 6).join(" ") });
    await currentContext?.close().catch(() => {});
  }
}
evidence.result = expectRed ? (evidence.failures.length === RUNS.length ? "RED-AS-EXPECTED" : "NOT-RED")
  : (evidence.failures.length === 0 && evidence.browserErrors.length === 0 ? "PASS" : "FAIL");
writeFileSync(join(browserDir, expectRed ? "import-progress-red.json" : "import-progress.json"), JSON.stringify(evidence, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures, runs: evidence.runs.map((r) => ({ name: r.name, checks: r.checks.length, screenshots: r.screenshots.length })), browserErrors: evidence.browserErrors.length }, null, 2));
if (expectRed ? evidence.result !== "RED-AS-EXPECTED" : evidence.result !== "PASS") process.exit(1);
