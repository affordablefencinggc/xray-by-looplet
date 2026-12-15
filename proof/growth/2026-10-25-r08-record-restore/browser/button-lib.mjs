// Copied unchanged from proof/growth/2026-10-30-review3d-design-button-components/browser/button-lib.mjs (w-field, code 18612d62) so the R-07/R-08 package re-runs it; see r07-r08-all-surfaces.mjs.
// Shared by this package's journeys (w-field, 2026-10-30): the person's design is shown in Visualise > 3D viewer with the "Show my design" button,
// not with the assistant's show_design_in_model function. Real clicks only.
import assert from "node:assert/strict";
import { openDesignWorkspace, openDrawing, SYNTHETIC_SVG } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

/** Visualise > 3D viewer > Existing building visualisation. */
export async function goToVisualise3D(page) {
  await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "3D viewer", exact: true }).click().catch(() => {});
  const mvToggle = page.locator('[data-testid="model-view-menu-toggle"]').first();
  if (await mvToggle.isVisible().catch(() => false)) { await mvToggle.click().catch(() => {}); await page.waitForTimeout(300); }
  await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
  await page.waitForTimeout(1500);
}
/** Press "Show my design" (or "Show my latest design") and wait for the design on the canvas. Returns the button's words. */
export async function showDesignWithButton(page) {
  await goToVisualise3D(page);
  const button = page.getByTestId("show-design-in-viewer");
  await button.waitFor({ state: "visible", timeout: 30000 }).catch(() => {});
  assert.ok(await button.count(), "the Show my design button is on Visualise > 3D viewer");
  await button.scrollIntoViewIfNeeded();
  const words = (await button.innerText()).trim();
  await button.click();
  await page.locator(".building-canvas canvas").first().waitFor({ timeout: 90000 }); await page.waitForTimeout(3000);
  const pressed = await page.getByRole("button", { name: /^Authored design/ }).getAttribute("aria-pressed");
  assert.equal(pressed, "true", "after the button the Authored design is the model shown");
  const problem = await page.getByTestId("show-design-problem").count();
  assert.equal(problem, 0, "the button reported no problem");
  return words;
}
/** A synthetic drawing, the demonstration design loaded in Design, then shown in the 3D viewer with the button. */
export async function openDesignWithButton(page) {
  await openDrawing(page, "viewpoint-source.svg", "image/svg+xml", Buffer.from(SYNTHETIC_SVG), 3000);
  await openDesignWorkspace(page);
  return showDesignWithButton(page);
}
