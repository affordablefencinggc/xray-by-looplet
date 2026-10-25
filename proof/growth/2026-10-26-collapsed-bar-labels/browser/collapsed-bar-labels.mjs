// Independent-walk item 5: the collapsed Design header, Drawing tools and Measurement tools bars say what is inside, so a hidden Load demonstration, Backup,
// Restore, Select, Wall or Run is not mistaken for a missing control. Desktop 1280x800 and tablet 834x1112, real clicks.
//   node collapsed-bar-labels.mjs <base url> [--expect-red]
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8080/";
const red = process.argv.includes("--expect-red");
const resultPath = join(import.meta.dirname, red ? "collapsed-bar-labels-red.json" : "collapsed-bar-labels.json");
const FIXTURE = "proof/growth/2026-10-25-plan-trace-locked-scale/fixture/Synthetic-Unscaled-Plan.pdf";
const evidence = makeEvidence({ schema: "xray.collapsed-bar-labels/v1", baseUrl, mode: red ? "red" : "green", repoRoot, fixtures: { "Synthetic-Unscaled-Plan.pdf": FIXTURE },
  sourcePaths: ["src/studio/AdjustableTopRow.tsx", "src/studio/adjustableTopRow.css", "src/studio/architect/ArchitectWorkspace.tsx", "src/studio/Studio.tsx"] });
const shot = shotWriter({ packageDir, evidence, red });

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    try {
      const bar = async (rowId) => page.evaluate((id) => { const row = document.querySelector(`[data-top-row="${id}"]`); const b = row?.querySelector(".top-row-expand"); if (!b) return null; const r = b.getBoundingClientRect(); const cap = b.querySelector(".top-row-caption"); return { text: cap.textContent.replace(/\s+/g, " ").trim(), height: Math.round(r.height), width: Math.round(r.width), truncated: cap.scrollWidth > cap.clientWidth, description: b.getAttribute("aria-description"), name: b.getAttribute("aria-label"), contains: cap.querySelector("[data-testid=top-row-contains]")?.textContent ?? null }; }, rowId);

      // Design: header and tools.
      await openDesignWorkspace(page);
      await page.getByRole("button", { name: /^Collapse design header/ }).click(); await page.waitForTimeout(500);
      await page.getByRole("button", { name: /^Collapse drawing tools/ }).click(); await page.waitForTimeout(500);
      const h = await bar("design-header"), t = await bar("design-tools");
      note("the-collapsed-design-header-names-what-is-in-it", `"${h.text}" (${h.width}x${h.height}, truncated ${h.truncated})`, /Design header/.test(h.text) && /Load demonstration/.test(h.text) && /Backup/.test(h.text) && /Restore/.test(h.text) && h.contains !== null);
      note("the-collapsed-drawing-tools-name-their-tools", `"${t.text}" (${t.width}x${t.height}, truncated ${t.truncated})`, /Drawing tools/.test(t.text) && /Select/.test(t.text) && /Wall/.test(t.text) && /Door/.test(t.text));
      note("each-bar-stays-one-line-tall", `heights ${h.height} and ${t.height}`, h.height <= 30 && t.height <= 30);
      note("the-accessible-names-are-unchanged-and-the-contents-are-the-description", `name "${h.name}"; description "${h.description}"`, h.name === "Expand design header" && /^Holds Load demonstration/.test(h.description ?? "") && t.name === "Expand drawing tools");
      await shot(page, vp.name, "01-design-bars-collapsed.png", "Design: both bars collapsed, each saying what it holds");
      // the label is a way back: expand from the bar, the buttons are there
      await page.getByRole("button", { name: /^Expand design header/ }).click(); await page.waitForTimeout(400);
      await page.getByRole("button", { name: /^Expand drawing tools/ }).click(); await page.waitForTimeout(400);
      note("expanding-brings-the-named-buttons-back", `Load demonstration ${await page.getByRole("button", { name: "Load demonstration" }).isVisible()}, Wall ${await page.getByRole("button", { name: /^Wall/ }).first().isVisible()}`, (await page.getByRole("button", { name: "Load demonstration" }).isVisible()) && (await page.getByRole("button", { name: /^Wall/ }).first().isVisible()));

      // Takeoff: the measurement tools bar.
      await page.getByRole("button", { name: "Drawings", exact: true }).first().click(); await page.waitForTimeout(800);
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: /Open drawing|Add drawing/ }).first().click()]);
      await chooser.setFiles({ name: "Synthetic-Unscaled-Plan.pdf", mimeType: "application/pdf", buffer: readFileSync(join(repoRoot, FIXTURE)) });
      await page.waitForTimeout(3500);
      await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
      await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor(); await page.waitForTimeout(900);
      const m = await bar("measure-tools");
      note("the-collapsed-measurement-tools-name-their-tools", `"${m.text}" (${m.width}x${m.height})`, !!m && /Measurement tools/.test(m.text) && /Run/.test(m.text) && /Area/.test(m.text) && /Snap/.test(m.text) && m.height <= 30);
      await page.evaluate(() => { window.scrollTo(0, 0); });
      await shot(page, vp.name, "02-measurement-tools-bar.png", "Takeoff with the scale unset: the collapsed Measurement tools bar names Run, Area, Gate and the rest");
      if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    } finally { evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`)); await context.close(); }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Collapsed bar labels red run failed as expected: ${evidence.failure}` : "red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Collapsed bar labels PASS: ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
