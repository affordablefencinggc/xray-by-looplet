// scratch probe (not proof): where does the main thread spend its time importing a 20 MiB SVG as the second drawing?
import { join } from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { svgFile, smallSvg } from "file:///C:/repos/xray-engine-w-assistant/proof/growth/2026-11-05-z09-rest-of-limits/browser/z09-rest-files.mjs";
const mib = Number(process.argv[2] ?? 20);
const base = "http://127.0.0.1:8126/";
const dir = join(import.meta.dirname, "files"); mkdirSync(dir, { recursive: true });
const small = join(dir, "small.svg"); writeFileSync(small, smallSvg());
const f = svgFile(join(dir, `n${mib}.svg`), mib * 1048576);
const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage(); page.setDefaultTimeout(120000);
await page.goto(base, { waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(1500);
const choose = async (path) => { const [c] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: /^(Open drawing|Add drawing)$/ }).first().click()]); await c.setFiles(path); };
await choose(small); await page.waitForFunction(async () => { const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState(); return s.job.documents.some(d => d.source !== "sample") && s.activePlanBinary !== null; }); await page.waitForTimeout(800);
const cdp = await ctx.newCDPSession(page);
await cdp.send("Debugger.enable");
await cdp.send("Profiler.enable"); await cdp.send("Profiler.setSamplingInterval", { interval: 2000 }); await cdp.send("Profiler.start");
const t0 = Date.now(); await choose(f.path);
for (let i = 0; i < 30; i++) {
  await new Promise(r => setTimeout(r, 2500));
  const frames = await new Promise((resolve) => { const to = setTimeout(() => resolve(null), 4000); cdp.once("Debugger.paused", (e) => { clearTimeout(to); resolve(e.callFrames.slice(0, 8).map(fr => `${fr.functionName || "(anon)"} ${fr.url.replace(/^.*\/src\//, "src/")}:${fr.location.lineNumber + 1}`)); }); cdp.send("Debugger.pause").catch(() => {}); });
  console.log("t=" + (Date.now() - t0) + " ms stack:", JSON.stringify(frames));
  await cdp.send("Debugger.resume").catch(() => {});
  if (i === 5) break;
}
const { profile } = await cdp.send("Profiler.stop");
const self = new Map(); const byId = new Map(profile.nodes.map(n => [n.id, n])); const dt = profile.timeDeltas; let i = 0;
for (const id of profile.samples) { const n = byId.get(id); const key = `${n.callFrame.functionName || "(anon)"} ${n.callFrame.url.replace(/^.*\/(src|node_modules)\//, "$1/")}:${n.callFrame.lineNumber + 1}`; self.set(key, (self.get(key) ?? 0) + (dt[i++] ?? 0)); }
console.log("top self time (ms):"); for (const [k, v] of [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log("  ", Math.round(v / 1000), k);
await browser.close(); rmSync(f.path, { force: true });
