// Shared helpers of the editor-wave journeys (C-06 layers, C-05 coordinate systems, C-01 and C-02 polylines and splines): the plan by real pointer events, the saved design, the panels, downloads.
// Headless Chromium, desktop 1280x800 and tablet 834x1112 (walk-lib.mjs). Nothing here reads the app's own code: the page is driven and read the way a person would, and the saved design is read from storage.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

export const plan = (page) => page.locator("svg.architect-plan");
export const toolbar = (page) => page.locator('[aria-label="Architectural drawing tools"]');
export const statusBar = (page) => page.locator(".arch-status");
const near = (a, b, tolerance) => Math.abs(a - b) <= tolerance;
export { near };

/** The saved design of the project in this browser. */
export const storedProject = (page) => page.evaluate(() => { const k = Object.keys(localStorage).find((x) => /^xray:architect:v1:[^:]+$/.test(x)); return k ? JSON.parse(localStorage.getItem(k)) : null; });
/** The saved design as text, for byte comparisons. */
export const storedText = (page) => page.evaluate(() => { const k = Object.keys(localStorage).find((x) => /^xray:architect:v1:[^:]+$/.test(x)); return k ? localStorage.getItem(k) : null; });

/** A point of the design (millimetres) as a point of the page, with the plan scrolled so the point is clear of the sticky bars above and below it. */
export async function toClient(page, pt) {
  const svg = plan(page), at = () => svg.evaluate((el, [x, y]) => { const p = new DOMPoint(x, y).matrixTransform(el.getScreenCTM()); return { x: p.x, y: p.y, h: innerHeight, w: innerWidth }; }, pt);
  await svg.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(150);
  for (let i = 0; i < 6; i++) {
    const c = await at();
    if (c.y > 185 && c.y < c.h - 75 && c.x > 4 && c.x < c.w - 4) return { x: c.x, y: c.y };
    await page.mouse.move(c.w * 0.4, c.h * 0.5); await page.mouse.wheel(0, c.y - c.h / 2); await page.waitForTimeout(300);
  }
  const c = await at();
  return { x: c.x, y: c.y };
}
/** A real click on the plan at a point of the design. */
export async function clickPlan(page, pt, { shift = false } = {}) {
  const c = await toClient(page, pt);
  if (shift) await page.keyboard.down("Shift");
  await page.mouse.move(c.x, c.y); await page.mouse.down(); await page.mouse.up();
  if (shift) await page.keyboard.up("Shift");
  await page.waitForTimeout(350);
}
export async function movePlan(page, pt) { const c = await toClient(page, pt); await page.mouse.move(c.x, c.y); await page.waitForTimeout(350); }
/** A real window or crossing drag on the plan between two points of the design. */
export async function dragPlan(page, a, b) {
  const from = await toClient(page, a), to = await toClient(page, b);
  await page.mouse.move(from.x, from.y); await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 6 }); await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up(); await page.waitForTimeout(400);
}
/** The distinct design ids the plan draws a mark for. */
export const drawnIds = (page) => plan(page).evaluate((svg) => [...new Set([...svg.querySelectorAll("[data-entity-id]")].map((e) => e.getAttribute("data-entity-id")))]);
export const marksOf = (page, id) => plan(page).locator(`[data-entity-id="${id}"]`).count();
export const selectionText = async (page) => { const l = page.getByTestId("selection-status"); return (await l.count()) ? (await l.innerText()).replace(/\s+/g, " ").trim() : ""; };
export const alerts = async (page) => (await page.locator("[role=alert]").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim()).filter(Boolean).join(" | ");
export const statuses = async (page) => (await page.locator("[role=status]").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim()).filter(Boolean).join(" | ");

/** Open one of the workspace's details panels (it stays open once it is). */
export async function openPanel(page, testId) {
  const panel = page.getByTestId(testId), summary = panel.locator("summary").first();
  await summary.scrollIntoViewIfNeeded();
  if (!(await panel.evaluate((el) => el.open))) { await summary.click(); await page.waitForTimeout(400); }
  return panel;
}
export async function chooseTool(page, name) { await toolbar(page).getByRole("button", { name, exact: true }).click(); await page.waitForTimeout(250); }
/** Press the button of a toolbar-less control that sits in the sticky bottom bars without being covered: scroll it to the middle first. */
export async function press(page, locator) { await locator.scrollIntoViewIfNeeded(); await locator.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(150); await locator.click(); await page.waitForTimeout(500); }
export async function typeInto(page, locator, text) {
  await locator.scrollIntoViewIfNeeded(); await locator.click();
  await page.keyboard.press("Control+A"); await page.keyboard.press("Delete");
  if (text) await page.keyboard.type(text, { delay: 12 });
}
/** The text of a file the page offers for download when a button is pressed. */
export async function downloadOf(page, locator, ms = 40000) {
  const [d] = await Promise.all([page.waitForEvent("download", { timeout: ms }), press(page, locator)]);
  return { text: readFileSync(await d.path(), "utf8"), name: d.suggestedFilename(), path: await d.path() };
}
/** Import a DXF text through the CAD exchange panel's file input, review the preview and confirm. */
export async function importDxf(page, file, { confirm = true } = {}) {
  // The exchange footer has a second file button since the GeoJSON import: take the DXF one by its text.
  await page.locator(".arch-file-button", { hasText: "Import DXF" }).locator('input[type="file"]').setInputFiles(file);
  await page.waitForTimeout(1500);
  const dialog = page.getByRole("button", { name: confirm ? "Confirm design change" : "Cancel change" });
  await dialog.click(); await page.waitForTimeout(1500);
}

/** The entities of a DXF text: their type, layer and every group value, in order. */
export function dxfEntities(dxf) {
  const rows = dxf.split("\n"), start = rows.findIndex((row, i) => row === "ENTITIES" && rows[i - 1] === "2"), out = [];
  for (let i = start + 1; i + 1 < rows.length; i += 2) {
    if (rows[i] === "0" && rows[i + 1] === "ENDSEC") break;
    if (rows[i] === "0") out.push({ type: rows[i + 1], layer: "", groups: new Map() });
    else {
      const e = out.at(-1);
      if (rows[i] === "8") e.layer = rows[i + 1];
      e.groups.set(rows[i], [...(e.groups.get(rows[i]) ?? []), rows[i + 1]]);
    }
  }
  return out;
}
/** The layer table of a DXF text: name, flags (group 70) and colour (group 62). */
export const dxfLayerTable = (dxf) => [...dxf.matchAll(/\n0\nLAYER\n100\nAcDbSymbolTableRecord\n100\nAcDbLayerTableRecord\n2\n([^\n]*)\n70\n(\d+)\n62\n(-?\d+)\n/g)].map((m) => ({ name: m[1], flags: Number(m[2]), colour: Number(m[3]) }));
export function countBy(list, key) { const out = {}; for (const x of list) out[key(x)] = (out[key(x)] ?? 0) + 1; return out; }

/** A recorder for named checks: each is run, its outcome kept for the evidence file, and a failure is thrown at the end of the scenario so every check of a red run is listed. */
export function checker(evidence, run) {
  const results = [];
  const check = (name, condition, detail) => { const ok = Boolean(condition); results.push({ name, ok, ...(detail === undefined ? {} : { detail }) }); if (!ok) console.log(`  FAIL ${name}${detail === undefined ? "" : ": " + JSON.stringify(detail)}`); };
  const finish = () => { run.checks = results; for (const r of results) evidence.checks.push({ run: run.name, ...r }); const failed = results.filter((r) => !r.ok); return { total: results.length, failed }; };
  return { check, finish, results };
}
export { assert };
