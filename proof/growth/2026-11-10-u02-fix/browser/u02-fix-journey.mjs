// U-02 fixes C1 to C5 and C8 (2026-11-10): one journey, run against the dev server AND the production build (scripts/preview-built.mjs), at 1280x800 and 834x1112, with real key presses; look only (the only state changed is which screen is open).
//  J1 (C1) Ctrl+K on several layouts: a synthetic cancelable keydown on window is taken (dispatchEvent returns false) or not; plus a real Ctrl+K press opens the list.
//  J2 (C2) the shortcut view: where focus is after "Show keyboard shortcuts", Enter on Back to commands, Esc.
//  J3 (C3) the pointer rests where row 5 will appear, Ctrl+K and nothing else: which row is highlighted; a pointer MOVE highlights the row under it; a click on a row runs it.
//  J4 (C4) the shortcut list's text against what keys 1 to 9 really open; the table does not widen the dialog.
//  J5 (C5) typed queries in the list: count, wall, overview, theme.
//  J6 (C8) focus returns to the opener after Esc, the Close button and a command, for the command list, the shortcut view and the Project menu dialog.
// Usage: node u02-fix-journey.mjs <baseUrl> --tag=<name>      writes u02-fix-journey-<tag>.json (ASCII) and a few captures; exit 1 if any check fails (use --report to always exit 0)
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { openDrawing } from "./open-drawing.mjs";

