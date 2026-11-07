// R-03 self-walk: empty, duplicate, huge and reload, each read from the page (control values, the canvas pixels, the viewer's own data attributes and console).
// Same fixture and the same independent class reading as the journey, desktop 1280x800 and tablet 834x1112. Not part of the expected-red plan.
// Run: node self-walk.mjs http://127.0.0.1:8121/
import { chromium } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { boot, viewports, makeEvidence } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { classifyRgb } from "./journey-geometry.mjs";

const repoRoot = resolve(import.meta.dirname, "..", "..", "..", "..");
const packageDir = resolve(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const CANVAS = 'canvas[aria-label="Live architectural 3D model"]';
const FIXTURE = "proof/growth/2026-11-05-r03-section-caps/fixture/r03-section-design.json";
const evidence = makeEvidence({ schema: "xray.r03-self-walk/v1", baseUrl, mode: "self-walk", repoRoot, sourcePaths: ["src/studio/modelSection.ts", "src/studio/ModelSectionControls.tsx", "src/studio/architect/Architect3D.tsx"], fixtures: { design: FIXTURE } });
evidence.observations = [];
const checks = evidence.checks;
const record = (vp, id, pass, detail) => { checks.push({ viewport: vp, id, pass: !!pass, detail }); console.log(`  ${pass ? "ok  " : "FAIL"} ${vp.split("-")[0]} ${id}: ${detail}`); return !!pass; };

const read = (page) => page.evaluate((sel) => {
  const c = document.querySelector(sel), o = document.createElement("canvas"); o.width = c.width; o.height = c.height;
  const x = o.getContext("2d", { willReadFrequently: true }); x.drawImage(c, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data; let bin = "";
  for (let i = 0; i < d.length; i += 0x8000) bin += String.fromCharCode.apply(null, d.subarray(i, i + 0x8000));
  return { w: c.width, h: c.height, caps: Number(c.dataset.sectionCapCount ?? -1), ids: JSON.parse(c.dataset.visibleObjectIds ?? "[]"), b64: btoa(bin) };
}, CANVAS).then((r) => { const rgba = Buffer.from(r.b64, "base64"), counts = { light: 0, wall: 0, slab: 0, door: 0, other: 0 }; for (let k = 0; k < rgba.length; k += 4) counts[classifyRgb([rgba[k], rgba[k + 1], rgba[k + 2]])]++; return { ...r, b64: undefined, counts, hash: rgba.reduce((h, v, i) => (i % 97 === 0 ? (h * 31 + v) % 1000000007 : h), 7) }; });
async function settled(page) { await page.waitForTimeout(700); let prev = await read(page); for (let i = 0; i < 10; i++) { await page.waitForTimeout(250); const next = await read(page); if (next.hash === prev.hash && next.caps === prev.caps) return next; prev = next; } return prev; }
const controlsOf = (page) => page.locator('[data-testid="architect-model-sections"] [data-testid="model-sections"]');
async function openControls(page) { const c = controlsOf(page); await c.scrollIntoViewIfNeeded(); if (!(await c.evaluate((e) => e.open))) await c.locator("summary").click(); }
async function openDesign(page) {
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1500);
}
async function restore(page) {
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: /Restore/ }).click()]);
  await chooser.setFiles({ name: "r03-section-design.json", mimeType: "application/json", buffer: readFileSync(join(repoRoot, FIXTURE)) });
  await page.getByRole("button", { name: "Confirm design change" }).click();
  await page.waitForFunction((sel) => Number(document.querySelector(sel)?.dataset.meshCount) > 5, CANVAS, { timeout: 60000 });
  await page.waitForTimeout(1500);
}
const planeInput = (page) => page.locator('input[type="number"][aria-label^="Section plane position in "]');
async function planeCut(page, value) {
  await page.getByLabel("Enable single section plane", { exact: true }).check();
  await page.getByLabel("Section plane axis", { exact: true }).selectOption("y");
  await page.getByLabel("Section plane kept side", { exact: true }).selectOption("negative");
  await planeInput(page).fill(String(value)); await planeInput(page).press("Enter");
}

