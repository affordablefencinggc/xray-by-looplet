// Z-09 acceptance: "Oversized files fail safely without freezing or partial writes." Two deliberate resource-exhaustion tests in the
// running app, at desktop 1280x800 and tablet 834x1112 with real clicks:
//  1. An oversized drawing (a 101 MiB file against the 100 MB plan limit) and a malformed one are refused, nothing is added to the
//     project, and the page stays responsive (a long-task observer and a timed tab click).
//  2. Browser storage is filled to its quota; an edit that cannot be stored is refused with a message, the previously stored design is
//     byte-for-byte unchanged (no partial write), and the same edit succeeds once space is freed and survives a reload.
// vibespace-fallback: an on-disk isolated persistent profile in installed Chrome (launchPersistentContext), as in the I-01 and Z-13 proofs.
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
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const QUOTA_NOISE = /QuotaExceeded|exceeded the quota|Failed to execute 'setItem'/i;
const evidence = { schema: "xray.z09.resource-limits/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/documents.ts", "src/studio/architect/ArchitectWorkspace.tsx", "src/studio/architect/persistence.ts"]) },
  input: "Playwright real clicks and file chooser; a 101 MiB file; localStorage filled to its quota", runs: [], browserErrors: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-z09-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  await context.addInitScript(() => {
    window.__longTasks = [];
    try { new PerformanceObserver(list => { for (const e of list.getEntries()) window.__longTasks.push(Math.round(e.duration)); }).observe({ entryTypes: ["longtask"] }); } catch { /* not supported */ }
  });
  const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(60_000);
  page.on("console", m => { if (m.type() === "error" && !QUOTA_NOISE.test(m.text())) evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", e => { if (!QUOTA_NOISE.test(e.message)) evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`); });
  const check = (id, d) => run.checks.push({ id, pass: true, ...d });
  const shot = async (file, label) => {
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const maxLong = () => page.evaluate(() => Math.max(0, ...window.__longTasks));
  const docs = () => page.evaluate(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return { documents: s.job.documents.length, active: s.job.activeDocumentId, revision: s.job.revision }; });
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });

  await page.goto(baseUrl); await settle();

  // 1a. An oversized drawing is refused with a reason; nothing is added; the page stays responsive.
  const before = await docs();
  const big = Buffer.alloc(101 * 1024 * 1024); big.write("%PDF-1.4\n", 0, "ascii");
  const started = Date.now();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click()]);
  await chooser.setFiles({ name: "Oversized-101MiB.pdf", mimeType: "application/pdf", buffer: big });
  const refusal = page.getByText(/larger than the 100 MB plan limit/);
  await refusal.first().waitFor({ timeout: 60_000 });
  const refusedAfterMs = Date.now() - started;
  const refusalText = (await refusal.first().innerText()).replace(/\s+/g, " ");
  const after = await docs();
  assert.deepEqual(after, before, "an oversized file adds nothing to the project");
  const tabStart = Date.now();
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().waitFor();
  const tabMs = Date.now() - tabStart;
  assert.ok(tabMs < 1500, "a tab click right after the refusal responds in " + tabMs + " ms");
  const long1 = await maxLong();
  assert.ok(long1 < 3000, "no main-thread task over 3 s while refusing the file: " + long1 + " ms");
  await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
  await shot("01-oversized-refused.png", "A 101 MiB drawing is refused with the 100 MB reason and the project is unchanged");
  check("oversized-file-refused", { bytes: big.length, refusal: refusalText, refusedAfterMs, tabResponseMs: tabMs, longestTaskMs: long1, projectBefore: before, projectAfter: after });

  // 1b. A malformed small file adds nothing.
  const [chooser2] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
  await chooser2.setFiles({ name: "garbage.pdf", mimeType: "application/pdf", buffer: Buffer.from("this is not a pdf at all, just text") });
  await page.waitForTimeout(2500);
  const afterBad = await docs();
  assert.equal(afterBad.documents, before.documents, "a malformed file adds nothing");
  const notices = (await page.locator("[role=alert], [role=status]").allInnerTexts()).join(" | ").replace(/\s+/g, " ");
  check("malformed-file-adds-nothing", { documents: afterBad.documents, notices: notices.slice(0, 300) });

  // 2. Storage exhaustion: fill localStorage to its quota, then try to store an edit.
  await page.getByRole("button", { name: "Design", exact: true }).first().click();
  await page.getByRole("button", { name: "Architectural workspace" }).click();
  await page.locator("svg.architect-plan").waitFor();
  await page.getByRole("button", { name: "Load demonstration" }).click();
  await page.waitForTimeout(800);
  const designKey = await page.evaluate(() => Object.keys(localStorage).find(k => /^xray:architect:v1:[^:]+$/.test(k)));
  assert.ok(designKey, "the demonstration design is stored");
  const stored = () => page.evaluate(k => localStorage.getItem(k), designKey);
  const storedBefore = await stored();
  const filled = await page.evaluate(() => {
    let n = 0, step = 1 << 20, bytes = 0;
    while (step >= 1) {
      try { localStorage.setItem("xray-z09-filler-" + n, "x".repeat(step)); n += 1; bytes += step; } catch { step = step >> 1; }
    }
    return { keys: n, bytes };
  });
  assert.ok(filled.bytes > 1_000_000, "the quota was reached after about " + filled.bytes + " bytes of filler");
  const editHeight = async () => {
    await page.getByRole("button", { name: "Materials & cost", exact: true }).click();
    const row = page.locator(".arch-table-scroll tbody tr").filter({ hasText: "Brickwork" }).first();
    await row.scrollIntoViewIfNeeded(); await row.click();
    const height = page.getByLabel("Wall height mm").first();
    await height.waitFor(); await height.scrollIntoViewIfNeeded(); await height.click();
    await page.keyboard.press("Control+A"); await page.keyboard.type("3300"); await page.keyboard.press("Tab");
    await page.waitForTimeout(1200);
  };
  await editHeight();
  const refusedMessage = (await page.locator(".arch-error[role=alert]").allInnerTexts()).join(" | ").replace(/\s+/g, " ");
  const storedAfterFailure = await stored();
  assert.equal(storedAfterFailure, storedBefore, "the previously stored design is byte-for-byte unchanged after the failed write");
  assert.ok(refusedMessage.length > 0, "the refusal is shown to the person");
  assert.match(refusedMessage, /not saved|unchanged|Existing design remains|storage|quota/i);
  await shot("02-storage-full-edit-refused.png", "Storage is full: the edit is refused with a message and the stored design is unchanged");
  const long2 = await maxLong();
  assert.ok(long2 < 3000, "no main-thread task over 3 s during the failed write: " + long2 + " ms");
  check("storage-full-edit-refused", { fillerBytes: filled.bytes, message: refusedMessage.slice(0, 300), storedUnchanged: true, longestTaskMs: long2 });

  // Free the space: the same edit is stored and survives a reload.
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("xray-z09-filler-")) localStorage.removeItem(k); });
  await page.locator(".arch-error[role=alert]").getByRole("button", { name: /Dismiss/ }).click().catch(() => {});
  await editHeight();
  const storedAfterRetry = await stored();
  assert.notEqual(storedAfterRetry, storedBefore, "with space free the same edit is stored");
  assert.ok(JSON.parse(storedAfterRetry).walls.some(w => w.height === 3300), "the stored design carries the edit");
  await page.reload(); await settle();
  await page.getByRole("button", { name: "Design", exact: true }).first().click();
  await page.getByRole("button", { name: "Architectural workspace" }).click();
  await page.locator("svg.architect-plan").waitFor();
  assert.ok(JSON.parse(await stored()).walls.some(w => w.height === 3300), "the edit survives a reload");
  await shot("03-after-space-freed-and-reload.png", "With space freed the same edit is stored and survives a reload");
  check("retry-after-space-freed", { storedChanged: true, survivesReload: true });
  await context.close();
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, "z09-resource-limits.json"), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`Z-09 resource-limit acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
