// Diagnostic, not a pass/fail proof (R-04): does the hidden set of a DRAWING's model (the plan trace and the generated wall framing) survive leaving the 3D viewer without recording?
// Real clicks, desktop 1280x800. Stage 1: hide two kinds, go to Visualise > Renders and press Adjust Model camera (back to the viewer): which chips are hidden now?
// Stage 2: hide the same two kinds, go to Takeoff and back to Visualise > 3D viewer: which chips are hidden now? The answer is written to the evidence file; nothing is asserted.
//   node probe-set-after-leaving.mjs [<base url>] [--tag=<name>]
import { chromium } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { boot, repoRootOf, scrollCanvasIntoView, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const baseUrl = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const tag = args.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const SEL = "section.live-wireframe canvas";
const MODES = [
  { id: "framing", file: join(repoRoot, "proof/growth/2026-10-30-framing-junction-studs/fixture/Synthetic-Junction-Inside-90.pdf"), name: "Synthetic-Junction-Inside-90.pdf", kicker: "Generated wall framing" },
  { id: "plan-trace", file: join(repoRoot, "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf"), name: "Synthetic-Printed-Scale-Plan.pdf", kicker: "Automatic plan trace" },
];
const chipState = (page) => page.evaluate(() => { const root = document.querySelector('[data-testid="model-visibility"]'); return root ? { hidden: [...root.querySelectorAll("button[data-visibility-facet]")].filter((b) => b.getAttribute("aria-pressed") === "false").map((b) => b.getAttribute("data-visibility-facet")), status: root.querySelector('[data-testid="model-visibility-hidden"]')?.textContent?.trim() ?? null, ids: JSON.parse(document.querySelector("section.live-wireframe canvas")?.dataset.visibleObjectIds ?? "[]").length } : null; });
const kickerWait = (page, text) => page.waitForFunction((t) => (document.querySelector("section.live-wireframe h2.kicker")?.textContent ?? "").toLowerCase().includes(t.toLowerCase()), text, { timeout: 150000 });
async function openParts(page) { const closed = page.locator('[data-testid="model-visibility-details"]:not([open]) > summary'), n = await closed.count(); for (let i = 0; i < n; i++) { const s = closed.nth(i); if (await s.isVisible()) { await s.scrollIntoViewIfNeeded(); await s.click(); await page.waitForTimeout(300); } } }
async function hide(page, keys) { await openParts(page); for (const key of keys) { const chip = page.locator(`[data-testid="model-visibility"] [data-visibility-facet="${key}"]`); if ((await chip.getAttribute("aria-pressed")) === "true") { await chip.click(); await page.waitForTimeout(350); } } await page.waitForTimeout(600); }
const goVisualise = async (page, mode) => { await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(900); await page.getByRole("button", { name: "3D viewer", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(700); await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {}); await kickerWait(page, mode.kicker); await page.waitForTimeout(3000); };

const out = { schema: "xray.r04-probe-set-after-leaving/v1", tag, startedAt: new Date().toISOString(), walks: [] };
const browser = await chromium.launch({ headless: true });
try {
  for (const mode of MODES) {
    const errors = [], { context, page } = await boot(browser, viewports[0], baseUrl, errors), walk = { mode: mode.id };
    try {
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
      await chooser.setFiles({ name: mode.name, mimeType: "application/pdf", buffer: readFileSync(mode.file) }); await page.waitForTimeout(3500);
      await goVisualise(page, mode); await scrollCanvasIntoView(page, SEL);
      await openParts(page);
      const kinds = await page.evaluate(() => [...document.querySelectorAll('[data-testid="model-visibility"] [data-visibility-group="kind"] button')].map((b) => b.getAttribute("data-visibility-facet")));
      const A = [kinds[0], kinds[kinds.length - 1]];
      await hide(page, A); walk.A = A; walk.before = await chipState(page);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(900);
      await page.getByRole("button", { name: "Renders", exact: true }).first().click(); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Adjust Model camera", exact: true }).click(); await kickerWait(page, mode.kicker); await page.waitForTimeout(3000);
      walk.afterRendersAndBack = await chipState(page);
      await hide(page, A); walk.beforeTakeoff = await chipState(page);
      await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(1500);
      await goVisualise(page, mode);
      walk.afterTakeoffAndBack = await chipState(page);
    } catch (error) { walk.error = String(error.message ?? error).split("\n")[0].slice(0, 260); }
    walk.browserErrors = errors.length; out.walks.push(walk); await context.close();
    console.log(JSON.stringify(walk));
  }
} finally { await browser.close(); }
out.finishedAt = new Date().toISOString();
writeFileSync(join(packageDir, "browser-new", `probe-set-after-leaving-${tag}.json`), JSON.stringify(out, null, 2) + "\n");
