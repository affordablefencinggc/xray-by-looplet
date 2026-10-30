// A CAD drawing with lines and no placed components (a flat outline) opened in Visualise > 3D viewer > Source-linked components (w-field, 2026-10-30).
// Before: the whole page failed ("Something went wrong / Invalid model section bounds"). Now: the viewer says the drawing has no placed components.
// Fixture: proof/growth/2026-10-29-exchange-i13/fixtures/synthetic-shed-outline.dxf (synthetic). Headless Chromium, desktop 1280x800 and tablet 834x1112.
//   node flat-dxf.mjs <base url> [--expect-red]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, finish, makeEvidence, openDrawing, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8137/";
const red = process.argv.includes("--expect-red");
const FIXTURE = "proof/growth/2026-10-29-exchange-i13/fixtures/synthetic-shed-outline.dxf";
const evidence = makeEvidence({ schema: "xray.source-components.flat-dxf/v1", baseUrl, mode: red ? "red" : "green", repoRoot, fixtures: { "synthetic-shed-outline.dxf": FIXTURE },
  sourcePaths: ["src/studio/SourceModelViewer.tsx", "src/studio/viewerSectionBounds.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: "runs-flat-red" });
let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    try {
      await openDrawing(page, "synthetic-shed-outline.dxf", "application/dxf", readFileSync(join(repoRoot, FIXTURE)), 5000);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "3D viewer", exact: true }).click().catch(() => {});
      await page.waitForTimeout(3000);
      // A CAD drawing opens on Source-linked components by default; the tab is pressed too when it is there.
      const tab = page.getByRole("tab", { name: "Source-linked components" });
      if (await tab.count()) await tab.click();
      await page.waitForTimeout(12000);
      const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
      await shot(page, vp.name, "01-flat-outline.png", "Source-linked components of a flat CAD outline");
      note("the-page-did-not-fail", text.match(/Something went wrong.{0,60}/)?.[0] ?? "no failure page", !/Something went wrong/.test(text));
      note("the-viewer-says-there-are-no-placed-components", text.match(/No placed CAD components to show.{0,80}/)?.[0] ?? text.slice(0, 200), /No placed CAD components to show/.test(text));
      note("the-app-is-still-usable", `Drawings tab visible: ${await page.getByRole("button", { name: "Drawings", exact: true }).first().isVisible()}`, await page.getByRole("button", { name: "Drawings", exact: true }).first().isVisible());
      const pageErrors = errors.filter((e) => /Invalid model section bounds|pageerror/.test(e));
      note("no-page-error", pageErrors.join(" | ").slice(0, 200) || "none", pageErrors.length === 0);
    } finally { evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e.slice(0, 300)}`)); await context.close(); }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, join(import.meta.dirname, red ? "flat-dxf-red.json" : "flat-dxf-green.json"), failure);
if (red) { console.log(failure ? `red run failed as expected: ${evidence.failure}` : "red run PASSED: not the broken build"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log("PASS");
