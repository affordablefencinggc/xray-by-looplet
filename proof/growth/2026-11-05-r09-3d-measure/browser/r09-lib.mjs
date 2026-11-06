// Driving the page for the R-09 journey: restore a synthetic design through the real Restore control, show it with the Show my design button, then pick
// with real mouse clicks on the canvas. Reading the app is limited to what a person sees (the panel text, the status line) and what the canvas publishes
// (its data-design-measure state, the camera position); every EXPECTED value comes from r09-geometry.mjs, never from the app.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { boot, openDrawing, SYNTHETIC_SVG, scrollCanvasIntoView } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { showDesignWithButton } from "../../2026-10-25-r08-record-restore/browser/button-lib.mjs";
import * as G from "./r09-geometry.mjs";

export const CANVAS = "canvas[aria-label='Interactive source building model']";
export const fixturePath = (key) => join(import.meta.dirname, "..", "fixture", `r09-${key}.json`);

export async function loadDesign(browser, vp, baseUrl, key, errors) {
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  await openDrawing(page, "viewpoint-source.svg", "image/svg+xml", Buffer.from(SYNTHETIC_SVG), 3000);
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: /Restore/ }).click()]);
  await chooser.setFiles({ name: `r09-${key}.json`, mimeType: "application/json", buffer: readFileSync(fixturePath(key)) });
  await page.getByRole("button", { name: "Confirm design change" }).waitFor({ timeout: 20000 });
  await page.getByRole("button", { name: "Confirm design change" }).click();
  await page.waitForTimeout(2500);
  const header = await page.evaluate(() => document.body.innerText);
  await showDesignWithButton(page);
  await page.waitForTimeout(1200);
  await recordPointerUps(page);
  return { context, page, header };
}

/** Records the client position of every pointerup the page receives (read only), so the expected pick is computed from what the app was really sent. */
export async function recordPointerUps(page) {
  await page.evaluate(() => { window.__r09Up = null; if (!window.__r09Listening) { window.__r09Listening = true; document.addEventListener("pointerup", (e) => { window.__r09Up = [e.clientX, e.clientY, e.pointerType]; }, true); } });
}

/** Scrolls the canvas to the middle of the window and returns its box in client pixels. */
export async function canvasRect(page) {
  await scrollCanvasIntoView(page, CANVAS);
  return page.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; }, CANVAS);
}
export const cameraNow = (page) => page.evaluate((sel) => { const c = document.querySelector(sel); return { position: c.dataset.cameraPosition.split(",").map(Number), target: c.dataset.cameraTarget.split(",").map(Number) }; }, CANVAS);

/** True when a click at (x, y) would land on the canvas itself (no toolbar, button or panel over it). */
export const onCanvas = (page, x, y) => page.evaluate(({ x, y, sel }) => document.elementFromPoint(x, y) === document.querySelector(sel), { x, y, sel: CANVAS });

export const readState = (page) => page.evaluate((sel) => { const c = document.querySelector(sel); return c?.dataset.designMeasure ? JSON.parse(c.dataset.designMeasure) : null; }, CANVAS);
export const readStatus = async (page) => (await page.getByTestId("design-measure-status").innerText().catch(() => "")).replace(/\s+/g, " ").trim();
export const readPhase = (page) => page.getByTestId("design-measure").getAttribute("data-phase");

export async function startMeasure(page) {
  const start = page.getByTestId("design-measure-start");
  await start.scrollIntoViewIfNeeded(); await start.click(); await page.waitForTimeout(220);
}
/** Real click at a client position (rounded to a whole pixel, as a mouse gives it); returns what the page received. */
export async function clickAt(page, x, y) {
  const cx = Math.round(x), cy = Math.round(y);
  await page.mouse.click(cx, cy); await page.waitForTimeout(220);
  const up = await page.evaluate(() => window.__r09Up);
  return { x: cx, y: cy, received: up };
}

/** The report a person reads: both points, the components, the distance, the accuracy line. Null fields when the panel does not show them. */
export async function readReport(page) {
  const box = page.getByTestId("design-measure-result");
  if (!(await box.count())) return null;
  const text = (await box.innerText()).replace(/\s+/g, " ").trim();
  const num = (s) => Number(s);
  const points = [...text.matchAll(/Point ([AB]) \((corner|surface)\) \S+ X (-?[\d.]+) m \S+ Y (-?[\d.]+) m \S+ Z (-?[\d.]+) m/g)].map((m) => ({ label: m[1], kind: m[2], xyz: [num(m[3]), num(m[4]), num(m[5])] }));
  const comp = text.match(/dX (-?[\d.]+) m \S+ dY (-?[\d.]+) m \(vertical\) \S+ dZ (-?[\d.]+) m/);
  const distanceText = (await page.getByTestId("design-measure-distance").innerText().catch(() => "")).trim();
  const accuracy = text.match(/within ([\d.]+) mm/);
  return { text, points, components: comp ? [num(comp[1]), num(comp[2]), num(comp[3])] : null, distanceText, distance: /^-?[\d.]+ m$/.test(distanceText) ? num(distanceText.replace(" m", "")) : NaN, accuracyMm: accuracy ? num(accuracy[1]) : NaN, accuracyLine: (await page.getByTestId("design-measure-accuracy").innerText().catch(() => "")).replace(/\s+/g, " ").trim() };
}

/** The stated accuracy the design's own numbers imply: Float32 spacing at each axis' largest coordinate, plus 0.05 mm rounding at both ends (mm). */
export function independentBoundMm(maxAbs) {
  const ulp = (m) => 2 ** (Math.floor(Math.log2(m)) - 23);
  return 1000 * Math.hypot(ulp(maxAbs[0]), ulp(maxAbs[1]), ulp(maxAbs[2])) + 2 * 0.05 * Math.sqrt(3);
}
export const houseMaxAbs = () => { const b = G.houseBox(); return [0, 1, 2].map((a) => Math.max(Math.abs(b.min[a]), Math.abs(b.max[a]))); };
export const ringMaxAbs = (ring) => { const b = G.ringBox(ring); return [0, 1, 2].map((a) => Math.max(Math.abs(b.min[a]), Math.abs(b.max[a]))); };

/** The accuracy the report is specified to state: the bound on the distance plus half the 0.1 mm display step, rounded up to 0.01 mm (0.1 mm from 1 mm up). */
export function independentStatedMm(boundMm) {
  const exact = boundMm + 0.05, step = exact < 1 ? 0.01 : 0.1;
  return Math.ceil(exact / step - 1e-9) * step;
}