const here = import.meta.dirname;
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8128/";
const tag = argv.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const report = argv.includes("--report");
const capDir = join(here, `u02-fix-journey-${tag}`); mkdirSync(capDir, { recursive: true });
const asciiJson = (value) => JSON.stringify(value, null, 2).split("").map((c) => (c.charCodeAt(0) > 126 ? String.fromCharCode(92) + "u" + c.charCodeAt(0).toString(16).padStart(4, "0") : c)).join("");
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/></svg>';
const ch = (cp) => String.fromCharCode(cp);
const DIALOG = 'dialog[open][aria-label="Commands"]';
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const out = { schema: "xray.u02.fix-journey/v1", tag, baseUrl, startedAt: new Date().toISOString(), results: [] };
const browser = await chromium.launch({ headless: true });
let failures = 0;
for (const vp of viewports) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = await context.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(String(e).slice(0, 160)));
  page.on("filechooser", () => {});
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.waitForTimeout(2500);
  await openDrawing(page, "u02-fix.svg", SVG);
  const checks = []; const R = { viewport: vp.name, checks };
  const check = (id, name, ok, detail = "") => { checks.push({ id, name, ok: !!ok, detail: String(detail).slice(0, 200) }); if (!ok) failures++; console.log(`[${vp.name}] ${ok ? "ok  " : "FAIL"} ${id} ${name}${detail ? " | " + String(detail).slice(0, 160) : ""}`); };
  const nav = (name) => page.getByRole("button", { name, exact: true }).first();
  // a failing state must not stop the journey: any dialog left open is closed (Esc, then the Close button) before the next step
  const ensureClosed = async () => { for (let i = 0; i < 3 && (await page.evaluate(() => document.querySelectorAll("dialog[open]").length)) > 0; i++) { await page.keyboard.press("Escape"); await page.waitForTimeout(400); } };
  const goTo = async (path) => { await ensureClosed(); for (const label of path) { await nav(label).click(); await page.waitForTimeout(600); } };
  const where = () => page.evaluate(() => ({ main: document.querySelector(".workflow-main-tabs button[aria-current], .workflow-nav button.workflow-checks[aria-current]")?.textContent?.trim() ?? null, sub: document.querySelector(".workflow-context button[aria-current]")?.textContent?.trim() ?? null }));
  const active = () => page.evaluate(() => { const e = document.activeElement; return e ? { tag: e.tagName.toLowerCase(), name: (e.getAttribute("aria-label") || e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40), isBody: e === document.body, inDialog: !!e.closest("dialog") } : null; });
  const dialogs = () => page.evaluate(() => [...document.querySelectorAll("dialog[open]")].map((d) => d.getAttribute("aria-label")));
  const highlighted = () => page.evaluate((sel) => { const i = document.querySelector(sel + " input[role=combobox]"); const id = i?.getAttribute("aria-activedescendant"); const opts = [...document.querySelectorAll(sel + " li[role=option]")]; return { index: id ? opts.findIndex((o) => o.id === id) : -1, count: opts.length, label: opts.find((o) => o.id === id)?.querySelector("span")?.textContent ?? null }; }, DIALOG);
  const optionLabels = () => page.evaluate((sel) => [...document.querySelectorAll(sel + " li[role=option] > span")].map((s) => s.textContent), DIALOG);
  const openList = async () => { await page.keyboard.press("Control+k"); await page.waitForTimeout(450); };
  const synthetic = (init) => page.evaluate((i) => window.dispatchEvent(new KeyboardEvent("keydown", { cancelable: true, bubbles: true, ctrlKey: true, ...i })) === false, init);
  // ---- J1 (C1)
  await goTo(["Takeoff"]); await nav("Takeoff").focus();
  const layouts = [["QWERTY or AZERTY: k on KeyK", { key: "k", code: "KeyK" }, true], ["Dvorak: the letter k on KeyV", { key: "k", code: "KeyV" }, true], ["Dvorak: the physical K key types t (Ctrl+T stays the browser's)", { key: "t", code: "KeyK" }, false],
    ["Russian: Cyrillic el on KeyK", { key: ch(0x043b), code: "KeyK" }, true], ["Hebrew: lamed on KeyK", { key: ch(0x05dc), code: "KeyK" }, true], ["Greek: kappa on KeyK", { key: ch(0x03ba), code: "KeyK" }, true], ["Russian with Shift", { key: ch(0x043b), code: "KeyK", shiftKey: true }, false]];
  for (const [name, init, expected] of layouts) {
    const taken = await synthetic(init); const open = (await dialogs()).includes("Commands");
    check("J1", `Ctrl+K ${name}: ${expected ? "taken" : "not taken"}`, taken === expected && open === expected, `taken ${taken}, list open ${open}`);
    if (open) { await page.keyboard.press("Escape"); await page.waitForTimeout(400); await nav("Takeoff").focus(); }
  }
  await openList(); check("J1", "a real Ctrl+K press opens the list", (await dialogs()).includes("Commands")); await page.keyboard.press("Escape"); await page.waitForTimeout(400);
  // trusted key events through the DevTools protocol (Input.dispatchKeyEvent): the browser itself delivers them, with the key and code the layout would give
  const cdp = await context.newCDPSession(page);
  const trusted = async (key, code, vk) => { await nav("Takeoff").focus(); await cdp.send("Input.dispatchKeyEvent", { type: "rawKeyDown", modifiers: 2, key, code, windowsVirtualKeyCode: vk }); await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", modifiers: 2, key, code, windowsVirtualKeyCode: vk }); await page.waitForTimeout(450); const open = (await dialogs()).includes("Commands"); if (open) { await page.keyboard.press("Escape"); await page.waitForTimeout(400); } return open; };
  check("J1", "a trusted Ctrl+K key event, QWERTY (k on KeyK), opens the list", await trusted("k", "KeyK", 75) === true);
  check("J1", "a trusted Ctrl+K key event, Russian (Cyrillic el on KeyK), opens the list", await trusted(ch(0x043b), "KeyK", 75) === true);
  check("J1", "a trusted Ctrl+K key event, Dvorak (the letter k on KeyV), opens the list", await trusted("k", "KeyV", 86) === true);
  check("J1", "a trusted key event, Dvorak physical K (types t), does NOT open the list", await trusted("t", "KeyK", 84) === false);
  // ---- J2 (C2)
  await nav("Takeoff").focus(); await openList(); await page.keyboard.type("keyboard shortcuts"); await page.keyboard.press("Enter"); await page.waitForTimeout(600);
  let a = await active();
  check("J2", "after Show keyboard shortcuts focus is on Back to commands", a && a.inDialog && a.name === "Back to commands", JSON.stringify(a));
  await page.screenshot({ path: join(capDir, `${vp.name}-shortcut-view.png`) });
  await page.keyboard.press("Enter"); await page.waitForTimeout(500);
  a = await active(); check("J2", "Enter on Back to commands returns to the list with focus in the search box", a && a.tag === "input" && a.inDialog, JSON.stringify(a));
  await page.keyboard.press("Escape"); await page.waitForTimeout(500);
  a = await active(); check("J2", "Esc closes the list and focus returns to the Takeoff tab", a && a.name === "Takeoff" && (await dialogs()).length === 0, JSON.stringify(a));
  // ---- J3 (C3)
  await page.mouse.move(2, 2); await nav("Takeoff").focus(); await openList();
  const centre = await page.evaluate((sel) => { const r = document.querySelectorAll(sel + " li[role=option]")[5].getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]; }, DIALOG);
  const row5 = (await optionLabels())[5]; // the label of row 5 is read, not assumed: the Project overview entry added by C5 moved Visualise: Renders from row 5 to row 6
  await page.keyboard.press("Escape"); await page.waitForTimeout(400); await nav("Takeoff").focus();
  await page.mouse.move(centre[0], centre[1]); await page.waitForTimeout(150); await openList();
  let h = await highlighted(); check("J3", "pointer resting over row 5, Ctrl+K only: the first row is highlighted", h.index === 0, `highlighted row ${h.index}`);
  await page.screenshot({ path: join(capDir, `${vp.name}-pointer-parked.png`) });
  await page.mouse.move(centre[0] + 3, centre[1] + 2); await page.waitForTimeout(200);
  h = await highlighted(); check("J3", "moving the pointer over row 5 highlights it", h.index === 5, `highlighted row ${h.index}`);
  await page.mouse.click(centre[0] + 3, centre[1] + 2); await page.waitForTimeout(700);
  let w = await where(); check("J3", "a click on that row runs it (the screen named by the row)", `${w.main}: ${w.sub}` === row5 && (await dialogs()).length === 0, `row 5 is "${row5}"; now at ${JSON.stringify(w)}`);
  await page.mouse.move(2, 2);
  // ---- J4 (C4)
  await goTo(["Drawings"]); await nav("Drawings").focus(); await openList(); await page.keyboard.type("keyboard shortcuts"); await page.keyboard.press("Enter"); await page.waitForTimeout(600);
  const rows = await page.evaluate(() => [...document.querySelectorAll("dialog[open] table.command-palette-keys tr")].map((r) => [r.querySelector("th")?.textContent?.trim(), r.querySelector("td")?.textContent?.trim()]));
  const nineRow = rows.find((r) => r[0] === "1 to 9");
  const listed = nineRow ? [...nineRow[1].matchAll(/(\d) ([^,.]+?)(?=, \d |\. )/g)].map((m) => [m[1], m[2].trim()]) : [];
  const box = await page.evaluate(() => { const d = document.querySelector("dialog[open]"); const t = d?.querySelector("table"); const r = d?.getBoundingClientRect(), tr = t?.getBoundingClientRect(); return { dialog: r ? [Math.round(r.x), Math.round(r.width)] : null, table: tr ? [Math.round(tr.x), Math.round(tr.width)] : null, overflowX: d ? d.scrollWidth > d.clientWidth + 1 : null, viewport: window.innerWidth }; });
  check("J4", "the shortcut table stays inside the dialog and the window", box.dialog && box.table && !box.overflowX && box.table[0] + box.table[1] <= box.dialog[0] + box.dialog[1] + 1 && box.dialog[0] + box.dialog[1] <= box.viewport, JSON.stringify(box));
  await page.screenshot({ path: join(capDir, `${vp.name}-shortcut-list.png`) });
  check("J4", "the list has the rows for the canvas, 3D and walk keys and the locked-scale words", rows.some((r) => /plan focused/.test(r[0])) && rows.some((r) => /3D view focused/.test(r[0])) && rows.some((r) => /W A S D/.test(r[0])) && rows.some((r) => r[0] === "L" && /locked scale/.test(r[1])), `${rows.length} rows`);
  await page.keyboard.press("Escape"); await page.waitForTimeout(500);
  const mismatches = [];
  for (let d = 1; d <= 9; d++) {
    await goTo(["Drawings"]); await nav("Drawings").focus(); await page.keyboard.press(String(d)); await page.waitForTimeout(500);
    const now = await where(); const actual = now.main ? `${now.main} > ${now.sub}` : now.sub;
    const said = (listed.find((l) => l[0] === String(d)) || [])[1];
    if (actual !== said) mismatches.push(`${d}: list says "${said}", the key opens "${actual}"`);
  }
  check("J4", "keys 1 to 9 open exactly the screens the list names, in the tab names", listed.length === 9 && mismatches.length === 0, mismatches.join("; ") || `${listed.length} named`);
  // ---- J5 (C5)
  const ask = async (q) => { await ensureClosed(); await nav("Drawings").focus(); await openList(); await page.keyboard.type(q); await page.waitForTimeout(300); const l = await optionLabels(); return l; };
  let l = await ask("count"); check("J5", "typing count does not offer Open Settings (it matched inside account)", !l.includes("Open Settings") && l.some((x) => /Takeoff: Measure/.test(x)), l.slice(0, 3).join(" | "));
  await page.keyboard.press("Escape"); await page.waitForTimeout(400);
  l = await ask("wall"); check("J5", "typing wall offers Design: Sketch & redesign first", l[0] === "Design: Sketch & redesign", l.slice(0, 3).join(" | "));
  await page.keyboard.press("Escape"); await page.waitForTimeout(400);
  l = await ask("theme"); check("J5", "typing theme offers Open Settings", l.includes("Open Settings"), l.slice(0, 3).join(" | "));
  await page.keyboard.press("Escape"); await page.waitForTimeout(400);
  l = await ask("overview"); check("J5", "typing overview offers Project overview first", l[0] === "Project overview", l.slice(0, 3).join(" | "));
  await page.keyboard.press("Enter"); await page.waitForTimeout(700); w = await where(); check("J5", "Enter on it opens the screen key 1 opens", w.main === null && w.sub === "Project overview", JSON.stringify(w));
  // ---- J6 (C8): focus returns to the opener
  const returns = [];
  const expectBack = async (what, openerName) => { const x = await active(); const ok = x && x.name === openerName && !x.isBody && (await dialogs()).length === 0; returns.push(`${what}: ${x ? (x.isBody ? "BODY" : x.name) : "none"}`); check("J6", `${what}: focus returns to ${openerName}`, ok, JSON.stringify(x)); };
  await goTo(["Takeoff"]);
  await nav("Takeoff").focus(); await openList(); await page.keyboard.press("Escape"); await page.waitForTimeout(500); await expectBack("command list, Esc", "Takeoff");
  await nav("Takeoff").focus(); await openList(); await page.getByRole("button", { name: "Close Commands" }).click(); await page.waitForTimeout(500); await expectBack("command list, Close button (clicked)", "Takeoff");
  await nav("Takeoff").focus(); await openList(); await page.keyboard.type("costs"); await page.keyboard.press("Enter"); await page.waitForTimeout(700); await expectBack("command list, a command run", "Takeoff");
  await goTo(["Takeoff"]); await nav("Takeoff").focus(); await openList(); await page.keyboard.type("keyboard shortcuts"); await page.keyboard.press("Enter"); await page.waitForTimeout(500); await page.keyboard.press("Escape"); await page.waitForTimeout(500); await expectBack("shortcut view, Esc", "Takeoff");
  const project = page.getByRole("button", { name: /^Project/ }).first();
  await project.focus(); const projectName = (await active()).name; await project.press("Enter"); await page.waitForTimeout(600);
  const opened = (await dialogs()).length > 0; await page.keyboard.press("Escape"); await page.waitForTimeout(500);
  const pa = await active(); check("J6", "Project menu dialog, Esc: focus returns to the Project button", opened && pa && pa.name === projectName && !pa.isBody, `dialog opened ${opened}; ${JSON.stringify(pa)}`);
  R.focusReturns = returns; R.browserErrors = errors;
  check("J0", "no browser errors", errors.length === 0, errors.join(" | "));
  out.results.push(R);
  await context.close();
}
await browser.close();
out.finishedAt = new Date().toISOString(); out.failures = failures;
writeFileSync(join(here, `u02-fix-journey-${tag}.json`), asciiJson(out) + "\n", "ascii");
console.log(`${failures ? "FAILED" : "PASSED"}: ${out.results.reduce((n, r) => n + r.checks.length, 0)} checks, ${failures} failing`);
process.exit(failures && !report ? 1 : 0);
