// Shared by the two U-10 journeys (batch-fields.mjs and bulk-previews.mjs): the synthetic designs written to the browser's storage through the page's own modules, the Design workspace opened on them, and the
// readers of the preview card, the selection and the saved design. Real pointer and keyboard events from there. Headless Chromium, desktop 1280x800 and tablet 834x1112 (walk-lib.mjs).
import { plan, chooseTool, press, selectionText, storedProject, storedText } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

export const ARROW = String.fromCharCode(8594);
export const flat = (s) => String(s).replace(/\s+/g, " ").trim();
export const json = (v) => JSON.stringify(v);
export const sameSet = (a, b) => json([...a].sort()) === json([...b].sort());
export const byId = (list, id) => (list ?? []).find((e) => e.id === id);
export const withoutRevision = (text) => JSON.stringify(typeof text === "string" ? JSON.parse(text) : text, (key, value) => (key === "revision" ? undefined : value));
/** The design with every list named in `skip` taken out, as text, revision counters out: what an action must not have touched. */
export const others = (project, skip) => withoutRevision(Object.fromEntries(Object.entries(project).filter(([key]) => !skip.includes(key))));
/** Where two texts first differ, with some text round it (null when they are equal). */
export function firstDifference(a, b) { if (a === b) return null; let i = 0; while (i < a.length && a[i] === b[i]) i++; return { at: i, was: a.slice(Math.max(0, i - 60), i + 60), now: b.slice(Math.max(0, i - 60), i + 60), lengths: [a.length, b.length] }; }
/** Whether every record of a list is as it was but for one field (and its revision): what a batch edit of that field may change. */
export const differsOnlyBy = (before, after, key) => { const strip = (r) => { const c = { ...r }; delete c[key]; delete c.revision; return JSON.stringify(Object.fromEntries(Object.entries(c).sort(([x], [y]) => (x < y ? -1 : 1)))); }; return json((before ?? []).map(strip)) === json((after ?? []).map(strip)); };

/** The ids of the objects of one kind in the Design objects list that are pressed (selected). */
export const selectedIds = (page) => page.locator('.arch-design-tree button[aria-pressed="true"]').evaluateAll((buttons) => buttons.map((b) => b.getAttribute("data-id")));
export const previewOf = (page) => page.getByTestId("affected-items-preview");
export const previewIds = (page) => previewOf(page).locator("li").evaluateAll((items) => items.map((li) => li.getAttribute("data-id")));
export const previewRows = async (page) => (await previewOf(page).locator("li").allInnerTexts()).map(flat);
export const previewNotes = async (page) => (await previewOf(page).locator(".affected-preview-note").allInnerTexts()).map(flat);
export const previewRefusal = async (page) => ((await previewOf(page).locator(".affected-preview-refusal").count()) ? flat(await previewOf(page).locator(".affected-preview-refusal").innerText()) : null);
export const undoButton = (page) => page.getByRole("button", { name: /^Undo:/ });
export const undoLabel = async (page) => flat(await undoButton(page).innerText());

/**
 * The design written to the browser's storage from the page's own modules, then the Design workspace opened on it, in the drawing studio, fitted, with the Select tool.
 *   batch   the batch-fields fixture: the demonstration and one more of each kind a batch edit has a field for
 *   locked  the same with the layers Annotation (shown) and Frozen (locked, holding the first circle)
 *   blocks  the same with a block Marker (the two curves, attribute TAG) inserted twice
 */
export async function start(page, variant) {
  const jobId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
  await page.evaluate(async ({ id, variant }) => {
    const fixture = await import("/src/studio/architect/batchFields.fixture.ts"), { revise } = await import("/src/studio/architect/model.ts");
    let p = fixture.batchFieldsDesign(id);
    if (variant === "locked") {
      const layers = await import("/src/studio/architect/drawingLayers.ts");
      p = revise(p, layers.addLayer(p, "Annotation", () => "layer-annotation").draft);
      p = revise(p, layers.addLayer(p, "Frozen", () => "layer-frozen").draft);
      p = revise(p, layers.moveToLayer(p, [fixture.BATCH.circleA], "layer-frozen"));
      p = revise(p, layers.setLayerLocked(p, "layer-frozen", true));
    }
    if (variant === "blocks") {
      const blocks = await import("/src/studio/architect/blocks.ts"), ids = ["block-def-marker", "block-inst-1"];
      let n = 0;
      p = blocks.defineBlock(p, { name: "Marker", ids: [fixture.BATCH.arcA, fixture.BATCH.arcB], base: [21500, 4000], attributes: [{ tag: "TAG", defaultValue: "M1" }] }, () => ids[n++]).project;
      p = blocks.insertBlock(p, { definitionId: "block-def-marker", levelId: p.levels[0].id, at: [26000, 0], values: { TAG: "M2" } }, () => "block-inst-2").project;
    }
    localStorage.setItem("xray:architect:v1:" + encodeURIComponent(id), JSON.stringify(p));
    localStorage.removeItem("xray:architect:history:v1:" + encodeURIComponent(id));
  }, { id: jobId, variant });
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1000);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click(); await page.waitForTimeout(900);
  await plan(page).waitFor();
  await chooseTool(page, "Fit"); await chooseTool(page, "Select");
}

/** Select all of the kinds named (the first replaces the selection, the others are added with shift), as a person presses the buttons of "Select all of a kind". */
export async function selectKinds(page, patterns) {
  const d = page.locator("details.arch-select-kinds");
  await d.scrollIntoViewIfNeeded();
  if (!(await d.evaluate((el) => el.open))) { await d.locator("summary").click(); await page.waitForTimeout(300); }
  let first = true;
  for (const pattern of patterns) { await page.getByRole("button", { name: pattern }).click({ modifiers: first ? [] : ["Shift"] }); first = false; await page.waitForTimeout(350); }
}

/** Type a value into a batch field of the multi-selection panel and leave it with Enter: the preview of that batch is asked for. */
export async function setBatchField(page, label, value) {
  const box = page.getByLabel(label, { exact: true });
  await box.scrollIntoViewIfNeeded(); await box.click();
  await page.keyboard.press("Control+A"); await page.keyboard.type(String(value));
  await page.keyboard.press("Enter"); await page.waitForTimeout(500);
}

export { press, selectionText, storedProject, storedText };
