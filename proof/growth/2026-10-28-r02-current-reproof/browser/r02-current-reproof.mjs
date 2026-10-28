// R-02 Walk and fly navigation: "Movement direction, collision and floor levels match visible controls."
// The demonstration design in the Design workspace (Courtyard studio, supported slab x 0-9 m, z 0-6 m, Ground FFL 0.000), walked with real clicks, real
// held keys and real drags at desktop 1280x800 and tablet 834x1112. The controller's own telemetry on the canvas (data-navigation, data-walk-feet,
// data-navigation-yaw, data-navigation-blocked, data-navigation-speed) is read; the test never sets a position.
//   node r02-fly-walk.mjs <base url> [--expect-red]
import assert from "node:assert/strict";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, modelPixels, openDesignInVisualise, openDesignWorkspace, repoRootOf, scrollCanvasIntoView, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8080/";
const red = process.argv.includes("--expect-red");
const viewportFilter = process.argv.find((a) => a.startsWith("--viewport="))?.slice(11);
const selectedViewports = viewports.filter((v) => !viewportFilter || v.name === viewportFilter);
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6) || viewportFilter || "both";
const resultPath = join(import.meta.dirname, red ? "r02-current-red-" + tag + ".json" : "r02-current-green.json");
const evidence = makeEvidence({ schema: "xray.r02.fly-walk/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/FirstPersonNavigation.ts", "src/studio/architect/Architect3D.tsx", "src/studio/architect/ArchitectWalkStart.tsx", "src/studio/architect/walkLevels.ts", "src/studio/architect/architect.css", "src/studio/walkStartPlacement.css", "src/studio/SourceBuildingViewer.tsx", "src/studio/walkCollision.ts", "src/studio/navigationMovement.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const round = (n, d = 3) => Math.round(n * 10 ** d) / 10 ** d;
const area = (m) => (m?.box ? m.box.bw * m.box.bh : 0);

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of selectedViewports) {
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
      note("the-visible-floor-control-reads-ground-ffl-0", `level control text: ${clean(levelText).replace(/\s+/g, " ").trim()}`, /Ground/.test(levelText) && /0\.000/.test(levelText));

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

      // ---- Boundaries (R-02 follow-up): a start with nothing to stand on is refused, a window wall and a closed door block, an open door can be walked through, and a second level is walked at its own floor ----
      const openPicker = async () => { await page.getByRole("button", { name: "Walk-through", exact: true }).click(); const p = page.locator('svg[aria-label="Choose walking start on floor plan"]').first(); await p.waitFor(); return p; };
      const place = async (p, world) => { const s = await p.evaluate((svg, w) => { const q = new DOMPoint(w[0], w[1]).matrixTransform(svg.getScreenCTM()); return { x: q.x, y: q.y }; }, world); await page.mouse.click(s.x, s.y); await page.waitForTimeout(300); };
      const enterWalk = async (p, { turns = 0, key = "ArrowRight" } = {}) => { await p.focus(); for (let i = 0; i < turns; i++) await page.keyboard.press(key); await page.keyboard.press("Enter"); };
      const alerts = async () => (await page.locator('[role="alert"]').allInnerTexts()).join(" | ").replace(/\s+/g, " ");
      const walkUntilBlocked = async () => {
        await canvas.focus(); await page.keyboard.down("KeyW");
        let at = null, last = null, still = 0;
        for (let i = 0; i < 90 && still < 8; i++) { await page.waitForTimeout(60); const t = await tele(); if (t.blocked === "true") { if (last && Math.abs(t.feet[0] - last[0]) < 1e-4 && Math.abs(t.feet[2] - last[2]) < 1e-4) still++; else still = 0; last = t.feet; at = t; } }
        return { at, still, release: async () => { await page.keyboard.up("KeyW"); await page.waitForTimeout(400); } };
      };
      const leaveWalk = async () => { await page.keyboard.press("Escape"); await page.waitForTimeout(1500); };

      // A start outside the slab and a start inside a wall are refused, with the reason in words, and nothing starts.
      for (const [label, world, file] of [["outside the slab", [4000, 6300], "06-start-outside-the-slab-refused.png"], ["inside the internal wall", [6000, 1500], "06b-start-inside-a-wall-refused.png"]]) {
        const p = await openPicker(); await place(p, world); await enterWalk(p); await page.waitForTimeout(1500);
        const text = await alerts(), after = await tele();
        note(`a-start-${label.replace(/ /g, "-")}-is-refused-in-words`, `alert: ${text.slice(0, 140)}; data-navigation ${after.nav}`, /no clear, supported landing/.test(text) && after.nav === "orbit");
        const seen = await page.evaluate(() => { const el = document.querySelector('[role="alert"].architect-3d-caption'), legend = document.querySelector(".architect-lifecycle-legend"); if (!el) return null; const r = el.getBoundingClientRect(), l = legend?.getBoundingClientRect(); const overlap = l ? Math.max(0, Math.min(r.right, l.right) - Math.max(r.left, l.left)) * Math.max(0, Math.min(r.bottom, l.bottom) - Math.max(r.top, l.top)) : 0; return { overlap: Math.round(overlap), inside: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, h: Math.round(r.height) }; });
        note(`the-refusal-for-a-start-${label.replace(/ /g, "-")}-is-on-screen-and-not-under-the-legend`, `alert ${seen ? seen.h + " px tall, on screen " + seen.inside + ", overlap with the legend " + seen.overlap + " px2" : "missing"}`, !!seen && seen.inside && seen.overlap === 0 && seen.h > 10);
        await shot(page, vp.name, file, `A walking start ${label} is refused with a reason and the view stays in orbit`);
      }

      // A window is a boundary: walking at it from inside the studio stops short of the wall plane even though the opening is there.
      { const p = await openPicker(); await place(p, [3000, 3000]); await enterWalk(p); await settled();
        const w0 = await tele(), run = await walkUntilBlocked(); await shot(page, vp.name, "07-window-wall-blocks.png", "Holding W at window W01 (sill 1.0 m): the feet stop at the wall"); await run.release();
        note("the-window-wall-blocks-walking", `from z ${round(w0.feet[2], 2)} to z ${run.at ? round(run.at.feet[2], 3) : "never blocked"} against the wall on z 0.000 (window W01 spans x 1.8 to 4.2 m, sill 1.0 m)`, !!run.at && run.at.feet[2] > 0.2 && run.at.feet[2] < 0.6 && run.still >= 8);
        await leaveWalk(); }

      // A closed door blocks; pressing E opens it; the opened doorway can be walked through.
      { const p = await openPicker(); await place(p, [4500, 3000]); await enterWalk(p, { turns: 6, key: "ArrowRight" }); await settled();
        const w0 = await tele(), run = await walkUntilBlocked();
        note("the-closed-door-blocks-walking", `from x ${round(w0.feet[0], 2)} to x ${run.at ? round(run.at.feet[0], 3) : "never blocked"} against the internal wall and door D02 on x 6.000`, !!run.at && run.at.feet[0] > 5.4 && run.at.feet[0] < 5.9 && run.still >= 8);
        await shot(page, vp.name, "08-closed-door-blocks.png", "Walking east into the closed door D02: blocked, with the Open door prompt shown"); await run.release();
        const prompt = page.getByLabel("Nearby door"), promptText = await prompt.innerText().catch(() => "");
        note("the-door-prompt-offers-open-door", `prompt: ${promptText.replace(/\s+/g, " ").slice(0, 100)}`, /Open door/.test(promptText));
        await canvas.focus(); await page.keyboard.press("KeyE");
        await page.waitForFunction((s) => { const c = document.querySelector(s); return c && c.dataset.walkDoorOpen === "true" && c.dataset.walkDoorBusy === "false"; }, sel, { timeout: 8000 });
        note("e-opens-the-door", `data-walk-door-open ${await canvas.evaluate((c) => c.dataset.walkDoorOpen)}`, true);
        await shot(page, vp.name, "09-door-open.png", "Door D02 opened with the E key");
        const through = await walkUntilBlocked(); await page.waitForTimeout(1400); const past = await tele(); await through.release();
        note("the-opened-doorway-can-be-walked-through", `feet x ${round(w0.feet[0], 2)} -> ${round(past.feet[0], 2)}; the wall is on x 6.000; blocked ${past.blocked}`, past.feet[0] > 6.4 && Math.abs(past.feet[1]) < 0.01);
        await shot(page, vp.name, "10-through-the-door.png", "Walked through the opened door D02 into the workshop");
        await leaveWalk(); }

      // A second level: add it with the Level button, draw its slab with the Slab tool, and walk it at its own floor.
      { await page.getByRole("button", { name: /Level/ }).filter({ hasText: /^\s*Level\s*$/ }).first().click(); await page.waitForTimeout(800);
        const levelSelect = page.locator('select[aria-label="Design level"]'), chosen = async () => clean(await levelSelect.evaluate((s) => s.options[s.selectedIndex].text)).replace(/\s+/g, " ");
        note("the-visible-level-control-reads-level-1-ffl-3-000", `level control: ${await chosen()}`, /Level 1/.test(await chosen()) && /3\.000/.test(await chosen()));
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
        await scrollCanvasIntoView(page, sel);
        await shot(page, vp.name, "11-level-1-slab-in-3d.png", "Level 1 with a slab drawn by four clicks and Finish boundary; the 3D view shows Level 1");
        const p = await openPicker(), dlg = page.getByRole("dialog"), railButtons = await dlg.locator(".walk-floor-rail button").allInnerTexts(), dialogText = (await dlg.innerText()).replace(/\s+/g, " ");
        note("the-floor-rail-offers-only-the-floors-in-the-3d-view", `rail: ${railButtons.map((t) => t.replace(/\s+/g, " ")).join(" ; ")}`, railButtons.length === 1 && /Level 1/.test(railButtons[0]) && /3\.00 m/.test(railButtons[0]));
        note("the-picker-says-how-to-bring-the-other-floor-in", `note: ${/Ground is not in the 3D view\. Turn on All levels in 3D to walk it\./.exec(dialogText)?.[0] ?? "missing"}`, /Ground is not in the 3D view\. Turn on All levels in 3D to walk it\./.test(dialogText));
        const guidanceFit = await dlg.evaluate((dialog) => {
          const guidance = dialog.querySelector(".walk-start-main > p:last-child");
          if (!guidance) return null;
          const d = dialog.getBoundingClientRect(), g = guidance.getBoundingClientRect();
          return { guidanceBottom: Math.round(g.bottom), dialogBottom: Math.round(d.bottom), fits: g.bottom <= d.bottom - 8 };
        });
        note("the-walk-picker-final-guidance-fits-within-the-dialog", guidanceFit ? `guidance bottom ${guidanceFit.guidanceBottom}px, dialog bottom ${guidanceFit.dialogBottom}px` : "guidance missing", !!guidanceFit && guidanceFit.fits);
        const contrast = await dlg.locator(".walk-floor-rail button[aria-pressed=true]").first().evaluate((button) => {
          const parse = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c).slice(1)[0].split(",").map((v) => parseFloat(v)); return { r: m[0], g: m[1], b: m[2], a: m[3] ?? 1 }; };
          const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
          const span = button.querySelector("span"), bg = parse(getComputedStyle(button).backgroundColor), fg = parse(getComputedStyle(span).color), o = parseFloat(getComputedStyle(span).opacity);
          const a = fg.a * o, mixed = { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a) };
          const [hi, lo] = [lum(mixed), lum(bg)].sort((x, y) => y - x);
          return { text: span.textContent, ratio: Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100 };
        });
        note("the-selected-floors-elevation-line-is-readable", `"${contrast.text}" contrast ${contrast.ratio}:1 against the selected floor's background`, contrast.ratio >= 4.5);
        await shot(page, vp.name, "12-picker-offers-level-1-only.png", "The walk picker lists Level 1 only and names the floor that is not in the 3D view");
        await place(p, [4000, 1500]); await enterWalk(p); await settled();
        const l1 = await tele();
        note("walking-on-level-1-puts-the-feet-at-its-floor", `feet y ${round(l1.feet[1], 3)} m; the level control reads ${await chosen()}`, Math.abs(l1.feet[1] - 3) < 0.01 && /3\.000/.test(await chosen()));
        const l1Label = (await page.locator(".architect-3d-floor").allInnerTexts()).join(" | ");
        note("the-walk-strip-names-the-floor-the-feet-are-on", `strip: ${clean(l1Label)}`, /Walking on Level 1 \| floor at 3\.000 m/.test(clean(l1Label)));
        const edge = await walkUntilBlocked(); await shot(page, vp.name, "13-level-1-slab-edge.png", "Walking to the edge of the Level 1 slab: the feet stop on the slab, still at 3.000 m"); await edge.release();
        note("the-slab-edge-stops-the-feet-on-level-1", `blocked at z ${edge.at ? round(edge.at.feet[2], 3) : "never"}; feet y ${edge.at ? round(edge.at.feet[1], 3) : "-"} (the slab edge is on z 0.500)`, !!edge.at && edge.at.feet[2] > 0.5 && edge.at.feet[2] < 1.2 && Math.abs(edge.at.feet[1] - 3) < 0.01);
        await leaveWalk();
        // With All levels in 3D (roof hidden, because the Ground roof passes through Level 1) both floors are walked, each at its own height.
        await page.getByLabel("All levels in 3D").check(); await page.getByLabel("Roof", { exact: true }).uncheck(); await page.waitForTimeout(1500);
        const heights = [];
        for (const [floor, world] of [["Ground", [3000, 3000]], ["Level 1", [4000, 1500]]]) {
          const q = await openPicker();
          const rail = await page.getByRole("dialog").locator(".walk-floor-rail button").allInnerTexts();
          await page.getByRole("dialog").locator(".walk-floor-rail button", { hasText: floor }).click(); await page.waitForTimeout(300);
          await place(q, world); await enterWalk(q); await settled();
          const t = await tele(), strip = clean((await page.locator(".architect-3d-floor").allInnerTexts()).join(" | "));
          note(`the-walk-strip-says-${floor.toLowerCase().replace(/ /g, "-")}`, `strip: ${strip}`, new RegExp(`Walking on ${floor} \\| floor at ${floor === "Ground" ? "0\\.000" : "3\\.000"} m`).test(strip));
          heights.push([floor, t.feet?.[1], rail.length]);
          if (floor === "Level 1") await shot(page, vp.name, "14-walking-level-1-with-all-levels.png", "All levels in 3D: walking Level 1 at 3.000 m");
          await leaveWalk();
        }
        note("with-all-levels-the-rail-offers-both-floors-and-each-puts-the-feet-at-its-own-floor", `Ground feet y ${round(heights[0][1], 3)}, Level 1 feet y ${round(heights[1][1], 3)}; rail buttons ${heights[0][2]}`, heights[0][2] === 2 && Math.abs(heights[0][1]) < 0.01 && Math.abs(heights[1][1] - 3) < 0.01); }

      if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    } finally {
      evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`)); await context.close();
    }

    // ---- Fly and walk in the catalogued viewer (Visualise > Existing building visualisation) ----
    // The refreshed proof uses the authored demonstration only. The bundled reconstruction is not an approved synthetic fixture for this run.
    for (const model of [{ label: "Authored design (the demonstration design shown in Visualise)", open: (p) => openDesignInVisualise(p), walkable: true }]) {
      const errors2 = [], run2 = { name: vp.name, viewport: vp, model: model.label, steps: [] }; evidence.runs.push(run2);
      const note2 = (id, text, pass = true) => { run2.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${model.label}: ${id}: ${text}`); };
      const tag = model.walkable ? "authored-in-visualise" : "ruffles-reconstruction";
      const { context, page } = await boot(browser, vp, baseUrl, errors2);
      try {
        const sel = await model.open(page), canvas = page.locator(sel).first();
        await scrollCanvasIntoView(page, sel);
        const tele = () => canvas.evaluate((c) => ({ nav: c.dataset.navigation, blocked: c.dataset.navigationBlocked, transition: c.dataset.navigationTransition, feet: c.dataset.walkFeet ? c.dataset.walkFeet.split(",").map(Number) : null, yaw: Number(c.dataset.navigationYaw ?? NaN) }));
        const settled = async () => { await page.waitForFunction((s) => { const c = document.querySelector(s); return c && c.dataset.navigationTransition === "idle"; }, sel, { timeout: 15000 }); await page.waitForTimeout(300); };
        const hold = async (code, ms) => { await canvas.focus(); await page.keyboard.down(code); await page.waitForTimeout(ms); await page.keyboard.up(code); await page.waitForTimeout(400); };
        const px = () => modelPixels(page, sel, { tolerance: 60 });
        // Fly: the Fly button starts it, W moves the view toward the model, Escape returns to orbit.
        const orbitView = await px();
        await page.getByRole("button", { name: "Fly", exact: true }).click(); await settled();
        const fly0 = await tele();
        note2("fly-button-starts-fly", `data-navigation ${fly0.nav}`, fly0.nav === "fly");
        const flyBefore = await px(); await hold("KeyW", 1200); const flyAfter = await px();
        note2("w-flies-toward-the-model", `box area ${flyBefore.box ? flyBefore.box.bw * flyBefore.box.bh : 0} -> ${flyAfter.box ? flyAfter.box.bw * flyAfter.box.bh : 0}; image hash ${flyBefore.hash} -> ${flyAfter.hash}`, flyAfter.hash !== flyBefore.hash && (!flyAfter.box || !flyBefore.box || flyAfter.box.bw * flyAfter.box.bh > flyBefore.box.bw * flyBefore.box.bh * 1.05 || flyAfter.box.x0 <= 1));
        await shot(page, vp.name, `${tag}-01-flying.png`, `${model.label}: flying after holding W`);
        await page.keyboard.press("Escape"); await page.waitForTimeout(1500);
        note2("escape-leaves-fly", `data-navigation ${(await tele()).nav}`, (await tele()).nav === "orbit");

        // Walk: the picker lists the model's floors; a model with none says so and does not start.
        await page.getByRole("button", { name: "Walk-through", exact: true }).click(); await page.waitForTimeout(1200);
        const dialog = page.getByRole("dialog"), text = (await dialog.innerText()).replace(/\s+/g, " ");
        if (model.walkable) {
          note2("the-picker-lists-the-ground-floor-and-its-elevation", `${/1\. Ground/.test(text) ? "Ground listed" : "no Ground"}; ${/Elevation 0\.00 m/.test(text) ? "elevation 0.00 m" : "no elevation"}`, /1\. Ground/.test(text) && /Elevation 0\.00 m/.test(text));
          await shot(page, vp.name, `${tag}-02-walk-picker.png`, `${model.label}: the walk start picker`);
          const plan = dialog.locator('svg[aria-label="Choose walking start on floor plan"]').first();
          const point = await plan.evaluate((svg, w) => { const q = new DOMPoint(w[0], w[1]).matrixTransform(svg.getScreenCTM()); return { x: q.x, y: q.y }; }, [3, 3]);
          await page.mouse.click(point.x, point.y); await page.waitForTimeout(400);
          await dialog.getByRole("button", { name: "Start walking here" }).click(); await settled();
          const w0 = await tele();
          note2("walking-starts-on-the-floor-at-the-chosen-spot", `data-navigation ${w0.nav}; feet ${w0.feet?.map((n) => round(n, 2)).join(", ")}`, w0.nav === "walk" && !!w0.feet && Math.abs(w0.feet[0] - 3) < 0.1 && Math.abs(w0.feet[2] - 3) < 0.1);
          note2("feet-are-on-the-floor-the-picker-named", `feet y ${round(w0.feet[1], 3)} m; the picker listed the floor at 0.00 m`, Math.abs(w0.feet[1]) < 0.02);
          await shot(page, vp.name, `${tag}-03-walking-started.png`, `${model.label}: walking started at (3, 3) m`);
          await hold("KeyW", 700); const w1 = await tele(), moved = Math.hypot(w1.feet[0] - w0.feet[0], w1.feet[2] - w0.feet[2]);
          note2("w-walks-forward", `moved ${round(moved)} m; feet y ${round(w1.feet[1], 3)}`, moved > 0.2 && Math.abs(w1.feet[1]) < 0.02);
          await canvas.focus(); await page.keyboard.down("KeyW");
          let blocked = null, last = null, still = 0;
          for (let i = 0; i < 120 && still < 8; i++) { await page.waitForTimeout(60); const t = await tele(); if (t.blocked === "true") { if (last && Math.abs(t.feet[0] - last[0]) < 1e-4 && Math.abs(t.feet[2] - last[2]) < 1e-4) still++; else still = 0; last = t.feet; blocked = t; } }
          await shot(page, vp.name, `${tag}-04-blocked.png`, `${model.label}: holding W until a wall blocks the walk`);
          await page.keyboard.up("KeyW"); await page.waitForTimeout(400);
          note2("a-wall-blocks-the-walk-without-creeping", `blocked ${blocked?.blocked}; ${still} identical blocked samples; feet ${blocked?.feet?.map((n) => round(n, 2)).join(", ")}`, !!blocked && blocked.blocked === "true" && still >= 8);
          await page.keyboard.press("Escape"); await page.waitForTimeout(1500);
          note2("escape-leaves-walk", `data-navigation ${(await tele()).nav}`, (await tele()).nav === "orbit");
        } else {
          note2("a-model-with-no-walkable-floor-says-so", `${/no supported floor elevations for walking/.test(text) ? "the picker says: This model has no supported floor elevations for walking. Use orbit navigation to inspect it." : "no refusal text"}`, /no supported floor elevations for walking/.test(text));
          const start = dialog.getByRole("button", { name: "Start walking here" });
          note2("start-walking-is-off-for-it", `disabled ${await start.isDisabled()}`, await start.isDisabled());
          await shot(page, vp.name, `${tag}-02-walk-refused.png`, `${model.label}: the walk picker says the model has no walkable floor`);
          await dialog.getByRole("button", { name: "Close" }).click(); await page.waitForTimeout(500);
          note2("the-viewer-stays-in-orbit", `data-navigation ${(await tele()).nav}`, (await tele()).nav === "orbit");
        }
        if (errors2.length) throw Error(`${vp.name}: ${model.label}: browser errors: ${errors2.slice(0, 3).join(" | ")}`);
      } finally {
        evidence.browserErrors.push(...errors2.map((e) => `${vp.name}: ${e}`)); await context.close();
      }
    }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `R-02 red run failed as expected: ${evidence.failure}` : "R-02 red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`R-02 PASS: ${evidence.walks.length} walks, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
