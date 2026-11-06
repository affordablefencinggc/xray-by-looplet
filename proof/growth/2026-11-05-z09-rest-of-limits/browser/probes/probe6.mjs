// scratch probe (not proof): how long does a second drawing of N MiB take to import when one drawing is already stored?
import { join } from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { svgFile, dxfFile, smallSvg } from "file:///C:/repos/xray-engine-w-assistant/proof/growth/2026-11-05-z09-rest-of-limits/browser/z09-rest-files.mjs";
const kind = process.argv[2] ?? "svg", prior = process.argv[3] !== "noprior", sizes = (process.argv[4] ?? "5,10,20").split(",").map(Number);
const base = "http://127.0.0.1:8126/";
const dir = join(import.meta.dirname, "files"); mkdirSync(dir, { recursive: true });
const small = join(dir, "small.svg"); writeFileSync(small, smallSvg());
const browser = await chromium.launch({ headless: true });
for (const mib of sizes) {
  const f = (kind === "svg" ? svgFile : dxfFile)(join(dir, `n${mib}.${kind}`), mib * 1048576);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage(); page.setDefaultTimeout(120000);
  await page.goto(base, { waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(1500);
  const choose = async (path) => { const [c] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: /^(Open drawing|Add drawing)$/ }).first().click()]); await c.setFiles(path); };
  const docs = () => page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().job.documents.filter(d => d.source !== "sample").length; });
  if (prior) { await choose(small); await page.waitForFunction(async () => { const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState(); return s.job.documents.some(d => d.source !== "sample") && s.activePlanBinary !== null; }); await page.waitForTimeout(800); }
  const want = prior ? 2 : 1, t0 = Date.now(); await choose(f.path);
  let n = -1, outcome = "timeout";
  for (let i = 0; i < 100; i++) { await new Promise(r => setTimeout(r, 500)); n = await Promise.race([docs(), new Promise(r => setTimeout(() => r("blocked"), 25000))]).catch(() => "ERR"); if (n === want) { outcome = "done"; break; } if (Date.now() - t0 > 100000) break; }
  console.log(`${kind} ${mib} MiB prior=${prior}: ${outcome} after ${Math.round((Date.now() - t0))} ms (docs=${n})`);
  await ctx.close().catch(() => {}); rmSync(f.path, { force: true });
}
await browser.close();
