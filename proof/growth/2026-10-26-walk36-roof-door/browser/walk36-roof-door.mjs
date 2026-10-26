// Walk 36 items 2 and 3, in the Design workspace's 3D view (the demonstration design: Courtyard studio, supported slab x 0-9 m, z 0-6 m, Ground FFL 0.000).
//   Item 2: a walk start on Level 1 that only the Ground roof refuses (the roof passes through Level 1) says "Hide the roof to start on this level",
//           and hiding the roof, as it says, lets the same start walk at 3.000 m.
//   Item 3: a door opened from the workshop side can still be closed from beside the leaf that swung away: the prompt shows 1.8 m from the doorway wall
//           (beyond the 1.5 m reach of the closed doorway, within 1.5 m of the open leaf) and is gone again 2.5 m from the doorway wall.
// Real clicks, held keys and the keyboard at desktop 1280x800 and tablet 834x1112; the controller's own telemetry on the canvas is read.
//   node walk36-roof-door.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, scrollCanvasIntoView, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8084/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `walk36-roof-door-red${tag ? "-" + tag : ""}.json` : "walk36-roof-door.json");
const evidence = makeEvidence({ schema: "xray.walk36.roof-door/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/WalkDoors.ts", "src/studio/architect/walkLevels.ts", "src/studio/architect/Architect3D.tsx"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const round = (n, d = 3) => Math.round(n * 10 ** d) / 10 ** d;

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "demonstration design (Design workspace)", steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    try {
      const sel = await openDesignWorkspace(page);
      const canvas = page.locator(sel).first();
      await scrollCanvasIntoView(page, sel);
      const tele = () => canvas.evaluate((c) => ({ nav: c.dataset.navigation, feet: c.dataset.walkFeet ? c.dataset.walkFeet.split(",").map(Number) : null, door: c.dataset.walkDoor, doorOpen: c.dataset.walkDoorOpen, doorBusy: c.dataset.walkDoorBusy }));
      const settled = async () => { await page.waitForFunction((s) => { const c = document.querySelector(s); return c && c.dataset.navigationTransition === "idle"; }, sel, { timeout: 15000 }); await page.waitForTimeout(300); };
      const openPicker = async () => { await page.getByRole("button", { name: "Walk-through", exact: true }).click(); const p = page.locator('svg[aria-label="Choose walking start on floor plan"]').first(); await p.waitFor(); return p; };
      const place = async (p, world) => { const s = await p.evaluate((svg, w) => { const q = new DOMPoint(w[0], w[1]).matrixTransform(svg.getScreenCTM()); return { x: q.x, y: q.y }; }, world); await page.mouse.click(s.x, s.y); await page.waitForTimeout(300); };
      const enterWalk = async (p, { turns = 0, key = "ArrowRight" } = {}) => { await p.focus(); for (let i = 0; i < turns; i++) await page.keyboard.press(key); await page.keyboard.press("Enter"); };
      const alerts = async () => clean((await page.locator('[role="alert"]').allInnerTexts()).join(" | ").replace(/\s+/g, " "));
      const hold = async (code, ms) => { await canvas.focus(); await page.keyboard.down(code); await page.waitForTimeout(ms); await page.keyboard.up(code); await page.waitForTimeout(350); };
      const leaveWalk = async () => { await page.keyboard.press("Escape"); await page.waitForTimeout(1500); };
      const prompt = async () => clean(await page.getByLabel("Nearby door").innerText().catch(() => "")).replace(/\s+/g, " ");

      // ---- Item 3 first, on the Ground floor: the workshop side of the doorway wall D02 (x 6.000) ----
      { const p = await openPicker(); await place(p, [7400, 3000]); await enterWalk(p, { turns: 6, key: "ArrowLeft" }); await settled();
        const w0 = await tele();
        note("the-walk-starts-in-the-workshop-facing-the-doorway", `feet ${w0.feet.map((n) => round(n, 2)).join(", ")}; ${round(w0.feet[0] - 6, 2)} m from the doorway wall`, w0.nav === "walk" && Math.abs(w0.feet[0] - 7.4) < 0.1);
        const closedPrompt = await prompt();
        note("the-closed-door-offers-open-door-1-4-m-away", `prompt: ${closedPrompt.slice(0, 80)}; door ${w0.door}`, /Open door/.test(closedPrompt));
        await canvas.focus(); await page.keyboard.press("KeyE");
        await page.waitForFunction((s) => { const c = document.querySelector(s); return c && c.dataset.walkDoorOpen === "true" && c.dataset.walkDoorBusy === "false"; }, sel, { timeout: 8000 });
        note("e-opens-the-door", `data-walk-door-open ${(await tele()).doorOpen}`, true);
        // Back away from the doorway wall until the feet are 1.8 m from it: beyond the 1.5 m reach of the doorway, about 0.9 m from the leaf's free end.
        let t = await tele();
        for (let i = 0; i < 12 && t.feet[0] < 7.78; i++) { await hold("KeyS", 260); t = await tele(); }
        note("the-feet-are-1-8-m-from-the-doorway-wall", `feet x ${round(t.feet[0], 2)}: ${round(t.feet[0] - 6, 2)} m from the wall`, t.feet[0] >= 7.78 && t.feet[0] <= 7.95);
        const near = await prompt();
        note("the-open-door-still-offers-close-door-from-beside-its-leaf", `prompt at ${round(t.feet[0] - 6, 2)} m: ${near.slice(0, 80)}; door ${t.door}`, /Close door/.test(near) && !!t.door);
        // The prompt must not sit on the 3D view buttons (it did at tablet width: it covered Walk-through, PNG and Capture mouse).
        const covered = await page.evaluate(() => {
          const prompt = document.querySelector(".walk-door-prompt")?.getBoundingClientRect();
          const bar = [...document.querySelectorAll(".architect-3d button")].filter((b) => /^(Orbit|Fly|Walk-through|PNG|Capture mouse)$/.test(b.textContent.trim()));
          return { prompt: prompt && [Math.round(prompt.left), Math.round(prompt.top), Math.round(prompt.right), Math.round(prompt.bottom)], covered: bar.filter((b) => { const r = b.getBoundingClientRect(); return prompt && r.right > prompt.left && r.left < prompt.right && r.bottom > prompt.top && r.top < prompt.bottom; }).map((b) => b.textContent.trim()), buttons: bar.length };
        });
        note("the-door-prompt-does-not-cover-the-3d-view-buttons", `prompt box ${covered.prompt?.join(",")}; buttons covered: ${covered.covered.join(", ") || "none"} of ${covered.buttons}`, covered.buttons >= 4 && covered.covered.length === 0);
        await shot(page, vp.name, "01-close-door-prompt-beside-the-open-leaf.png", "The door D02 is open and the feet are 1.8 m from the doorway wall: the prompt still offers Close door");
        for (let i = 0; i < 14 && t.feet[0] < 8.5; i++) { await hold("KeyS", 260); t = await tele(); }
        const far = await prompt();
        note("2-5-m-from-the-doorway-wall-the-prompt-is-gone-again", `feet x ${round(t.feet[0], 2)} (${round(t.feet[0] - 6, 2)} m from the wall); prompt: ${far || "none"}`, t.feet[0] >= 8.45 && !/door/i.test(far) && !t.door);
        await shot(page, vp.name, "02-prompt-gone-beyond-the-reach.png", "Further back, 2.5 m from the doorway wall and more than 1.5 m from the leaf: no door prompt");
        await leaveWalk(); }

      // ---- Item 2: a second level with a slab; the Ground roof passes through it ----
      { await page.getByRole("button", { name: /Level/ }).filter({ hasText: /^\s*Level\s*$/ }).first().click(); await page.waitForTimeout(800);
        await page.getByRole("button", { name: "Slab", exact: true }).click(); await page.waitForTimeout(300);
        const svg = page.locator("svg.architect-plan"); await svg.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(400);
        const vh = page.viewportSize().height;
        for (const world of [[1000, 500], [8000, 500], [8000, 2800], [1000, 2800]]) {
          const s = await svg.evaluate((el, w) => { const q = new DOMPoint(w[0], w[1]).matrixTransform(el.getScreenCTM()); return { x: q.x, y: q.y }; }, world);
          if (s.y < 5 || s.y > vh - 60) throw Error(`${vp.name}: the slab corner ${world} is off screen at y ${Math.round(s.y)}`);
          await page.mouse.click(s.x, s.y); await page.waitForTimeout(250);
        }
        await page.getByRole("button", { name: /Finish boundary/ }).click(); await page.waitForTimeout(1200);
        await page.getByRole("button", { name: "Select", exact: true }).click(); await page.waitForTimeout(300);
        // All levels in 3D with the roof on (its default): Level 1 is in the scene, and so is the Ground roof.
        await page.getByLabel("All levels in 3D").check(); await page.waitForTimeout(1500);
        note("the-roof-is-on", `Roof box checked: ${await page.getByLabel("Roof", { exact: true }).isChecked()}`, await page.getByLabel("Roof", { exact: true }).isChecked());
        await scrollCanvasIntoView(page, sel);
        { const q = await openPicker(); await page.getByRole("dialog").locator(".walk-floor-rail button", { hasText: "Level 1" }).click(); await page.waitForTimeout(300);
          await place(q, [4000, 1500]); await enterWalk(q); await page.waitForTimeout(1200);
          const refused = await alerts(), t = await tele();
          note("a-level-1-start-under-the-ground-roof-is-refused", `data-navigation ${t.nav}; alert: ${refused.slice(0, 160)}`, t.nav === "orbit" && refused.length > 0);
          note("the-refusal-names-the-roof-and-says-what-to-do", `alert: ${refused.slice(0, 200)}`, /roof/i.test(refused) && /Hide the roof to start on this level/.test(refused));
          await shot(page, vp.name, "03-level-1-start-refused-and-names-the-roof.png", "The Level 1 start is refused; the alert names the roof and says to hide it"); }
        // Do what it says.
        await page.getByLabel("Roof", { exact: true }).uncheck(); await page.waitForTimeout(1500);
        { const q = await openPicker(); await page.getByRole("dialog").locator(".walk-floor-rail button", { hasText: "Level 1" }).click(); await page.waitForTimeout(300);
          await place(q, [4000, 1500]); await enterWalk(q); await settled();
          const t = await tele(), strip = clean((await page.locator(".architect-3d-floor").allInnerTexts()).join(" | "));
          note("with-the-roof-hidden-the-same-start-walks-on-level-1", `data-navigation ${t.nav}; feet y ${t.feet ? round(t.feet[1], 3) : "-"}; strip: ${strip}`, t.nav === "walk" && Math.abs(t.feet[1] - 3) < 0.01 && /Walking on Level 1 \| floor at 3\.000 m/.test(strip));
          await shot(page, vp.name, "04-hidden-roof-same-start-walks.png", "The roof is hidden and the same Level 1 start now walks at 3.000 m");
          await leaveWalk(); }
        // A refusal for another reason is not blamed on the roof: a start outside the slab, roof hidden or not.
        { const q = await openPicker(); await page.getByRole("dialog").locator(".walk-floor-rail button", { hasText: "Level 1" }).click(); await page.waitForTimeout(300);
          await place(q, [8700, 5500]); await enterWalk(q); await page.waitForTimeout(1000);
          const text = await alerts();
          note("a-start-with-nothing-under-it-is-not-blamed-on-the-roof", `alert: ${text.slice(0, 160) || "none"}`, !/roof/i.test(text));
          await page.keyboard.press("Escape"); await page.waitForTimeout(500); }
      }
      if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    } finally {
      evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`)); await context.close();
    }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Walk 36 red run failed as expected: ${evidence.failure}` : "Walk 36 red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Walk 36 PASS: ${evidence.walks.length} walks, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
