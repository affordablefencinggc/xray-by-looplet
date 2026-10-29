// The "Show my design" button itself, before and after it is pressed (w-field, 2026-10-30): Visualise > 3D viewer > Existing building visualisation with a
// synthetic drawing and the demonstration design loaded in Design. Headless Chromium, desktop 1280x800 and tablet 834x1112, real clicks.
//   node button-capture.mjs <base url>
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, finish, makeEvidence, openDesignWorkspace, openDrawing, repoRootOf, shotWriter, viewports, SYNTHETIC_SVG } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { goToVisualise3D } from "./button-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8137/";
const evidence = makeEvidence({ schema: "xray.show-design-button.capture/v1", baseUrl, mode: "green", repoRoot, sourcePaths: ["src/studio/ShowDesignButton.tsx", "src/studio/SourceBuildingViewer.tsx", "src/studio/showDesignInViewer.ts"] });
const shot = shotWriter({ packageDir, evidence, red: false });
let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    try {
      await openDrawing(page, "viewpoint-source.svg", "image/svg+xml", Buffer.from(SYNTHETIC_SVG), 3000);
      await goToVisualise3D(page);
      note("no-design-no-button", `buttons: ${await page.getByTestId("show-design-in-viewer").count()}`, (await page.getByTestId("show-design-in-viewer").count()) === 0);
      await openDesignWorkspace(page);
      await goToVisualise3D(page);
      const button = page.getByTestId("show-design-in-viewer");
      await button.waitFor({ state: "visible", timeout: 30000 });
      const row = (await page.locator(".live-wireframe-controls").first().innerText()).replace(/\s+/g, " ");
      note("the-button-sits-in-the-model-source-row", row.slice(0, 200), /Show my design/.test(row));
      await button.scrollIntoViewIfNeeded();
      await shot(page, vp.name, "00-show-my-design-button.png", "Visualise > 3D viewer with a design in Design: the Show my design button in the model source row");
      await button.click();
      await page.locator(".building-canvas canvas").first().waitFor({ timeout: 90000 }); await page.waitForTimeout(3000);
      const pressed = await page.getByRole("button", { name: /^Authored design/ }).getAttribute("aria-pressed");
      note("one-press-shows-the-design", `Authored design pressed: ${pressed}; button left: ${await button.count()}`, pressed === "true" && (await button.count()) === 0);
      await page.locator(".live-wireframe-controls").first().scrollIntoViewIfNeeded();
      await shot(page, vp.name, "00b-design-shown-by-the-button.png", "After one press: the Authored design is shown and selected; the button is gone because that revision is on screen");
      if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    } finally { evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`)); await context.close(); }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, join(import.meta.dirname, "button-capture.json"), failure);
if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log("PASS");
