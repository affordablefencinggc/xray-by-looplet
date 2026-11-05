// Throwaway experiment, not part of the pass/fail evidence: does the one-line change `material.clipShadows = true` stop the sun shadow of walls the section removed?
// Same design, same cut as stage A4 (plane at -0.075 m, kept side below, typed into the control), desktop 1280x800 only. The source line is edited for the
// second reading and restored byte for byte (SHA-256 compared, `git diff -- src` empty).
// Run: node experiment-clip-shadows.mjs http://127.0.0.1:8121/
import { chromium } from "playwright";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { boot, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { makeCamera, designSolids, designCentre, keepPlanes, castRay, sunVisible } from "./journey-geometry.mjs";
import { BREAKS, applyBreak } from "./breaks.mjs";

const repoRoot = resolve(import.meta.dirname, "..", "..", "..", "..");
const packageDir = resolve(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const CANVAS = 'canvas[aria-label="Live architectural 3D model"]';
BREAKS["clip-shadows-experiment"] = {
  file: "src/studio/architect/Architect3D.tsx",
  says: "the clipped solids stop casting shadow where they are clipped (clipShadows = true)",
  find: "for (const material of materials) { material.clippingPlanes = clipping; material.needsUpdate = true; }",
  replace: "for (const material of materials) { material.clippingPlanes = clipping; material.clipShadows = true; material.needsUpdate = true; }",
};
const { centre, groundY } = designCentre(), SOLIDS = designSolids();
const vp = viewports[0];
mkdirSync(join(packageDir, "runs-experiment"), { recursive: true });

async function reading(browser, label) {
  const errors = [], { context, page } = await boot(browser, vp, baseUrl, errors);
  try {
    await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: /Restore/ }).click()]);
    await chooser.setFiles({ name: "r03-section-design.json", mimeType: "application/json", buffer: readFileSync(join(packageDir, "fixture", "r03-section-design.json")) });
    await page.getByRole("button", { name: "Confirm design change" }).click();
    await page.waitForFunction((sel) => Number(document.querySelector(sel)?.dataset.meshCount) > 5, CANVAS, { timeout: 60000 });
    await page.waitForTimeout(1500);
    const controls = page.locator('[data-testid="architect-model-sections"] [data-testid="model-sections"]');
    await controls.scrollIntoViewIfNeeded(); if (!(await controls.evaluate((e) => e.open))) await controls.locator("summary").click();
    await page.getByLabel("Enable single section plane", { exact: true }).check();
    await page.getByLabel("Section plane axis", { exact: true }).selectOption("y");
    await page.getByLabel("Section plane kept side", { exact: true }).selectOption("negative");
    const input = page.locator('input[type="number"][aria-label^="Section plane position in "]');
    await input.fill("-0.075"); await input.press("Enter"); await page.waitForTimeout(1200);
    await page.locator(CANVAS).scrollIntoViewIfNeeded(); await page.waitForTimeout(1500);
    const snap = await page.evaluate((sel) => { const c = document.querySelector(sel), o = document.createElement("canvas"); o.width = c.width; o.height = c.height; const x = o.getContext("2d", { willReadFrequently: true }); x.drawImage(c, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let bin = ""; for (let i = 0; i < d.length; i += 0x8000) bin += String.fromCharCode.apply(null, d.subarray(i, i + 0x8000)); return { w: c.width, h: c.height, cam: c.dataset.cameraPosition, b64: btoa(bin) }; }, CANVAS);
    const rgba = Buffer.from(snap.b64, "base64"), cam = makeCamera({ position: snap.cam.split(",").map(Number), target: centre, width: snap.w, height: snap.h });
    const keep = keepPlanes({ plane: { axis: 1, offset: -0.075, keep: "negative" } });
    let ghost = 0, ghostLum = 0, lit = 0, litLum = 0;
    for (let j = 4; j < snap.h - 4; j += 2) for (let i = 4; i < snap.w - 4; i += 2) {
      const hit = castRay(SOLIDS, keep, cam.ray(i, j), groundY); if (hit.cls !== "ground") continue;
      const k = (j * snap.w + i) * 4, y = 0.2126 * rgba[k] + 0.7152 * rgba[k + 1] + 0.0722 * rgba[k + 2];
      const litCut = sunVisible(SOLIDS, keep, hit.point, [0, 1, 0]), litUncut = sunVisible(SOLIDS, [], hit.point, [0, 1, 0]);
      if (litCut && !litUncut) { ghost++; ghostLum += y; } else if (litCut && litUncut) { lit++; litLum += y; }
    }
    const shotPath = join(packageDir, "runs-experiment", `A4-${label}-${vp.name}.png`);
    await page.screenshot({ path: shotPath });
    return { label, ghostSamples: ghost, ghostMeanLuminance: +(ghostLum / ghost).toFixed(1), litGroundMeanLuminance: +(litLum / lit).toFixed(1), errors, capture: shotPath.slice(packageDir.length + 1).replace(/\\/g, "/") };
  } finally { await context.close(); }
}

const browser = await chromium.launch({ headless: true });
const out = { schema: "xray.r03-clip-shadows-experiment/v1", note: "throwaway; the source line is restored and `git diff -- src` is empty afterwards", readings: [] };
let broke = null;
try {
  out.readings.push(await reading(browser, "as-is"));
  broke = applyBreak(repoRoot, "clip-shadows-experiment");
  out.edit = { file: broke.spec.file, says: broke.spec.says, sha256Before: broke.hashBefore, sha256Edited: broke.hashBroken };
  await new Promise((r) => setTimeout(r, 2500));
  out.readings.push(await reading(browser, "clipShadows-true"));
} finally {
  await browser.close();
  if (broke) out.restored = broke.restore();
}
writeFileSync(join(packageDir, "experiment-clip-shadows.json"), JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify(out.readings, null, 1), JSON.stringify(out.restored));