const browser = await chromium.launch({ headless: true });
let failure = null;
try {
  for (const vp of viewports) {
    console.log(`--- ${vp.name}`);
    const errors = [], { context, page } = await boot(browser, vp, baseUrl, errors);
    try {
      // ---- empty: the design workspace with nothing drawn; both cuts switched on
      await openDesign(page);
      await page.locator(CANVAS).waitFor({ timeout: 30000 });
      await page.waitForFunction((sel) => Number(document.querySelector(sel)?.dataset.frameCount) > 0, CANVAS, { timeout: 30000 }).catch(() => {});
      await openControls(page);
      await page.getByLabel("Enable six-face section box", { exact: true }).check();
      await page.getByLabel("Enable single section plane", { exact: true }).check();
      await page.waitForTimeout(900);
      const empty = await read(page);
      record(vp.name, "empty-design-cut-is-harmless", empty.ids.length === 0 && empty.caps === 0 && errors.length === 0, `empty design, box and plane switched on: ${empty.ids.length} objects, ${empty.caps} cap surfaces, ${errors.length} page errors${errors.length ? ": " + errors.join(" | ").slice(0, 200) : ""}`);
      await page.getByLabel("Enable six-face section box", { exact: true }).uncheck();
      await page.getByLabel("Enable single section plane", { exact: true }).uncheck();

      // ---- the fixture, then a cut typed twice (duplicate)
      await restore(page);
      await openControls(page);
      await page.locator(CANVAS).scrollIntoViewIfNeeded();
      const uncut = await settled(page);
      await planeCut(page, 1.0);
      await page.locator(CANVAS).scrollIntoViewIfNeeded();
      const once = await settled(page);
      await planeInput(page).fill("1.0"); await planeInput(page).press("Enter");
      await page.getByLabel("Enable single section plane", { exact: true }).check();
      const twice = await settled(page);
      record(vp.name, "duplicate-cut-changes-nothing", once.hash === twice.hash && once.caps === twice.caps && once.caps > 0, `the same plane typed again and its checkbox ticked again: ${once.caps} then ${twice.caps} cap surfaces, canvas hash ${once.hash} then ${twice.hash}`);

      // ---- huge: a plane far above and far below the design, then one past the control's own limit
      const countsOf = (r) => `${r.counts.wall} wall, ${r.counts.slab} slab, ${r.counts.door} door pixels`;
      await planeInput(page).fill("1000000000"); await planeInput(page).press("Enter");
      const far = await settled(page);
      record(vp.name, "huge-plane-above-keeps-everything", far.ids.length === 6 && uncut.counts.wall > 10000 && ["wall", "slab", "door"].every((k) => Math.abs(far.counts[k] - uncut.counts[k]) <= 0.01 * uncut.counts[k]) && errors.length === 0, `plane at 1,000,000,000 m keeping the side below: ${far.ids.length} objects drawn, ${countsOf(far)} against ${countsOf(uncut)} uncut, ${far.caps} cap surfaces, ${errors.length} page errors`);
      await planeInput(page).fill("-1000000000"); await planeInput(page).press("Enter");
      const farBelow = await settled(page);
      record(vp.name, "huge-plane-below-removes-everything", farBelow.counts.wall === 0 && farBelow.counts.slab === 0 && farBelow.counts.door === 0 && errors.length === 0, `plane at -1,000,000,000 m keeping the side below: ${countsOf(farBelow)}, ${farBelow.caps} cap surfaces, ${errors.length} page errors`);
      const before = errors.length;
      await planeInput(page).fill("10000000000000"); await planeInput(page).press("Enter"); await page.waitForTimeout(900);
      const shown = await planeInput(page).inputValue(), after = await settled(page);
      const newErrors = errors.slice(before);
      evidence.observations.push({ viewport: vp.name, id: "plane-position-beyond-1e12", typed: "10000000000000", fieldShows: shown, pageErrors: newErrors.map((e) => e.slice(0, 240)), canvasAfter: countsOf(after), says: "a plane position past the model-section limit of 1e12 is typed into the Section plane position field" });
      console.log(`  obs  ${vp.name.split("-")[0]} plane-position-beyond-1e12: typed 1e13, the field shows "${shown}", ${newErrors.length} new page errors${newErrors.length ? ": " + newErrors[0].slice(0, 160) : ""}; canvas ${countsOf(after)}`);
      errors.length = 0; // the overflow above is reported as an observation, not carried into the later checks
      await planeInput(page).fill("1.0"); await planeInput(page).press("Enter"); await settled(page);

      // ---- reload: the cut and the design come back
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
      await page.waitForTimeout(2200);
      await openDesign(page);
      await page.locator(CANVAS).waitFor({ timeout: 60000 });
      await page.waitForFunction((sel) => Number(document.querySelector(sel)?.dataset.meshCount) > 5, CANVAS, { timeout: 60000 }).catch(() => {});
      await openControls(page);
      const planeOn = await page.getByLabel("Enable single section plane", { exact: true }).isChecked(), value = await planeInput(page).inputValue();
      const reloaded = await settled(page);
      record(vp.name, "reload-restores-design-and-cut", planeOn && Number(value) === 1 && reloaded.caps > 0 && reloaded.hash === once.hash, `after a page reload: plane ${planeOn ? "on" : "off"} at ${value} m, ${reloaded.caps} cap surfaces, canvas hash ${reloaded.hash} against ${once.hash} before`);
      record(vp.name, "no-browser-errors", errors.length === 0, errors.length ? errors.join(" | ").slice(0, 300) : "no page or console errors outside the deliberate 1e13 entry");
    } finally { await context.close(); }
  }
} catch (e) { failure = e; console.error(e); } finally { await browser.close(); }
evidence.result = !failure && checks.every((c) => c.pass) ? "PASS" : "FAIL"; evidence.finishedAt = new Date().toISOString();
if (failure) evidence.failure = String(failure.stack ?? failure).slice(0, 1200);
writeFileSync(join(packageDir, "evidence-self-walk.json"), JSON.stringify(evidence, null, 2) + "\n");
console.log(`R03 self-walk: ${evidence.result}; ${checks.filter((c) => c.pass).length}/${checks.length} checks pass`);
process.exit(evidence.result === "PASS" ? 0 : 1);
