// X-02 re-proof (2026-10-28, w-reprove): an unsupported project schema is refused with the original bytes preserved.
// Playwright port of the 2026-10-21 scenario (proof/growth/2026-10-21-x02-unsupported-schema-refusal/scenario.json): the same
// synthetic 108-byte record seeded before boot, the same checks, at 1280x800 and 834x1112 in their own fresh contexts. Added:
// a real click on "Retry loading saved project" (still refused, bytes unchanged) and on "Download saved project record" (the
// downloaded file equals the stored bytes).
// usage: node x02-unsupported-schema.mjs <baseUrl> <label>
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8137/", label = process.argv[3] ?? "dev";
const RAW = JSON.stringify({ schemaVersion: 99, fixture: "x02-unsupported-schema", note: "synthetic fixture; contains no project data" });
const sha = v => createHash("sha256").update(v).digest("hex");
const fnv = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(16).padStart(8, "0"); };
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const evidence = { schema: "xray.x02.unsupported-schema-reprove/v1", label, baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  fixture: { raw: RAW, bytes: RAW.length, fnv1a: fnv(RAW), sha256: sha(RAW) }, runs: [], browserErrors: [] };
const pngInfo = b => ({ width: b.readUInt32BE(16), height: b.readUInt32BE(20) });

const browser = await chromium.launch({ headless: true, channel: "chrome" });
try {
  for (const spec of RUNS) {
    const runDir = join(packageDir, "runs", `${label}-${spec.name}`); mkdirSync(runDir, { recursive: true });
    const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
    const context = await browser.newContext({ viewport: spec.viewport, acceptDownloads: true });
    await context.addInitScript(raw => { if (!sessionStorage.getItem("x02:seeded")) { localStorage.setItem("xray:fencing-job:v2", raw); sessionStorage.setItem("x02:seeded", "1"); } }, RAW);
    const page = await context.newPage(); page.setDefaultTimeout(30_000);
    page.on("console", m => { if (m.type() === "error") evidence.browserErrors.push(`console[${label} ${spec.name}]: ${m.text()}`); });
    page.on("pageerror", e => evidence.browserErrors.push(`page[${label} ${spec.name}]: ${e.message}`));
    const shot = async (file, text) => { const b = await page.screenshot({ path: join(runDir, file) }); run.screenshots.push({ file: `runs/${label}-${spec.name}/${file}`, label: text, bytes: b.length, sha256: sha(b), ...pngInfo(b) }); };
    const read = () => page.evaluate(() => {
      const section = document.querySelector('[data-project-recovery="blocked"]');
      const central = document.querySelector(".workspace-central-content");
      return { mounted: section instanceof HTMLElement, alert: section?.querySelector('[role="alert"]')?.textContent?.trim() ?? "", heading: section?.querySelector("h2")?.textContent?.trim() ?? "",
        body: section?.textContent?.replace(/\s+/g, " ").trim() ?? "", centralChildren: central?.children.length ?? null, onlyRefusal: Boolean(central && central.children.length === 1 && central.children[0].matches('[data-project-recovery="blocked"]')),
        buttons: Array.from(section?.querySelectorAll("button") ?? []).map(b => b.textContent.trim()), raw: localStorage.getItem("xray:fencing-job:v2"), legacy: localStorage.getItem("xray:fencing-job:v1"),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, box: section ? { w: Math.round(section.getBoundingClientRect().width), h: Math.round(section.getBoundingClientRect().height) } : null,
        devBundle: Boolean(document.querySelector('script[src*="@vite/client"], script[src*="virtual:tanstack-start-dev-client-entry"]')), scripts: Array.from(document.scripts).map(s => s.src).filter(Boolean).slice(0, 4) };
    });
    const assertRefused = s => {
      assert.ok(s.mounted, "the blocked project-recovery notice is mounted");
      assert.ok(s.alert.endsWith("Unsupported project schema version 99; expected 2."), "the refusal states the version and the expected one: " + s.alert); // since 10-21 it is prefixed "This project was saved by a newer version of X-Ray."
      assert.equal(s.heading, "Your saved project has been preserved");
      assert.ok(s.body.includes("Editing is paused so a blank workspace cannot replace your saved work."));
      assert.ok(s.onlyRefusal, "no editing pane is mounted beside the refusal");
      for (const b of ["Retry loading saved project", "Download saved project record"]) assert.ok(s.buttons.includes(b), `recovery action ${b}`);
      assert.equal(s.raw, RAW, "the stored bytes are unchanged"); assert.equal(s.legacy, null, "no legacy record was created");
      assert.ok(s.overflow <= 1, "no horizontal overflow");
    };
    try {
      await page.goto(baseUrl);
      await page.locator('[data-project-recovery="blocked"]').waitFor({ timeout: 60_000 });
      const first = await read(); assertRefused(first);
      await shot("01-refused.png", "Unsupported schema 99 refused; the saved record is preserved and editing is paused");
      run.checks.push({ id: "refused", pass: true, alert: first.alert, bytes: first.raw.length, fnv1a: fnv(first.raw), buttons: first.buttons, box: first.box, devBundle: first.devBundle, scripts: first.scripts });
      await page.getByRole("button", { name: "Retry loading saved project", exact: true }).click();
      await page.waitForTimeout(1500);
      const retried = await read(); assertRefused(retried);
      run.checks.push({ id: "retry-still-refused", pass: true, bytesUnchanged: retried.raw === RAW });
      const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download saved project record", exact: true }).click()]);
      const path = join(runDir, download.suggestedFilename()); await download.saveAs(path);
      const got = readFileSync(path, "utf8");
      assert.equal(got, RAW, "the downloaded record is the stored bytes");
      await shot("02-after-retry-and-download.png", "After Retry and Download: still refused, bytes unchanged");
      run.checks.push({ id: "download-equals-stored", pass: true, file: download.suggestedFilename(), bytes: got.length, sha256: sha(got) });
    } finally { await context.close(); }
  }
} finally { await browser.close(); evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, `x02-${label}.json`), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`X-02 (${label}) acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
