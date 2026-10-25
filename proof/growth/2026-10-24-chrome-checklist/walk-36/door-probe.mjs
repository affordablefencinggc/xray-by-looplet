// Re-walk 36 follow-up: (1) a refused start outside the slab at a point the tablet picker plan contains (7.5 m, 6.35 m, south of the building);
// (2) the internal door D02 approached from the workshop side (walking west): the prompt asks to step back; step back in 0.1 s holds of S, read the prompt
// after each, press E as soon as it no longer asks to step back, then walk through; (3) the same door from the studio side (walking east) for comparison.
// Headless Chromium only, both sizes, the demonstration design, canvas telemetry read only. Usage: node door-probe.mjs <baseUrl> <outDir>
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { openDesignWorkspace } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const [baseUrl = "http://127.0.0.1:8121/", outDir = "."] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const DW = 'canvas[aria-label="Live architectural 3D model"]';
const report = { baseUrl, startedAt: new Date().toISOString(), runs: [] };
const browser = await chromium.launch({ headless: true });
try {
  for (const vp of [{ name: "desktop", width: 1280, height: 800 }, { name: "tablet", width: 834, height: 1112 }]) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 }); const page = await context.newPage(); page.setDefaultTimeout(45000);
    const out = { viewport: vp.name, errors: [] }; report.runs.push(out);
    page.on("pageerror", (e) => out.errors.push(e.message.slice(0, 200)));
    try {
      await page.goto(baseUrl, { waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2000);
      await openDesignWorkspace(page); const canvas = page.locator(DW).first();
      const nav = () => canvas.evaluate((c) => ({ nav: c.dataset.navigation, blocked: c.dataset.navigationBlocked, feet: c.dataset.walkFeet ? c.dataset.walkFeet.split(",").map(Number) : null, doorOpen: c.dataset.walkDoorOpen ?? null }));
      const settled = () => page.waitForFunction((s) => { const c = document.querySelector(s); return c && c.dataset.navigationTransition === "idle"; }, DW, { timeout: 15000 }).then(() => page.waitForTimeout(300)).catch(() => {});
      const prompt = async () => (await page.getByLabel("Nearby door").innerText().catch(() => "")).replace(/\s+/g, " ").trim();
      const openPicker = async () => { await page.getByRole("button", { name: "Walk-through", exact: true }).click(); const p = page.locator('svg[aria-label="Choose walking start on floor plan"]').first(); await p.waitFor(); return p; };
      const place = async (p, w) => { const s = await p.evaluate((svg, w) => { const q = new DOMPoint(w[0], w[1]).matrixTransform(svg.getScreenCTM()); return { x: q.x, y: q.y }; }, w); await page.mouse.click(s.x, s.y); await page.waitForTimeout(300); };
      const enter = async (p, turns, key) => { await p.focus(); for (let i = 0; i < turns; i++) await page.keyboard.press(key); await page.keyboard.press("Enter"); await page.waitForTimeout(400); await settled(); };
      // (1) refusal south of the building.
      { const p = await openPicker(); await place(p, [7500, 6350]); const startText = (await page.getByRole("dialog").innerText()).match(/Start: [^\n]+/)?.[0] ?? null; await enter(p, 0, "ArrowLeft"); await page.waitForTimeout(1200);
        out.refusalSouth = await page.evaluate(() => { const el = [...document.querySelectorAll('[role="alert"]')].find((e) => /landing/i.test(e.textContent)); const lg = document.querySelector(".architect-lifecycle-legend"); if (!el) return null; const r = el.getBoundingClientRect(), l = lg?.getBoundingClientRect();
          return { text: el.textContent.trim(), rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], onScreen: r.top >= 0 && r.bottom <= innerHeight, overlapLegendPx2: l ? Math.round(Math.max(0, Math.min(r.right, l.right) - Math.max(r.left, l.left)) * Math.max(0, Math.min(r.bottom, l.bottom) - Math.max(r.top, l.top))) : 0 }; });
        out.refusalSouth = { ...(out.refusalSouth ?? { text: null }), startPlacedAt: startText, nav: (await nav()).nav };
        await page.screenshot({ path: join(outDir, `door-probe-refusal-south-${vp.name}.png`) }); await page.keyboard.press("Escape").catch(() => {}); await page.waitForTimeout(600); }
      // (2) the door from the workshop side, stepping back a little at a time.
      for (const [side, start, key] of [["workshop side, walking west", [7500, 3000], "ArrowLeft"], ["studio side, walking east", [4500, 3000], "ArrowRight"]]) {
        const p = await openPicker(); await place(p, start); await enter(p, 6, key);
        await canvas.focus(); await page.keyboard.down("KeyW"); for (let i = 0; i < 60; i++) { await page.waitForTimeout(60); if ((await nav()).blocked === "true" && i > 10) break; } await page.keyboard.up("KeyW"); await page.waitForTimeout(400);
        const res = { side, blockedAt: (await nav()).feet, promptAtDoor: await prompt(), steps: [] };
        let p2 = res.promptAtDoor;
        for (let i = 0; i < 25 && /Step back/i.test(p2); i++) { await canvas.focus(); await page.keyboard.down("KeyS"); await page.waitForTimeout(100); await page.keyboard.up("KeyS"); await page.waitForTimeout(250); p2 = await prompt(); res.steps.push({ x: Math.round((await nav()).feet[0] * 1000) / 1000, prompt: p2.slice(0, 60) }); }
        await canvas.focus(); await page.keyboard.press("KeyE"); await page.waitForTimeout(1800);
        res.doorOpenAfterE = (await nav()).doorOpen; res.promptAfterE = await prompt();
        await page.screenshot({ path: join(outDir, `door-probe-${side.startsWith("workshop") ? "workshop" : "studio"}-after-e-${vp.name}.png`) });
        await canvas.focus(); await page.keyboard.down("KeyW"); await page.waitForTimeout(2600); await page.keyboard.up("KeyW"); await page.waitForTimeout(500);
        res.feetAfterWalk = (await nav()).feet; out[side] = res;
        await page.keyboard.press("Escape"); await page.waitForTimeout(1300);
      }
    } catch (e) { out.error = e.message.slice(0, 300); }
    console.log(vp.name, out.error ? "ERROR " + out.error : "ok");
    await context.close();
  }
} finally { writeFileSync(join(outDir, "door-probe.json"), JSON.stringify(report, null, 2) + "\n"); await browser.close(); }
