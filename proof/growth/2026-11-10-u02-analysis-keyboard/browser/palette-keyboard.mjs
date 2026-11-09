// U-02 analysis (2026-11-10): the keyboard side of the command list, measured with real key presses at 1280x800 and 834x1112 (headless Chromium, look only: nothing is saved, sent or deleted; the only state changed is which screen is open).
//  P1 Ctrl+K from each of nine screens: does it open, is focus in the search box, how many commands, and after Esc does focus go back to where it was?
//  P2 Ctrl+K while typing in a text field (the row says it works there): opens? after Esc is the field focused again with its text intact?
//  P3 Ctrl+K while another dialog is open (the Project menu): what happens?
//  P4 the list's semantics (the accessibility tree: combobox, listbox, options and their names), what ArrowDown/ArrowUp/Home/End/PageDown do to aria-activedescendant, the no-match state.
//  P5 where does focus land after a command is run (screens, Settings, the shortcut list)?
//  P6 the shortcut list against behaviour: its text, then what 1 to 9 and 0 really do (which tab each key opens), S, O, the tool letters in a project with no locked scale, and every OTHER letter (does any unlisted key do anything?).
//  P7 discoverable labels: which buttons carry their key in a title, an aria-keyshortcuts or a visible kbd; what a focused canvas says about its own keys.
// Usage: node palette-keyboard.mjs <baseUrl> --tag=<name>     writes palette-keyboard-<tag>.json (ASCII) and a few captures under palette-keyboard-<tag>/
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { openDrawing } from "./open-drawing.mjs";

