// U-13 look-only pass (wk-b12, 2026-11-07): NOT acceptance evidence. The repository gates browser evidence on desktop 1280x800 and tablet 834x1112 only; the global
// multi-view rule asks for a phone look as well, and the owner's 941 to 1179 px remark needs one look at what it means. Plain headless viewports (the multi-view device
// frame cannot host this app headless), nothing is asserted except what is printed, nothing is written to the app beyond Load demonstration in a throwaway context.
//   node look-only.mjs <base url>
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { chromium } from "playwright";
import { bootPage, clean } from "../../2026-10-27-lifecycle-lib/lib.mjs";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir);
const baseUrl = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "http://127.0.0.1:8128/";
const squash = (t) => clean(t).replace(/\s+/g, " ").trim();
// 834x1112 and 1280x800 are the two gated sizes (covered by the journey): they are here only so the guide's geometry can be read next to the others.
const VIEWS = [{ name: "phone-390x844", width: 390, height: 844 }, { name: "look-941x800", width: 941, height: 800 }, { name: "look-1000x800", width: 1000, height: 800 }, { name: "look-1179x800", width: 1179, height: 800 }, { name: "gated-834x1112", width: 834, height: 1112 }, { name: "gated-1280x800", width: 1280, height: 800 }];
const result = { schema: "xray.u13.look-only/v1", baseUrl, startedAt: new Date().toISOString(), note: "look-only: not gated, not acceptance evidence", views: [] };
const browser = await chromium.launch({ headless: true });
try {
  for (const vp of VIEWS) {
    const errors = [];
    const { context, page } = await bootPage(browser, vp, baseUrl, errors);
    const view = { name: vp.name, viewport: { width: vp.width, height: vp.height }, screens: {} };
    const shoot = async (file) => { const path = join(packageDir, "runs-look", vp.name, file); mkdirSync(dirname(path), { recursive: true }); await page.screenshot({ path, fullPage: false }); return "runs-look/" + vp.name + "/" + file; };
    const overflowX = () => page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, overflowing: document.documentElement.scrollWidth > window.innerWidth + 1 }));
    // first-run Drawings screen: where do the card and the six steps sit?
    const geometry = await page.evaluate(() => {
      const box = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) }; };
      const steps = [...document.querySelectorAll('[aria-label="Getting started"] li')].map((li) => { const r = li.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom) }; });
      const central = document.querySelector(".workspace-central-content")?.getBoundingClientRect();
      return { openCard: box(".source-ingest"), guide: box('[aria-label="Getting started"]'), lastStep: steps.at(-1) ?? null, steps: steps.length, innerHeight: window.innerHeight, centralColumnWidth: central ? Math.round(central.width) : null };
    });
    view.screens.drawings = { file: await shoot("01-first-run-drawings.png"), geometry, ...(await overflowX()) };
    const sideBySide = geometry.openCard && geometry.guide ? geometry.guide.left >= geometry.openCard.right - 1 : null;
    view.sideBySide = sideBySide;
    view.allStepsAboveTheFold = geometry.lastStep ? geometry.lastStep.bottom <= geometry.innerHeight : null;
    await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Load demonstration", exact: true }).click(); await page.waitForTimeout(1800);
    view.screens.designAfterDemo = { file: await shoot("02-design-after-demo.png"), header: squash(await page.locator(".architect-header").first().innerText()).slice(0, 220), ...(await overflowX()) };
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(1000);
    view.screens.takeoff = { file: await shoot("03-takeoff-placeholder.png"), ...(await overflowX()) };
    view.browserErrors = errors;
    result.views.push(view);
    console.log(vp.name, JSON.stringify({ sideBySide: view.sideBySide, allStepsAboveTheFold: view.allStepsAboveTheFold, lastStepBottom: geometry.lastStep?.bottom, innerHeight: geometry.innerHeight, overflow: Object.values(view.screens).map((s) => s.overflowing) }));
    await context.close();
  }
  result.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, "look-only.json"), JSON.stringify(result, null, 2) + "\n");
} finally { await browser.close(); }
