// Re-proof copy (2026-10-29, w-reprove) of proof/growth/2026-10-28-reprove-T-12/browser/t12-model-origin.mjs. Outputs go to this package. Nothing else changed.
// Re-proof copy (2026-10-28, w-reprove) of proof/growth/2026-10-22-t12-model-origin/browser/t12-model-origin.mjs. Changes: outputs go to this package; fixtures are read from the original package. Nothing else changed.
// T-12 acceptance: a user can tell where each design quantity came from and how far it has been reviewed. In the architect Materials & cost
// tab every line of the Assembly breakdown states that it is model-derived from the authored geometry at a named design revision, and
// says whether it is in the material register, out of date, review pending or reviewed. The harness loads the demonstration (nothing
// synced), syncs it to the register with a real confirmation click, edits a wall so the design revision moves on (every registered row
// becomes out of date), syncs again, and reloads. The register status is read back through the app's own IndexedDB register.
// vibespace-fallback: an on-disk isolated persistent profile in installed Chrome (launchPersistentContext), as in the C-04 and T-07 proofs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), sourcePackage = resolve(dirname(browserDir), "..", "2026-10-22-t12-model-origin"), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.t12.model-origin/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/architect/quantityProvenance.ts", "src/studio/architect/ArchitectWorkspace.tsx", "src/studio/architect/SyncDesignMaterials.tsx", "src/studio/architect/materialBridge.ts"]) },
  input: "Playwright real mouse clicks on tabs, buttons, the confirmation dialog, table rows and inspector fields; page.keyboard typing", runs: [], browserErrors: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-t12-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(30_000);
  page.on("console", m => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", e => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, d) => run.checks.push({ id, pass: true, ...d });
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  const section = page.locator("section.arch-assembly");
  const summary = () => section.locator("[data-testid=register-status-summary]");
  const shot = async (file, label) => {
    await section.evaluate(e => e.scrollIntoView({ block: "start" })); await page.waitForTimeout(300);
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const counts = async () => {
    const text = await summary().innerText();
    const n = re => Number((text.match(re) ?? [0, NaN])[1]);
    return { text: text.replace(/\s+/g, " ").trim(), notSynced: n(/(\d+) not synced/), outOfDate: n(/(\d+) out of date/), pending: n(/(\d+) review pending/), reviewed: n(/(\d+) reviewed/) };
  };
  const waitCounts = (key, value) => page.waitForFunction(([k, v]) => { const t = document.querySelector("[data-testid=register-status-summary]")?.innerText ?? ""; const m = t.match(k === "notSynced" ? /(\d+) not synced/ : k === "outOfDate" ? /(\d+) out of date/ : /(\d+) review pending/); return m && Number(m[1]) === v; }, [key, value], { timeout: 30_000 });
  const openAll = async () => { const sums = section.locator("details > summary"); for (let i = 0; i < await sums.count(); i++) { const d = section.locator("details").nth(i); if (await d.getAttribute("open") === null) await sums.nth(i).click(); } };
  const design = () => page.evaluate(() => { const k = Object.keys(localStorage).find(key => /^xray:architect:v1:[^:]+$/.test(key)); return k ? JSON.parse(localStorage.getItem(k)) : null; });
  const originLines = () => section.locator("[data-testid=line-origin]").evaluateAll(l => l.map(e => e.textContent.replace(/\s+/g, " ").trim()));
  const sync = async expectCount => {
    await page.getByRole("button", { name: "Sync to project material register" }).click();
    await page.getByRole("button", { name: "Confirm design change" }).click();
    await page.getByText(/added, .* updated, .* retired/).first().waitFor({ timeout: 60_000 });
  };
  const openMaterials = async () => { await page.getByRole("button", { name: "Materials & cost" }).click(); await section.waitFor(); await openAll(); };

  await page.goto(baseUrl); await settle();
  await page.getByRole("button", { name: "Design", exact: true }).first().click();
  await page.getByRole("button", { name: "Architectural workspace" }).click();
  await page.locator("svg.architect-plan").waitFor();
  await page.getByRole("button", { name: "Load demonstration" }).click();
  await openMaterials();

  // 1. Before any sync: every line is model-derived and not in the register.
  const note = await section.locator("[data-testid=quantity-origin-note]").innerText();
  assert.match(note, /every line here is model-derived from the authored design geometry/i);
  assert.match(note, /Origin is not approval/);
  const lineCount = await section.locator("details > ul > li").count();
  let c = await counts();
  assert.equal(c.notSynced, lineCount, "all lines are not in the register: " + c.text);
  assert.equal(c.pending + c.outOfDate + c.reviewed, 0);
  let lines = await originLines();
  assert.equal(lines.length, lineCount);
  const rev1 = (await design()).revision;
  assert.ok(lines.every(t => new RegExp(`Model-derived from authored geometry, design revision ${rev1} · Not in the material register yet`).test(t)), "every line names its origin, revision and status: " + lines[0]);
  await shot("01-before-sync.png", "Every design line is model-derived and not yet in the material register");
  check("before-sync", { lines: lineCount, designRevision: rev1, summary: c.text, firstLine: lines[0] });

  // 2. After a real sync every line is in the register with its review pending.
  await page.getByRole("button", { name: "Materials & cost" }).scrollIntoViewIfNeeded();
  await sync();
  await waitCounts("pending", lineCount);
  c = await counts();
  assert.equal(c.pending, lineCount, c.text); assert.equal(c.notSynced, 0);
  lines = await originLines();
  assert.ok(lines.every(t => /In the register, review pending/.test(t)), lines[0]);
  await shot("02-after-sync.png", "After the sync every line is in the register with review pending");
  check("after-sync", { summary: c.text, firstLine: lines[0] });

  // 3. Editing a wall moves the design revision on, so the registered rows are out of date, not silently current.
  const row = page.locator(".arch-table-scroll tbody tr").filter({ hasText: "Brickwork" }).first();
  await row.scrollIntoViewIfNeeded(); await row.click();
  const height = page.getByLabel("Wall height mm").first();
  await height.waitFor(); await height.scrollIntoViewIfNeeded(); await height.click(); await page.keyboard.press("Control+A"); await page.keyboard.type("3000"); await page.keyboard.press("Tab");
  await page.waitForTimeout(500);
  const rev2 = (await design()).revision;
  assert.ok(rev2 > rev1, `the design revision moved on: ${rev1} -> ${rev2}`);
  await openMaterials();
  await waitCounts("outOfDate", lineCount);
  c = await counts();
  assert.equal(c.outOfDate, lineCount, c.text); assert.equal(c.pending, 0);
  lines = await originLines();
  assert.ok(lines.every(t => new RegExp(`design revision ${rev2} · In the register, but from an earlier design revision`).test(t)), lines[0]);
  await shot("03-out-of-date.png", "After a wall edit the design revision moves on and every registered row is out of date");
  check("out-of-date-after-edit", { designRevisionBefore: rev1, designRevisionAfter: rev2, summary: c.text });

  // 4. Syncing again brings every row current (review pending), and a reload keeps the status.
  await sync();
  await waitCounts("pending", lineCount);
  c = await counts();
  assert.equal(c.pending, lineCount, c.text); assert.equal(c.outOfDate, 0);
  check("resync", { summary: c.text });

  // 5. Reviewing one row in the register (its own screen, with a note) moves only that line to reviewed; a reload keeps it.
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await page.getByRole("button", { name: "Quantities & components", exact: true }).click();
  await page.getByRole("button", { name: "Project material takeoff", exact: true }).click();
  const edit = page.getByRole("button", { name: /^Edit DES-/ }).first();
  await edit.waitFor(); await edit.scrollIntoViewIfNeeded(); await edit.click();
  await page.getByLabel("Review note", { exact: true }).fill("Checked against the authored plan.");
  await page.getByLabel("Quantity and source checked").check();
  await page.getByRole("button", { name: "Save physical material", exact: true }).click();
  await page.waitForTimeout(800);
  await page.reload(); await settle();
  await page.getByRole("button", { name: "Design", exact: true }).first().click();
  await page.getByRole("button", { name: "Architectural workspace" }).click();
  await page.locator("svg.architect-plan").waitFor();
  await openMaterials();
  await waitCounts("pending", lineCount - 1);
  c = await counts();
  assert.equal(c.reviewed, 1, "exactly one line is reviewed: " + c.text);
  assert.equal(c.pending, lineCount - 1); assert.equal(c.outOfDate + c.notSynced, 0);
  lines = await originLines();
  assert.equal(lines.filter(t => /In the register and reviewed/.test(t)).length, 1);
  assert.equal(lines.filter(t => /In the register, review pending/.test(t)).length, lineCount - 1);
  await shot("04-one-reviewed-after-reload.png", "After reviewing one row in the register and a reload exactly one line is reviewed and the rest are review pending");
  check("review-in-register-and-reload", { summary: c.text, designRevision: (await design()).revision });
  await context.close();
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, "t12-model-origin.json"), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`T-12 acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
