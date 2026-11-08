// N-01 analysis (2026-11-08), probe 6: how big is the text of the fitted single-line diagram on screen?
// The diagram is drawn on an 1100 unit wide canvas (label text 12 units, detail text 10, notes 11) and "fitted to this panel width" (data-electrical-diagram-fit-note). This probe
// opens the electrical worksheet with a small synthetic design, presses Calculate electrical draft, and measures the drawn SVG element and its text in CSS pixels at desktop 1280x800,
// tablet 834x1112 and a phone look 390x844 (headless Chromium, the page's own CSS). The scale is the drawn width divided by the 1100 unit canvas.
//
//   run from the repository root:  node proof/growth/2026-11-08-n01-analysis/probe/diagram-scale.mjs http://127.0.0.1:8127/      writes diagram-scale.out.txt next to this file
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createEmptyElectricalForm, electricalFormSchema } from "../../../../src/studio/industries/electrical/electricalForm.ts";

const here = dirname(fileURLToPath(import.meta.url));
const baseUrl = process.argv.find((arg) => arg.startsWith("http")) ?? "http://127.0.0.1:8127/";
const viewports = [
  { name: "desktop 1280x800", width: 1280, height: 800 },
  { name: "tablet 834x1112", width: 834, height: 1112 },
  { name: "phone look 390x844", width: 390, height: 844 },
];
const op = (value) => ({ value, sourceReference: "SYNTHETIC probe figure" });
const blank = () => ({ value: "", sourceReference: "" });
function seedForm() {
  const f = createEmptyElectricalForm();
  f.boards = [{ boardId: "DB-1", totalWays: "12", sourceReference: "SYNTHETIC board note", phaseBalanceThreshold: blank(), feedType: "not stated", feedFromBoardId: "", feedDiversityFactor: blank(), incomingSubmainDropV: blank() }];
  f.loads = [{ circuitId: "C1", boardId: "DB-1", phase: "L1", connectedKw: op("2"), diversityFactor: blank() }];
  f.identityCircuits = [{ circuitId: "C1", boardId: "DB-1", description: "Synthetic lights", sourceReference: "SYNTHETIC register row" }];
  return electricalFormSchema.parse(f);
}
async function click(locator) { await locator.scrollIntoViewIfNeeded(); await locator.click(); }
async function openElectrical(page) {
  await click(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
  const workbench = page.locator(".industry-workbench");
  await workbench.waitFor();
  if (!(await workbench.evaluate((element) => element.hasAttribute("open")))) await click(workbench.locator(":scope > summary"));
  await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("electrical");
  const form = page.locator('form[data-electrical-worksheet="true"]');
  await form.waitFor();
  return form;
}

const lines = [];
const say = (t = "") => { lines.push(t); console.log(t); };
say("N-01 probe 6: the on-screen size of the fitted single-line diagram (CSS pixels, headless Chromium, the page's own CSS)");
say("canvas 1100 units; label text 12 units, detail text 10, notes 11; scale = drawn width / 1100");
const browser = await chromium.launch({ headless: true });
for (const viewport of viewports) {
  const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60000 });
  let form = await openElectrical(page);
  await click(form.getByRole("button", { name: "Add listed circuit", exact: true }));
  await page.waitForFunction(() => document.querySelector('[data-draft-industry="electrical"]')?.getAttribute("data-draft-save") === "saved");
  await page.evaluate((formJson) => {
    const key = Object.keys(localStorage).find((candidate) => candidate.startsWith("xray.industry-drafts.v1:"));
    const library = JSON.parse(localStorage.getItem(key));
    library.drafts.electrical.form = JSON.parse(formJson);
    localStorage.setItem(key, JSON.stringify(library));
  }, JSON.stringify(seedForm()));
  await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60000 });
  form = await openElectrical(page);
  await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));
  await form.locator("[data-electrical-single-line] svg").waitFor();
  const m = await page.evaluate(() => {
    const svg = document.querySelector("[data-electrical-single-line] svg");
    const rect = svg.getBoundingClientRect();
    const holder = svg.parentElement;
    const scale = rect.width / 1100;
    return {
      drawnWidth: rect.width, viewBoxWidth: svg.viewBox.baseVal.width, scale,
      labelPx: 12 * scale, detailPx: 10 * scale, notePx: 11 * scale,
      holderClientWidth: holder.clientWidth, holderScrollWidth: holder.scrollWidth, holderOverflowX: getComputedStyle(holder).overflowX,
      pageScrollsSideways: document.documentElement.scrollWidth > innerWidth,
    };
  });
  say();
  say(`${viewport.name}: drawn ${m.drawnWidth.toFixed(0)} px wide of ${m.viewBoxWidth} units -> scale ${m.scale.toFixed(3)}; label text ${m.labelPx.toFixed(1)} px, detail text ${m.detailPx.toFixed(1)} px, notes ${m.notePx.toFixed(1)} px; holder ${m.holderClientWidth} px wide, scrolls sideways: ${m.holderScrollWidth > m.holderClientWidth + 1 ? "yes" : "no"} (overflow-x ${m.holderOverflowX}); page scrolls sideways: ${m.pageScrollsSideways ? "yes" : "no"}`);
  await context.close();
}
await browser.close();
writeFileSync(join(here, "diagram-scale.out.txt"), lines.join("\n").replace(/[^\x00-\x7e\n]/g, "?") + "\n", "ascii");