const here = import.meta.dirname;
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const tag = argv.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const capDir = join(here, `palette-keyboard-${tag}`); mkdirSync(capDir, { recursive: true });
const asciiJson = (value) => JSON.stringify(value, null, 2).split("").map((c) => (c.charCodeAt(0) > 126 ? String.fromCharCode(92) + "u" + c.charCodeAt(0).toString(16).padStart(4, "0") : c)).join("");
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/></svg>';
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const SCREENS = [
  { name: "Drawings", path: ["Drawings"] }, { name: "Takeoff > Measure", path: ["Takeoff"] }, { name: "Takeoff > Quantities & components", path: ["Takeoff", "Quantities & components"] },
  { name: "Design", path: ["Design"] }, { name: "Design > Architectural workspace", path: ["Design", "Architectural workspace"] }, { name: "Visualise", path: ["Visualise"] },
  { name: "Estimate", path: ["Estimate"] }, { name: "Checks", path: ["Checks"] },
];
const DIALOG = 'dialog[open][aria-label="Commands"]';
const where = () => ({ main: document.querySelector(".workflow-main-tabs button[aria-current], .workflow-nav button.workflow-checks[aria-current]")?.textContent?.trim() ?? null, sub: document.querySelector(".workflow-context button[aria-current]")?.textContent?.trim() ?? null });
const describeActive = () => { const e = document.activeElement; if (!e) return null; return { tag: e.tagName.toLowerCase(), name: (e.getAttribute("aria-label") || e.textContent || e.getAttribute("placeholder") || "").trim().replace(/\s+/g, " ").slice(0, 40), isBody: e === document.body, insideDialog: !!e.closest("dialog") }; };
const out = { schema: "xray.u02.analysis-keyboard/v1", tag, baseUrl, startedAt: new Date().toISOString(), results: [] };
const browser = await chromium.launch({ headless: true });
for (const vp of viewports) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = await context.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(String(e).slice(0, 160)));
  page.on("filechooser", () => {});
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.waitForTimeout(2500);
  await openDrawing(page, "u02-keyboard.svg", SVG);
  // registered after the app mounted, so it runs after the studio's own window listener: it sees defaultPrevented as the studio left it
  await page.evaluate(() => { window.__keyLog = []; window.addEventListener("keydown", (e) => { window.__keyLog.push({ key: e.key, ctrl: e.ctrlKey, prevented: e.defaultPrevented }); }); });
  const R = { viewport: vp.name, p1: [], p2: null, p3: null, p4: null, p5: [], p6: null, p7: null };
  const log = (t) => console.log(`[${vp.name}] ${t}`);
  const goTo = async (path) => { for (const label of path) { await page.getByRole("button", { name: label, exact: true }).first().click(); await page.waitForTimeout(600); } };
  // ---- P1
  for (const s of SCREENS) {
    await goTo(s.path);
    const nav = page.getByRole("button", { name: s.path[0], exact: true }).first();
    await nav.focus();
    await page.evaluate(() => document.activeElement && document.activeElement.setAttribute("data-probe-focus", "1"));
    const before = await page.evaluate(describeActive);
    const logBefore = await page.evaluate(() => window.__keyLog.length);
    await page.keyboard.press("Control+k"); await page.waitForTimeout(500);
    const opened = await page.evaluate((sel) => { const d = document.querySelector(sel); const input = d && d.querySelector("input[role=combobox]"); const last = window.__keyLog.at(-1); return { open: !!d, focusOnInput: !!input && document.activeElement === input, options: d ? d.querySelectorAll("li[role=option]").length : 0, keyReachedWindow: true, lastKey: last }; }, DIALOG);
    const reached = (await page.evaluate(() => window.__keyLog.length)) > logBefore;
    await page.keyboard.press("Escape"); await page.waitForTimeout(500);
    const after = await page.evaluate(() => ({ dialogOpen: !!document.querySelector("dialog[open]"), active: (() => { const e = document.activeElement; return e ? { isBody: e === document.body, marked: e.getAttribute("data-probe-focus") === "1" } : null; })() }));
    await page.evaluate(() => document.querySelectorAll("[data-probe-focus]").forEach((e) => e.removeAttribute("data-probe-focus")));
    R.p1.push({ screen: s.name, focusedBefore: before, ...opened, keyReachedWindow: reached, closedByEsc: !after.dialogOpen, focusReturnedToOpener: after.active ? after.active.marked : null, focusOnBodyAfter: after.active ? after.active.isBody : null });
    const r = R.p1.at(-1);
    log(`P1 ${s.name.padEnd(34)} opens ${r.open} focus in search ${r.focusOnInput} options ${r.options} | Esc closes ${r.closedByEsc}, focus back on the opener ${r.focusReturnedToOpener}`);
  }
  // ---- P2 a text field
  await goTo(["Estimate"]);
  const field = page.locator('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]):not([type=button]), textarea').filter({ visible: true }).first();
  if (await field.count()) {
    await field.focus(); await page.keyboard.type("ab"); await page.evaluate(() => document.activeElement.setAttribute("data-probe-focus", "1"));
    const fieldInfo = await page.evaluate(describeActive);
    await page.keyboard.press("Control+k"); await page.waitForTimeout(500);
    const open = await page.evaluate((sel) => !!document.querySelector(sel), DIALOG);
    const prevented = await page.evaluate(() => window.__keyLog.at(-1));
    await page.keyboard.press("Escape"); await page.waitForTimeout(500);
    const back = await page.evaluate(() => ({ marked: document.activeElement?.getAttribute("data-probe-focus") === "1", value: document.activeElement && "value" in document.activeElement ? document.activeElement.value : null }));
    await page.evaluate(() => document.querySelectorAll("[data-probe-focus]").forEach((e) => e.removeAttribute("data-probe-focus")));
    R.p2 = { field: fieldInfo, opens: open, lastKey: prevented, focusBackOnField: back.marked, valueAfter: back.value };
    log(`P2 text field (${fieldInfo.tag} "${fieldInfo.name}") typed "ab": opens ${open}, focus back on the field ${back.marked}, value now "${back.value}"`);
  } else { R.p2 = { skipped: "no visible text field on Estimate" }; log("P2 skipped (no text field)"); }
  // ---- P3 another dialog open
  await goTo(["Drawings"]);
  await page.getByRole("button", { name: /^Project/ }).first().click(); await page.waitForTimeout(600);
  const dlgOpen = await page.evaluate(() => [...document.querySelectorAll("dialog[open]")].map((d) => d.getAttribute("aria-label")));
  const keyLogBefore = await page.evaluate(() => window.__keyLog.length);
  await page.keyboard.press("Control+k"); await page.waitForTimeout(500);
  const p3 = await page.evaluate(([sel, n]) => ({ paletteOpen: !!document.querySelector(sel), dialogsOpen: [...document.querySelectorAll("dialog[open]")].map((d) => d.getAttribute("aria-label")), keyReachedWindow: window.__keyLog.length > n }), [DIALOG, keyLogBefore]);
  await page.keyboard.press("Escape"); await page.waitForTimeout(400);
  R.p3 = { dialogBefore: dlgOpen, ...p3 };
  log(`P3 Ctrl+K inside the open dialog ${JSON.stringify(dlgOpen)}: palette opens ${p3.paletteOpen}; the key reached the window handler ${p3.keyReachedWindow}; dialogs open now ${JSON.stringify(p3.dialogsOpen)}`);
  // ---- P4 semantics and keys
  await goTo(["Takeoff"]);
  await page.keyboard.press("Control+k"); await page.waitForTimeout(500);
  const cdp = await context.newCDPSession(page); await cdp.send("Accessibility.enable");
  const ax = (await cdp.send("Accessibility.getFullAXTree")).nodes.filter((n) => !n.ignored && ["combobox", "listbox", "option", "status", "dialog"].includes(n.role?.value));
  const axSummary = { combobox: ax.filter((n) => n.role.value === "combobox").map((n) => n.name?.value), listbox: ax.filter((n) => n.role.value === "listbox").map((n) => n.name?.value), optionCount: ax.filter((n) => n.role.value === "option").length, firstOptionNames: ax.filter((n) => n.role.value === "option").slice(0, 3).map((n) => n.name?.value), dialog: ax.filter((n) => n.role.value === "dialog").map((n) => n.name?.value) };
  const active = () => page.evaluate((sel) => { const i = document.querySelector(sel + " input[role=combobox]"); const id = i?.getAttribute("aria-activedescendant"); const opts = [...document.querySelectorAll(sel + " li[role=option]")]; return { activedescendant: id ?? null, index: id ? opts.findIndex((o) => o.id === id) : -1, count: opts.length, expanded: i?.getAttribute("aria-expanded") ?? null, caret: i ? i.selectionStart : null }; }, DIALOG);
  const keys = {};
  keys.start = await active();
  await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowDown"); keys.afterDownDown = await active();
  await page.keyboard.press("ArrowUp"); keys.afterUp = await active();
  await page.keyboard.press("End"); keys.afterEnd = await active();
  await page.keyboard.press("Home"); keys.afterHome = await active();
  await page.keyboard.press("PageDown"); keys.afterPageDown = await active();
  for (let i = 0; i < 40; i++) await page.keyboard.press("ArrowDown"); keys.afterFortyDown = await active();
  await page.keyboard.press("ArrowDown"); keys.afterOneMoreDown = await active();
  for (let i = 0; i < 60; i++) await page.keyboard.press("ArrowUp"); keys.afterManyUp = await active();
  await page.keyboard.type("zzzz"); await page.waitForTimeout(300);
  keys.noMatch = { ...(await active()), status: await page.evaluate((sel) => document.querySelector(sel + " [role=status]")?.textContent ?? null, DIALOG) };
  await page.screenshot({ path: join(capDir, `${vp.name}-p4-no-match.png`) });
  await page.keyboard.press("Escape"); await page.waitForTimeout(400);
  R.p4 = { ax: axSummary, keys };
  log(`P4 AX ${JSON.stringify(axSummary)}`);
  log(`P4 keys: start ${keys.start.index}/${keys.start.count}; Down,Down ${keys.afterDownDown.index}; Up ${keys.afterUp.index}; End ${keys.afterEnd.index} (caret ${keys.afterEnd.caret}); Home ${keys.afterHome.index}; PageDown ${keys.afterPageDown.index}; 40 Down ${keys.afterFortyDown.index}; one more ${keys.afterOneMoreDown.index} (no wrap if equal); many Up ${keys.afterManyUp.index}; no match: expanded ${keys.noMatch.expanded}, options ${keys.noMatch.count}, status "${(keys.noMatch.status || "").slice(0, 60)}"`);
  // ---- P5 focus after running a command
  const runCmd = async (query, label) => {
    await goTo(["Drawings"]);
    await page.getByRole("button", { name: "Drawings", exact: true }).first().focus();
    await page.keyboard.press("Control+k"); await page.waitForTimeout(400);
    await page.keyboard.type(query); await page.waitForTimeout(250);
    const first = await page.evaluate((sel) => document.querySelector(sel + " li[role=option]")?.textContent ?? null, DIALOG);
    await page.keyboard.press("Enter"); await page.waitForTimeout(900);
    const st = await page.evaluate(([w, d]) => ({ active: (() => { const e = document.activeElement; return e ? { tag: e.tagName.toLowerCase(), name: (e.getAttribute("aria-label") || e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40), isBody: e === document.body, insideDialog: !!e.closest("dialog") } : null; })(), dialogs: [...document.querySelectorAll("dialog[open]")].map((x) => x.getAttribute("aria-label")) }), [null, null]);
    const loc = await page.evaluate(where);
    R.p5.push({ command: label, typed: query, firstResult: first, ...st, where: loc });
    log(`P5 "${query}" -> "${(first || "").slice(0, 44)}": screen ${JSON.stringify(loc)}, dialogs ${JSON.stringify(st.dialogs)}, focus ${st.active ? `${st.active.tag} "${st.active.name}"${st.active.isBody ? " (BODY: place lost)" : ""}` : "none"}`);
    if (st.dialogs.length) { await page.keyboard.press("Escape"); await page.waitForTimeout(400); }
  };
  await runCmd("measure", "a screen (Takeoff: Measure)");
  await runCmd("quantities", "a screen (Takeoff: Quantities & components)");
  await runCmd("costs", "a screen (Estimate: Costs & pricing)");
  await runCmd("settings", "Open Settings");
  await runCmd("keyboard shortcuts", "Show keyboard shortcuts");
  await page.screenshot({ path: join(capDir, `${vp.name}-p5-after-shortcuts.png`) }).catch(() => {});
  // ---- P6 the list against behaviour
  await goTo(["Drawings"]);
  await page.getByRole("button", { name: "Drawings", exact: true }).first().focus();
  await page.keyboard.press("Control+k"); await page.waitForTimeout(400);
  await page.keyboard.type("keyboard shortcuts"); await page.keyboard.press("Enter"); await page.waitForTimeout(500);
  const listRows = await page.evaluate(() => [...document.querySelectorAll("dialog[open] table.command-palette-keys tr")].map((r) => [r.querySelector("th")?.textContent?.trim(), r.querySelector("td")?.textContent?.trim()]));
  await page.screenshot({ path: join(capDir, `${vp.name}-p6-shortcut-list.png`) });
  await page.keyboard.press("Escape"); await page.waitForTimeout(500);
  const digits = [];
  for (const d of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"]) {
    await goTo(["Drawings"]);
    await page.getByRole("button", { name: "Drawings", exact: true }).first().focus();
    await page.keyboard.press(d); await page.waitForTimeout(500);
    digits.push({ key: d, ...(await page.evaluate(where)) });
  }
  const sig = () => page.evaluate(() => ({ ...(() => ({ main: document.querySelector(".workflow-main-tabs button[aria-current], .workflow-nav button.workflow-checks[aria-current]")?.textContent?.trim() ?? null, sub: document.querySelector(".workflow-context button[aria-current]")?.textContent?.trim() ?? null }))(), pressed: [...document.querySelectorAll("button[aria-pressed=true]")].filter((b) => b.getClientRects().length).map((b) => (b.getAttribute("aria-label") || b.textContent || "").trim().replace(/\s+/g, " ").slice(0, 24)), dialogs: document.querySelectorAll("dialog[open]").length }));
  const letters = [];
  const known = "lacKrebnmso".toLowerCase().split("");
  await goTo(["Takeoff"]);
  const snapBtn = page.locator("button[aria-pressed]").filter({ hasText: /snap/i }).first();
  for (const k of ["l", "a", "c", "k", "r", "e", "b", "n", "m", "s", "o"]) {
    await goTo(["Drawings"]); await page.getByRole("button", { name: "Drawings", exact: true }).first().focus();
    await page.keyboard.press(k); await page.waitForTimeout(450);
    letters.push({ key: k, listed: true, ...(await sig()) });
  }
  const unlisted = [];
  for (const k of "dfghijpqtuvwxyz?/.,;".split("")) {
    await goTo(["Takeoff"]); await page.getByRole("button", { name: "Takeoff", exact: true }).first().focus();
    const b = await sig(); await page.keyboard.press(k); await page.waitForTimeout(250); const a = await sig();
    if (JSON.stringify(a) !== JSON.stringify(b)) unlisted.push({ key: k, before: b, after: a });
  }
  R.p6 = { listRows, digits, letters, unlistedKeysThatChangedSomething: unlisted };
  log(`P6 the list has ${listRows.length} rows: ${listRows.map((r) => r[0]).join(" | ")}`);
  log(`P6 digits -> ${digits.map((d) => `${d.key}:${d.main}${d.sub ? ">" + d.sub : ""}`).join("  ")}`);
  log(`P6 listed letters (no locked scale) -> ${letters.map((l) => `${l.key}:${l.main}>${l.sub}[${l.pressed.join("+")}]`).join("  ")}`);
  log(`P6 other keys that changed something: ${unlisted.length ? JSON.stringify(unlisted.map((u) => u.key)) : "none (21 keys tried)"}`);
  // ---- P7 discoverable labels
  await goTo(["Takeoff"]);
  R.p7 = await page.evaluate(() => {
    const hint = /\((?:[A-Z]|Ctrl\+[A-Z]|Esc|Enter|Delete|Shift[^)]*)\)|\b(?:press|key)\s+[A-Z]\b/;
    const buttons = [...document.querySelectorAll("button, [role=button], summary, a[href]")].filter((b) => b.getClientRects().length);
    const withHint = buttons.filter((b) => hint.test(b.getAttribute("title") || "") || hint.test(b.getAttribute("aria-label") || "") || b.querySelector("kbd")).map((b) => ({ name: (b.getAttribute("aria-label") || b.textContent || "").trim().replace(/\s+/g, " ").slice(0, 36), title: (b.getAttribute("title") || "").slice(0, 70), kbd: !!b.querySelector("kbd") }));
    const canvases = [...document.querySelectorAll("canvas, [role=application], [data-testid*=canvas]")].filter((c) => c.getClientRects().length).map((c) => ({ tag: c.tagName.toLowerCase(), tabindex: c.getAttribute("tabindex"), label: (c.getAttribute("aria-label") || "").slice(0, 80), description: (c.getAttribute("aria-description") || c.getAttribute("aria-describedby") || "").slice(0, 120) }));
    return { visibleControls: buttons.length, controlsWithAKeyHint: withHint, ariaKeyshortcutsCount: document.querySelectorAll("[aria-keyshortcuts]").length, canvases };
  });
  log(`P7 Takeoff: ${R.p7.visibleControls} controls, ${R.p7.controlsWithAKeyHint.length} with a key hint in title/aria-label/kbd (${R.p7.controlsWithAKeyHint.map((c) => c.name + (c.kbd ? " [kbd]" : "")).join("; ")}), aria-keyshortcuts ${R.p7.ariaKeyshortcutsCount}; canvases: ${JSON.stringify(R.p7.canvases)}`);
  R.browserErrors = errors;
  out.results.push(R);
  await context.close();
}
await browser.close();
out.finishedAt = new Date().toISOString();
writeFileSync(join(here, `palette-keyboard-${tag}.json`), asciiJson(out) + "\n", "ascii");
console.log("wrote palette-keyboard-" + tag + ".json");
