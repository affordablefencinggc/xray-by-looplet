// U-10 layout look: the shared preview as it sits in the Layers panel, the Blocks section and the batch panel at the two evidence sizes of the repo (desktop 1280x800, tablet 834x1112) and, for the owner's rule that a UI change is also looked at
// on a phone and a tablet, 390x844 and 820x1180. The multi-view-audit device frame cannot host this app in headless Chromium ("$_TSR is not defined"), so these are plain viewports of the page. It is a LOOK: it opens each preview (Move selection,
// Make block, Redefine from selection, a batch value) and measures where the card sits and how big its buttons are, and takes captures. Nothing is applied: the button that commits in each preview (Move, Make block, Redefine, Apply) is never pressed; Cancel is. The designs
// are the synthetic ones of the journeys (u10-lib.mjs), written to the disposable headless profile to start from.
//
//   node layout-look.mjs [http://127.0.0.1:8127/]      writes layout-look.json and the captures (look/runs/<viewport>/)
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { press, previewOf, selectKinds, setBatchField, start } from "../browser/u10-lib.mjs";

const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const here = import.meta.dirname;
const VIEWPORTS = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }, { name: "phone-390x844", width: 390, height: 844 }, { name: "tablet-820x1180", width: 820, height: 1180 }];
const result = { schema: "xray.u10-layout-look.v1", baseUrl, startedAt: new Date().toISOString(), viewports: [] };
const browser = await chromium.launch({ headless: true });
for (const vp of VIEWPORTS) {
  const out = { name: vp.name, viewport: vp, previews: {}, captures: [], browserErrors: [] };
  mkdirSync(join(here, "runs", vp.name), { recursive: true });
  // Each design is loaded in a browser context of its own (as the journeys do): the workspace does not reload a design written to storage while it is open.
  const part = async (variant, steps) => {
    const errors = [], { context, page } = await boot(browser, vp, baseUrl, errors);
    const look = async (key, file, what) => {
      const card = previewOf(page);
      await card.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(350);
      out.previews[key] = await card.evaluate((el) => {
        const r = el.getBoundingClientRect(), buttons = [...el.querySelectorAll("button")].map((b) => { const q = b.getBoundingClientRect(); return { label: b.textContent.trim(), height: Math.round(q.height), right: Math.round(q.right) }; });
        const list = el.querySelector(".affected-preview-list");
        return { title: el.querySelector("h3").textContent.trim(), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), window: innerWidth, pageScrollWidth: document.documentElement.scrollWidth, buttons, itemsListed: el.querySelectorAll("li").length, listScrolls: list ? list.scrollHeight > list.clientHeight + 1 : false };
      });
      await page.screenshot({ path: join(here, "runs", vp.name, file) });
      out.captures.push({ file: `runs/${vp.name}/${file}`, what });
    };
    try { await start(page, variant); await steps(page, look); } catch (e) { out.error = (out.error ? out.error + " | " : "") + clean(e.message).split(String.fromCharCode(10))[0].slice(0, 200); }
    out.browserErrors.push(...errors.map(clean));
    await context.close();
  };
  // Layers: Move selection (the locked design has Annotation already, so nothing has to be added).
  await part("locked", async (page, look) => {
    await selectKinds(page, [/^Select all reference circles/]);
    const panel = page.getByTestId("layer-panel");
    await panel.scrollIntoViewIfNeeded(); if (!(await panel.evaluate((el) => el.open))) { await panel.locator("summary").click(); await page.waitForTimeout(400); }
    await panel.getByLabel("Move selection to layer").selectOption({ label: "Annotation" });
    await press(page, panel.getByRole("button", { name: "Move selection", exact: true }));
    await look("layers", "01-layers-preview.png", "Move selection with the two circles selected (one on the locked layer Frozen): the preview and the design's refusal");
    await previewOf(page).getByRole("button", { name: "Cancel", exact: true }).click(); await page.waitForTimeout(300);
  });
  // Batch edit: a batch value (here the circle radius) in the inspector.
  await part("batch", async (page, look) => {
    await selectKinds(page, [/^Select all reference circles/, /^Select all curves/]);
    await setBatchField(page, "Circle radius mm (reference circles)", 500);
    await look("batch", "02-batch-preview.png", "the circle radius typed for two circles and two curves: the batch preview lists the circles only");
    await previewOf(page).getByRole("button", { name: "Cancel", exact: true }).click(); await page.waitForTimeout(300);
  });
  // Blocks (the blocks design): Make block and Redefine.
  await part("blocks", async (page, look) => {
    await selectKinds(page, [/^Select all reference circles/]);
    const section = page.getByTestId("blocks-section");
    await section.scrollIntoViewIfNeeded();
    await section.getByLabel("Block name", { exact: true }).fill("Marker2");
    await press(page, section.getByRole("button", { name: "Make block", exact: true }));
    await look("makeBlock", "03-make-block-preview.png", "Make block with the two circles selected: the preview");
    await previewOf(page).getByRole("button", { name: "Cancel", exact: true }).click(); await page.waitForTimeout(300);
    await section.getByLabel("Attributes", { exact: true }).fill("REV=1");
    await press(page, section.getByRole("button", { name: "Redefine Marker from the selection", exact: true }));
    await look("redefine", "04-redefine-preview.png", "Redefine Marker from the two circles with the attribute REV: the preview");
    await previewOf(page).getByRole("button", { name: "Cancel", exact: true }).click(); await page.waitForTimeout(300);
  });
  const cards = Object.values(out.previews);
  out.measures = cards.length ? {
    anyBeyondTheWindow: cards.filter((c) => c.right > c.window || c.left < 0 || c.pageScrollWidth > c.window).length,
    buttonsBeyondTheWindow: cards.flatMap((c) => c.buttons.filter((b) => b.right > c.window)).length,
    smallestButton: Math.min(...cards.flatMap((c) => c.buttons.map((b) => b.height))),
    widestCard: Math.max(...cards.map((c) => c.width)),
  } : null;
  result.viewports.push(out);
  console.log(`${vp.name}: ${out.error ? "ERROR " + out.error : `cards ${cards.length}, beyond the window ${out.measures.anyBeyondTheWindow}, buttons beyond the window ${out.measures.buttonsBeyondTheWindow}, smallest button ${out.measures.smallestButton}px, widest card ${out.measures.widestCard}px of ${vp.width}`}, browser errors ${out.browserErrors.length}`);
}
await browser.close();
result.finishedAt = new Date().toISOString();
writeFileSync(join(here, "layout-look.json"), JSON.stringify(result, null, 2) + String.fromCharCode(10));
