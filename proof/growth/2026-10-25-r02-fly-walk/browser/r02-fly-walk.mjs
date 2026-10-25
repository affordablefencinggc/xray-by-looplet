// R-02 Walk and fly navigation: "Movement direction, collision and floor levels match visible controls."
// The demonstration design in the Design workspace (Courtyard studio, supported slab x 0-9 m, z 0-6 m, Ground FFL 0.000), walked with real clicks, real
// held keys and real drags at desktop 1280x800 and tablet 834x1112. The controller's own telemetry on the canvas (data-navigation, data-walk-feet,
// data-navigation-yaw, data-navigation-blocked, data-navigation-speed) is read; the test never sets a position.
//   node r02-fly-walk.mjs <base url> [--expect-red]
import assert from "node:assert/strict";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, finish, makeEvidence, modelPixels, openDesignWorkspace, repoRootOf, scrollCanvasIntoView, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8080/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `r02-fly-walk-red${tag ? "-" + tag : ""}.json` : "r02-fly-walk.json");
const evidence = makeEvidence({ schema: "xray.r02.fly-walk/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/FirstPersonNavigation.ts", "src/studio/architect/Architect3D.tsx", "src/studio/architect/ArchitectWalkStart.tsx", "src/studio/walkCollision.ts", "src/studio/navigationMovement.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const round = (n, d = 3) => Math.round(n * 10 ** d) / 10 ** d;
const area = (m) => (m?.box ? m.box.bw * m.box.bh : 0);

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
      const tele = () => canvas.evaluate((c) => ({ nav: c.dataset.navigation, blocked: c.dataset.navigationBlocked, transition: c.dataset.navigationTransition, feet: c.dataset.walkFeet ? c.dataset.walkFeet.split(",").map(Number) : null, yaw: Number(c.dataset.navigationYaw ?? NaN), pitch: Number(c.dataset.navigationPitch ?? NaN), speed: Number(c.dataset.navigationSpeed ?? NaN) }));
      const px = () => modelPixels(page, sel, { tolerance: 120 });
      const hold = async (code, ms) => { await canvas.focus(); await page.keyboard.down(code); await page.waitForTimeout(ms); await page.keyboard.up(code); await page.waitForTimeout(400); };
      const settled = async () => { await page.waitForFunction((s) => { const c = document.querySelector(s); return c && c.dataset.navigationTransition === "idle"; }, sel, { timeout: 15000 }); await page.waitForTimeout(300); };
      const levelText = await page.locator("select").filter({ hasText: /FFL/ }).first().innerText().catch(() => "");
      note("the-visible-floor-control-reads-ground-ffl-0", `level control text: ${levelText.replace(/\s+/g, " ").trim()}`, /Ground/.test(levelText) && /0\.000/.test(levelText));

      // ---- Fly ----
      const t0 = await tele();
      note("opens-in-orbit", `data-navigation ${t0.nav}`, t0.nav === "orbit");
      await page.getByRole("button", { name: "Fly", exact: true }).click(); await settled();
      const fly0 = await tele();
      note("fly-button-starts-fly", `data-navigation ${fly0.nav}, pressed ${await page.getByRole("button", { name: "Fly", exact: true }).getAttribute("aria-pressed")}`, fly0.nav === "fly" && (await page.getByRole("button", { name: "Fly", exact: true }).getAttribute("aria-pressed")) === "true");
      await shot(page, vp.name, "01-fly-started.png", "Fly started with a real click on the Fly button");
      const p0 = await px();
      await hold("KeyW", 900);
      const pW = await px(), teleW = await tele();
      note("w-flies-toward-the-model", `box area ${area(p0)} -> ${area(pW)}; yaw ${round(fly0.yaw)} -> ${round(teleW.yaw)}`, area(pW) > area(p0) * 1.1 || !pW.box || pW.box.x0 <= 1);
      await hold("KeyS", 1800);
      const pS = await px();
      note("s-flies-back-from-the-model", `box area ${area(pW)} -> ${area(pS)}`, area(pS) < area(pW) * 0.9 || (!!pS.box && area(pS) < area(p0) * 1.05));
      const cx0 = (await px()).box?.cx ?? 0;
      await hold("KeyA", 700);
      const pA = await px();
      await hold("KeyD", 1400);
      const pD = await px();
      note("a-and-d-strafe-in-opposite-directions", `centre x ${round(cx0, 0)} -> A ${round(pA.box?.cx ?? -1, 0)} -> D ${round(pD.box?.cx ?? -1, 0)}`, !!pA.box && !!pD.box && Math.sign(pA.box.cx - cx0) !== 0 && Math.sign(pD.box.cx - pA.box.cx) === -Math.sign(pA.box.cx - cx0));
      const cy0 = (await px()).box?.cy ?? 0;
      await hold("Space", 700);
      const pUp = await px();
      note("space-flies-up", `centre y ${round(cy0, 0)} -> ${round(pUp.box?.cy ?? -1, 0)} (rising moves the picture down)`, !!pUp.box && pUp.box.cy > cy0 + 4);
      // Drag look: dragging across the canvas turns the view; dragging back turns it back.
      const yawA = (await tele()).yaw, b = await canvas.boundingBox();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
      for (let i = 1; i <= 10; i++) { await page.mouse.move(b.x + b.width / 2 + i * 12, b.y + b.height / 2); await page.waitForTimeout(15); }
      await page.mouse.up(); await page.waitForTimeout(500);
      const yawB = (await tele()).yaw;
      await page.mouse.move(b.x + b.width / 2 + 120, b.y + b.height / 2); await page.mouse.down();
      for (let i = 1; i <= 10; i++) { await page.mouse.move(b.x + b.width / 2 + 120 - i * 12, b.y + b.height / 2); await page.waitForTimeout(15); }
      await page.mouse.up(); await page.waitForTimeout(500);
      const yawC = (await tele()).yaw;
      note("drag-turns-the-view-and-the-reverse-drag-turns-it-back-the-other-way", `yaw ${round(yawA)} -> ${round(yawB)} -> ${round(yawC)}`, Math.abs(yawB - yawA) > 0.1 && Math.sign(yawC - yawB) === -Math.sign(yawB - yawA) && Math.abs(yawC - yawB) > 0.15);
      const flyHint = await page.evaluate(() => { const c = document.querySelector("canvas[data-orbit-keyboard]"); const h = c?.parentElement?.querySelector("[data-testid=canvas-key-hint]"); return { focused: document.activeElement === c, hidden: h ? h.hidden : null }; });
      note("the-orbit-key-hint-is-not-shown-while-flying", `canvas focused ${flyHint.focused}; orbit hint hidden ${flyHint.hidden}`, flyHint.focused && flyHint.hidden === true);
      await shot(page, vp.name, "02-flying.png", "Flying: after forward, back, strafe, rise and a look drag");
      await page.keyboard.press("Escape"); await page.waitForTimeout(1500);
      note("escape-leaves-fly", `data-navigation ${(await tele()).nav}`, (await tele()).nav === "orbit");

      // ---- Walk-through ----
      await page.getByRole("button", { name: "Walk-through", exact: true }).click(); await page.waitForTimeout(800);
      const dialog = page.getByRole("dialog");
      const plan = page.locator('svg[aria-label="Choose walking start on floor plan"]').first();
      await plan.waitFor();
      const rail = await dialog.innerText();
      note("the-picker-names-the-floor-and-the-eye-height", `${/Ground/.test(rail) ? "Ground floor listed" : "no Ground floor"}; ${/Eye height 1\.65 m/.test(rail) ? "eye height stated" : "no eye height"}`, /Ground/.test(rail) && /Eye height 1\.65 m/.test(rail));
      await shot(page, vp.name, "03-walk-start-picker.png", "The walk start picker: floor rail, plan, eye height statement");
      // Click the plan at world (3.0 m, 3.0 m): the studio room, well clear of the walls.
      const point = await plan.evaluate((svg, world) => { const m = svg.getScreenCTM(); const p = new DOMPoint(world[0], world[1]).matrixTransform(m); return { x: p.x, y: p.y }; }, [3000, 3000]);
      await page.mouse.click(point.x, point.y); await page.waitForTimeout(500);
      const startText = await dialog.innerText();
      const startXZ = /Start: X ([\d.]+) m\D+Z ([\d.]+) m/.exec(startText);
      note("a-click-places-the-start-where-it-was-clicked", startXZ ? `start X ${startXZ[1]} m, Z ${startXZ[2]} m (clicked at 3.0, 3.0)` : startText.slice(0, 120), !!startXZ && Math.abs(Number(startXZ[1]) - 3) < 0.05 && Math.abs(Number(startXZ[2]) - 3) < 0.05);
      // Aim with the keyboard: six left turns of 15 degrees point the view along -x, at the solid west wall. Then Enter.
      await plan.focus();
      for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowLeft");
      await page.waitForTimeout(300);
      const aimedYaw = await dialog.locator("[data-start-yaw]").first().getAttribute("data-start-yaw");
      note("arrow-keys-turn-the-start-heading", `start heading ${round(Number(aimedYaw))} rad (90 degrees is ${round(Math.PI / 2)})`, Math.abs(Number(aimedYaw) - Math.PI / 2) < 0.02);
      await page.keyboard.press("Enter"); await settled();
      const w0 = await tele();
      note("walking-starts-on-the-floor-at-the-chosen-spot", `data-navigation ${w0.nav}; feet ${w0.feet?.map((n) => round(n, 2)).join(", ")}; yaw ${round(w0.yaw)}`, w0.nav === "walk" && !!w0.feet && Math.abs(w0.feet[0] - 3) < 0.05 && Math.abs(w0.feet[2] - 3) < 0.05);
      note("feet-are-on-the-ground-floor-level", `feet y ${round(w0.feet[1], 3)} m; the Ground control reads FFL 0.000`, Math.abs(w0.feet[1]) < 0.01);
      await shot(page, vp.name, "04-walking-started.png", "Walking started at (3.0, 3.0) facing the west wall");
      // Direction: each held key moves the feet along the vector the controller's heading gives for that key.
      const fwd = (yaw) => [-Math.sin(yaw), -Math.cos(yaw)], right = (yaw) => [Math.cos(yaw), -Math.sin(yaw)];
      const along = (a, b, v) => { const d = [b.feet[0] - a.feet[0], b.feet[2] - a.feet[2]], len = Math.hypot(...d); return { len, cos: len ? (d[0] * v[0] + d[1] * v[1]) / len : 0 }; };
      const yaw0 = w0.yaw;
      await hold("KeyD", 500);
      const wD = await tele(), dD = along(w0, wD, right(yaw0));
      note("d-strafes-right-of-the-heading", `moved ${round(dD.len)} m, cos to the right vector ${round(dD.cos)}`, dD.len > 0.15 && dD.cos > 0.97);
      await hold("KeyA", 500);
      const wA = await tele(), dA = along(wD, wA, right(yaw0));
      note("a-strafes-left-of-the-heading", `moved ${round(dA.len)} m, cos to the right vector ${round(dA.cos)}`, dA.len > 0.15 && dA.cos < -0.97);
      await hold("KeyS", 400);
      const wS = await tele(), dS = along(wA, wS, fwd(yaw0));
      note("s-walks-backward", `moved ${round(dS.len)} m, cos to the forward vector ${round(dS.cos)}`, dS.len > 0.1 && dS.cos < -0.97);
      // Collision: walk forward (toward -x) until the west wall stops the feet.
      const before = await tele();
      await canvas.focus(); await page.keyboard.down("KeyW");
      let blockedAt = null, last = null, still = 0;
      for (let i = 0; i < 80 && still < 8; i++) { await page.waitForTimeout(60); const t = await tele(); if (t.blocked === "true") { if (last && Math.abs(t.feet[0] - last[0]) < 1e-4 && Math.abs(t.feet[2] - last[2]) < 1e-4) still++; else still = 0; last = t.feet; blockedAt = t; } }
      await shot(page, vp.name, "05-blocked-by-the-west-wall.png", "Holding W into the solid west wall: the feet stop and the controller reports blocked");
      await page.keyboard.up("KeyW"); await page.waitForTimeout(400);
      note("w-walks-forward-then-the-wall-blocks", `from x ${round(before.feet[0], 2)} to x ${blockedAt ? round(blockedAt.feet[0], 3) : "never blocked"}; blocked ${blockedAt?.blocked}`, !!blockedAt && blockedAt.blocked === "true" && blockedAt.feet[0] < before.feet[0] - 0.5);
      note("the-feet-stop-short-of-the-wall-plane", `x ${round(blockedAt.feet[0], 3)} m against a wall centred on x 0.000 (the stop is the collision radius from the wall face)`, blockedAt.feet[0] > 0.2 && blockedAt.feet[0] < 0.6);
      note("blocked-for-consecutive-frames-without-creeping", `${still} consecutive identical blocked samples`, still >= 8);
      note("still-on-the-floor-after-moving", `feet y ${round(blockedAt.feet[1], 3)} m`, Math.abs(blockedAt.feet[1]) < 0.01);
      await hold("KeyS", 500);
      const away = await tele();
      note("walking-away-from-the-wall-clears-the-block", `x ${round(blockedAt.feet[0], 3)} -> ${round(away.feet[0], 3)}; blocked ${away.blocked}`, away.blocked === "false" && away.feet[0] > blockedAt.feet[0] + 0.1);
      await page.keyboard.press("Escape"); await page.waitForTimeout(1500);
      note("escape-leaves-walk", `data-navigation ${(await tele()).nav}`, (await tele()).nav === "orbit");
      if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    } finally {
      evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`)); await context.close();
    }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `R-02 red run failed as expected: ${evidence.failure}` : "R-02 red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`R-02 PASS: ${evidence.walks.length} walks, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
