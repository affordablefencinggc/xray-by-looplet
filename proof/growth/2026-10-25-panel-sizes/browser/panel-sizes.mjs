// Read-only survey: how much of the window does the working surface get on each main screen? Nothing is changed and nothing is asserted;
// the numbers are the evidence. Desktop 1280x800 and tablet 834x1112, a synthetic plan with a printed scale, real clicks to reach each screen.
// For each screen: the window, the scrolling area, everything above the working surface (headers, bars), the working surface itself
// (the largest plan image, 3D canvas, or SVG/canvas drawing area inside the scrolling area) and what share of the window it gets.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv.find(a => a.startsWith("http")) ?? "http://127.0.0.1:8080/";
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const pdf = readFileSync(join(repoRoot, "proof", "growth", "2026-10-25-plan-trace-always-ask", "fixture", "Synthetic-Printed-Scale-Plan.pdf"));
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const evidence = { schema: "xray.panel-sizes/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version, commit: git(["rev-parse", "HEAD"]), screens: [] };

const measure = () => page => page.evaluate(() => {
  const win = { w: innerWidth, h: innerHeight };
  const vis = el => { const b = el.getBoundingClientRect(); return b.width > 40 && b.height > 40 && b.bottom > 0 && b.top < innerHeight && getComputedStyle(el).visibility !== "hidden" && !el.closest("[hidden],[aria-hidden=true]"); };
  const candidates = [...document.querySelectorAll("canvas, img.document-source-page, .measure-document-preview, svg.plan-svg, .source-model-viewer, .live-wireframe canvas")].filter(vis)
    .map(el => { const b = el.getBoundingClientRect(); const vb = { top: Math.max(0, b.top), bottom: Math.min(innerHeight, b.bottom), left: Math.max(0, b.left), right: Math.min(innerWidth, b.right) }; return { tag: el.tagName.toLowerCase() + (el.className && typeof el.className === "string" ? "." + el.className.split(" ")[0] : ""), top: Math.round(b.top), left: Math.round(b.left), w: Math.round(b.width), h: Math.round(b.height), visibleArea: Math.max(0, (vb.bottom - vb.top) * (vb.right - vb.left)) }; })
    .sort((a, b) => b.visibleArea - a.visibleArea);
  const best = candidates[0] ?? null;
  const scroller = document.querySelector(".workspace-central-content");
  const sb = scroller ? scroller.getBoundingClientRect() : null;
  return { window: win, scroller: sb ? { top: Math.round(sb.top), bottom: Math.round(sb.bottom), h: Math.round(sb.height) } : null,
    surface: best ? { ...best, shareOfWindowPct: Math.round((best.visibleArea / (win.w * win.h)) * 100) } : null, others: candidates.slice(1, 4) };
});

const browser = await chromium.launch({ headless: true });
try {
  for (const vp of viewports) {
    const dir = join(packageDir, "runs", vp.name); mkdirSync(dir, { recursive: true });
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(); page.setDefaultTimeout(45_000);
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 }); await page.waitForTimeout(2000);
    const [c] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await c.setFiles({ name: "Synthetic-Printed-Scale-Plan.pdf", mimeType: "application/pdf", buffer: pdf });
    await page.waitForTimeout(3500);
    const visit = async (label, tab, after) => {
      try {
        await page.getByRole("button", { name: tab, exact: true }).first().click(); await page.waitForTimeout(1800);
        if (after) await after();
        await page.waitForTimeout(1200);
        const m = await measure()(page);
        const file = `${label.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.png`;
        await page.screenshot({ path: join(dir, file) });
        evidence.screens.push({ viewport: vp.name, screen: label, file: `runs/${vp.name}/${file}`, ...m });
      } catch (e) { evidence.screens.push({ viewport: vp.name, screen: label, error: String(e.message).slice(0, 200) }); }
    };
    await visit("Drawings > Sheets & files", "Drawings");
    await visit("Takeoff (measure)", "Takeoff");
    await visit("Design (sketch & redesign)", "Design");
    await visit("Visualise > 3D viewer", "Visualise", async () => { await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {}); await page.waitForTimeout(6000); });
    await visit("Estimate (costs & pricing)", "Estimate");
    await context.close();
  }
} finally {
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, "panel-sizes.json"), JSON.stringify(evidence, null, 2) + "\n");
  await browser.close();
}
for (const s of evidence.screens) console.log(s.viewport.padEnd(18), s.screen.padEnd(30), s.error ? "ERROR " + s.error : `surface ${s.surface ? s.surface.tag + " " + s.surface.w + "x" + s.surface.h + " at y" + s.surface.top + " = " + s.surface.shareOfWindowPct + "% of window" : "none found"}; scroller h ${s.scroller?.h}`);
