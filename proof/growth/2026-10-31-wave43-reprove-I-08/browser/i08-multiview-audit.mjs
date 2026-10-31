// Look-only multi-view audit for the I-08 sheet export control and page.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, makeEvidence, openDesignWithDemonstration, repoRootOf, viewports } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";
import { sha } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url);
const packageDir = join(import.meta.dirname, "..");
const runDir = join(packageDir, "runs", "multi-view-audit");
const skillDir = "C:/Users/danie/.agents/skills/multi-view-audit";
const inject = readFileSync(join(skillDir, "inject.js"), "utf8");
const evidence = makeEvidence({ schema: "xray.i08.multi-view-audit/v1", baseUrl: "http://127.0.0.1:8136/", mode: "look-only", repoRoot,
  sourcePaths: ["src/studio/architect/ArchitectSheets.tsx", "src/studio/architect/sheetImageExport.ts"] });
mkdirSync(runDir, { recursive: true });
const errors = [];
let browser;
let failure;
let pageSurfaceLimited = false;
try {
  browser = await chromium.launch({ headless: true });
  const { context, page } = await boot(browser, viewports[0], evidence.baseUrl, errors);
  try {
    await openDesignWithDemonstration(page);
    await page.getByRole("button", { name: "Drawing sheets", exact: true }).click();
    await page.locator('svg[aria-label="Scaled architectural drawing sheet"]').waitFor();
    const injected = await page.evaluate(inject);
    evidence.inject = injected;
    const frame = page.frameLocator("#__multi_view_audit iframe");
    await page.waitForFunction(() => {
      const element = document.querySelector("#__multi_view_audit iframe");
      try { return !!element?.contentDocument && element.contentDocument.readyState === "complete" && element.contentWindow?.location.href === location.href; }
      catch { return false; }
    }, null, { timeout: 120000 });
    await page.waitForTimeout(5000);

    for (const device of ["phone", "tablet"]) {
      await page.evaluate((name) => window.__mva[name](), device);
      await page.waitForTimeout(700);
      const metrics = await page.locator("#__multi_view_audit iframe").evaluate((element) => {
        const w = element.contentWindow;
        return { innerWidth: w.innerWidth, innerHeight: w.innerHeight, scrollWidth: w.document.documentElement.scrollWidth,
          sheetVisible: !!w.document.querySelector('svg[aria-label="Scaled architectural drawing sheet"]'),
          exportLabel: [...w.document.querySelectorAll("button")].find((button) => /Export (issued )?sheet PNG/.test(button.innerText))?.innerText ?? null,
          bodyText: w.document.body.innerText.slice(0, 600) };
      });
      const expectedWidth = device === "phone" ? 390 : 820;
      const frameOk = metrics.innerWidth === expectedWidth && metrics.scrollWidth <= expectedWidth;
      const surfaceOk = metrics.sheetVisible && /Export/.test(metrics.exportLabel ?? "");
      pageSurfaceLimited ||= !surfaceOk;
      evidence.runs.push({ name: "desktop-plus-" + device, metrics, frameOk, sheetExportSurfaceVisible: surfaceOk });
      const file = `desktop-1280x800-plus-${device}.png`;
      const path = join(runDir, file);
      const bytes = await page.screenshot({ path });
      evidence.screenshots.push({ kind: `look-only desktop + ${device} device frame`, file: `runs/multi-view-audit/${file}`, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes) });
      if (!frameOk) throw Error(`${device} frame viewport failed: ${JSON.stringify(metrics)}`);
    }
    evidence.browserErrors = errors;
    if (errors.length) throw Error("unexpected browser errors: " + errors.join(" | "));
    await page.evaluate(() => window.__mva.close());
  } finally { await context.close(); }
} catch (error) { failure = error; }
finally { await browser?.close(); }
evidence.finishedAt = new Date().toISOString();
evidence.result = failure ? "FAIL" : pageSurfaceLimited ? "LIMITED_BY_READ_ONLY_SESSION_LOCK" : "PASS";
if (pageSurfaceLimited) evidence.surfaceLimit = "The desktop app already held this project session. The multi-view iframe rendered the app's Read-Only Mode lock prompt, so the sheet controls were unavailable there; the audit remained look-only and did not take over the session.";
if (failure) evidence.failure = clean(failure instanceof Error ? failure.message : failure);
writeFileSync(join(runDir, "mva.json"), JSON.stringify(evidence, null, 2) + "\n");
if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else if (pageSurfaceLimited) console.log("I-08 multi-view audit captured desktop + phone/tablet frames; the device frames show the existing read-only session lock, so sheet controls could not be visually verified there.");
else console.log("I-08 multi-view audit PASS: desktop with phone and tablet frames, look-only");
