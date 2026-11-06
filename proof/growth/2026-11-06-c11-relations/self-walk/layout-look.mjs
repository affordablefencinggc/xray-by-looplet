// C-11 wall relations, the layout look: the two evidence sizes of the repo (desktop 1280x800, tablet 834x1112) and, for the owner's global rule that any UI change is also looked at on a phone and a tablet, 390x844 and 820x1180.
// The multi-view-audit device frame cannot host this app in headless Chromium (it fails with "$_TSR is not defined"), so this is the page itself at plain viewports of those four sizes, the
// same synthetic design as the journey (the demonstration and four free walls, written to storage through the page's own fixture module). It is a LOOK: it measures where the new controls sit and takes captures;
// the one write it makes is Make relation (Wall B parallel to Wall A) on that disposable headless profile, so that the driven wall's note can be looked at.
//
//   node layout-look.mjs [http://127.0.0.1:8127/]      writes layout-look.json and the captures next to this file (self-walk/runs/<viewport>/)
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { plan, press, storedProject } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const here = import.meta.dirname;
const VIEWPORTS = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }, { name: "phone-390x844", width: 390, height: 844 }, { name: "tablet-820x1180", width: 820, height: 1180 }];
const inspector = (page) => page.locator("aside.arch-inspector", { has: page.locator(".kicker", { hasText: "PARAMETRIC INSPECTOR" }) });
const result = { schema: "xray.c11-relations-look.v1", baseUrl, startedAt: new Date().toISOString(), viewports: [] };
const browser = await chromium.launch({ headless: true });
for (const vp of VIEWPORTS) {
  const errors = [], { context, page } = await boot(browser, vp, baseUrl, errors), out = { name: vp.name, viewport: vp, measures: {}, captures: [] };
  mkdirSync(join(here, "runs", vp.name), { recursive: true });
  const shot = async (file, what) => { await page.waitForTimeout(300); await page.screenshot({ path: join(here, "runs", vp.name, file) }); out.captures.push({ file: `runs/${vp.name}/${file}`, what }); };
  // How far a control reaches to the right of the window, and whether the page scrolls sideways.
  const reach = (locator) => locator.evaluate((el) => { const r = el.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), window: innerWidth, pageScrollWidth: document.documentElement.scrollWidth }; });
  try {
    const jobId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
    await page.evaluate(async (id) => {
      const { relationDesign } = await import("/src/studio/architect/wallRelations.fixture.ts");
      localStorage.setItem("xray:architect:v1:" + encodeURIComponent(id), JSON.stringify(relationDesign(id)));
      localStorage.removeItem("xray:architect:history:v1:" + encodeURIComponent(id));
    }, jobId);
    await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1500);
    await plan(page).waitFor(); await page.waitForTimeout(800);
    const tree = inspector(page).locator("details.arch-design-tree");
    await tree.locator("summary").scrollIntoViewIfNeeded(); await tree.locator("summary").click(); await page.waitForTimeout(300);
    await press(page, tree.locator('button[data-id="relation-wall-b"]')); await page.waitForTimeout(400);
    const panel = inspector(page).getByTestId("parameters-panel");
    await panel.scrollIntoViewIfNeeded(); if (!(await panel.evaluate((el) => el.open))) { await panel.locator("summary").click(); await page.waitForTimeout(400); }
    const form = inspector(page).locator("form.arch-parameters-relation");
    await form.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
    out.measures.relationForm = await reach(form);
    out.measures.relationFormControls = await form.evaluate((el) => [...el.querySelectorAll("select, button, input")].map((c) => { const r = c.getBoundingClientRect(); return { tag: c.tagName.toLowerCase(), label: c.getAttribute("aria-label") ?? c.textContent.trim().slice(0, 30), right: Math.round(r.right), height: Math.round(r.height), window: innerWidth }; }));
    await shot("01-relation-form.png", "the Parameters panel open on Wall B with the Relate form (nothing pressed)");
    await form.getByLabel("Wall relation", { exact: true }).selectOption("joined");
    await form.getByLabel("Relation base wall", { exact: true }).selectOption("relation-wall-a");
    await form.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
    out.measures.relationFormJoined = await reach(form);
    await shot("02-relation-form-joined.png", "the same form with Joined to chosen: the two end choices are added");
    await form.getByLabel("Wall relation", { exact: true }).selectOption("parallel");
    await press(page, form.getByRole("button", { name: "Make relation", exact: true }));
    const driven = inspector(page).getByTestId("driven-wall");
    await driven.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
    out.measures.drivenSection = await reach(driven);
    out.measures.drivenButtons = await driven.evaluate((el) => [...el.querySelectorAll("button")].map((c) => { const r = c.getBoundingClientRect(); return { label: c.textContent.trim(), right: Math.round(r.right), height: Math.round(r.height), window: innerWidth }; }));
    out.measures.drivenText = (await driven.innerText()).replace(/\s+/g, " ").trim();
    await shot("03-driven-wall-note.png", "Wall B after Make relation (Parallel to Wall A): the note, Select Wall A and Remove constraint");
    const rows = inspector(page).getByTestId("constraint-row");
    await rows.first().scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
    out.measures.constraintRow = await reach(rows.first());
    out.measures.constraintRowText = (await rows.first().innerText()).replace(/\s+/g, " ").trim();
    await shot("04-constraints-list.png", "the Constraints list naming the relation in words, with its Remove button");
    const p = await storedProject(page);
    out.measures.stored = { constraints: p.constraints?.length, relation: p.constraints?.[0]?.relation };
    const over = [out.measures.relationForm, out.measures.relationFormJoined, out.measures.drivenSection, out.measures.constraintRow].filter((m) => m.right > m.window || m.pageScrollWidth > m.window);
    out.measures.anythingBeyondTheWindow = over.length;
    out.measures.controlsBeyondTheWindow = [...out.measures.relationFormControls, ...out.measures.drivenButtons].filter((c) => c.right > c.window).length;
    out.measures.smallestControlHeight = Math.min(...out.measures.relationFormControls.map((c) => c.height), ...out.measures.drivenButtons.map((c) => c.height));
  } catch (e) { out.error = clean(e.message).split("\n")[0].slice(0, 200); }
  out.browserErrors = errors.map(clean);
  result.viewports.push(out);
  console.log(`${vp.name}: ${out.error ? "ERROR " + out.error : `form right ${out.measures.relationForm?.right}/${vp.width}, note right ${out.measures.drivenSection?.right}/${vp.width}, page scroll width ${out.measures.drivenSection?.pageScrollWidth}, controls beyond the window ${out.measures.controlsBeyondTheWindow}, smallest control ${out.measures.smallestControlHeight}px, browser errors ${errors.length}`}`);
  await context.close();
}
await browser.close();
result.finishedAt = new Date().toISOString();
writeFileSync(join(here, "layout-look.json"), JSON.stringify(result, null, 2) + String.fromCharCode(10));
