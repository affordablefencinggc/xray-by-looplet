#!/usr/bin/env node
/**
 * Standing smoke gate over every screen (register row Q-02).
 *
 * Opens the app, then walks every screen it offers with real clicks: each main workflow tab, each workspace tool under it, and
 * every sub-tab set that appears on those screens, to any depth. On each screen it fails on: an uncaught page error, a console
 * error that is not a known harmless line, a response of 500 or above, a screen that shows almost no text or an application
 * error message, and horizontal overflow. It only opens screens; it never presses a button that changes or discards something.
 * It writes a PNG of every screen and a JSON result, and exits non-zero on any problem.
 *
 *   node scripts/smoke-all-screens.mjs --url http://127.0.0.1:8080/ --out proof/some-run [--viewports 1280x800,834x1112] [--drawing plan.svg] [--sheets]
 *
 * With --drawing the plan is opened through the real Open drawing chooser first, so the screens are walked with a source loaded as well
 * as with an empty project.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { MAIN_NAV, TOOLS_NAV, groupKey, isBenignConsole, isSafeToOpen, newGroups, screenProblem, slug, summarise } from "./smoke-screens-lib.mjs";

const arg = (name, fallback) => { const i = process.argv.indexOf("--" + name); return i < 0 ? fallback : process.argv[i + 1]; };
const flag = (name) => process.argv.includes("--" + name);
const url = arg("url", "http://127.0.0.1:8080/");
const outDir = resolve(arg("out", "smoke-screens-out"));
const viewports = arg("viewports", "1280x800,834x1112").split(",").map((v) => { const [width, height] = v.split("x").map(Number); return { name: `${width}x${height}`, width, height }; });
const drawing = arg("drawing", null);
const MAX_DEPTH = 4, SETTLE_MS = 1100;
mkdirSync(outDir, { recursive: true });

/** Labelled navigation groups and button groups made of toggles, as the person sees them on this screen. */
const readGroups = (page) => page.evaluate(() => {
  // Not inside a closed <details>: its content is not on screen however the layout reports it.
  const visible = (el) => !!(el.offsetParent || el.getClientRects().length) && getComputedStyle(el).visibility !== "hidden" && !el.closest("details:not([open])");
  // Settings toggles (a cut-list source, a schedule layout, a stock length) share aria-pressed with tabs but change data. Only groups
  // that say they are views, tabs or workspaces are walked.
  const TAB_GROUP = /\b(views?|tabs?|workspaces?)\b/i;
  const text = (b) => (b.getAttribute("aria-label") || b.textContent || "").trim().replace(/\s+/g, " ");
  const groups = [], seen = new Set();
  const add = (container, label) => {
    if (seen.has(container)) return;
    // A sub-tab set is made of toggles (aria-pressed, aria-selected or role=tab). A plain action button that happens to sit in the same
    // group, such as "+ Level", is not a tab and is never pressed. The two top levels are plain navigation, so all their buttons count.
    const top = label === "Main workflow" || label === "Workspace tools";
    const tabLike = (b) => top || b.hasAttribute("aria-pressed") || b.hasAttribute("aria-selected") || b.getAttribute("role") === "tab";
    const buttons = [...container.querySelectorAll("button")].filter((b) => visible(b) && !b.disabled && text(b) && tabLike(b)).map(text);
    if (buttons.length >= 1) { seen.add(container); groups.push({ label, buttons }); }
  };
  for (const nav of document.querySelectorAll("nav[aria-label], [role=tablist], [role=group][aria-label]")) {
    if (!visible(nav)) continue;
    const label = nav.getAttribute("aria-label") || "tabs";
    if (nav.matches("[role=group]") && !TAB_GROUP.test(label)) continue;
    add(nav, label);
  }
  return groups.map((g) => ({ ...g, key: g.label + "|" + g.buttons.join("|") }));
});

const results = [];
for (const vp of viewports) {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  let pending = [];
  page.on("pageerror", (e) => pending.push("uncaught page error: " + String(e.message).slice(0, 300)));
  page.on("console", (m) => { if (m.type() === "error" && !isBenignConsole(m.text())) pending.push("console error: " + m.text().slice(0, 300)); });
  page.on("response", (r) => { if (r.status() >= 500) pending.push(`response ${r.status()} ${r.url().replace(/^https?:\/\/[^/]+/, "").slice(0, 120)}`); });
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 180_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 180_000 });
  await page.waitForTimeout(2000);
  if (drawing) {
    const file = resolve(drawing);
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click({ force: true })]);
    await chooser.setFiles(file);
    await page.waitForFunction(async () => { const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState(); return s.activePlanBinary !== null && s.lastSavedJobRevision === s.job.revision && s.persistenceError === null; }, null, { timeout: 60_000 });
    await page.waitForTimeout(1500);
  }
  pending = [];
  let n = 0;
  const visited = new Set();

  async function record(path) {
    await page.waitForTimeout(SETTLE_MS);
    const bodyText = await page.evaluate(() => document.body.innerText);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const problems = [...pending]; pending = [];
    const text = screenProblem({ bodyText });
    if (text) problems.push(text);
    if (overflow > 2) problems.push(`horizontal overflow of ${overflow}px`);
    const file = `${String(++n).padStart(2, "0")}-${slug(path)}.png`;
    mkdirSync(join(outDir, vp.name), { recursive: true });
    await page.screenshot({ path: join(outDir, vp.name, file) });
    results.push({ viewport: vp.name, path: path.join(" > "), bodyChars: bodyText.replace(/\s+/g, " ").trim().length, problems, screenshot: `${vp.name}/${file}` });
    console.log(`[${vp.name}] ${path.join(" > ")}${problems.length ? "  PROBLEMS: " + problems.join(" | ") : ""}`);
  }

  /** A screen that cannot be opened is a failure, not something to skip: after an application crash the navigation is gone. */
  async function cannotOpen(path, error) {
    const problems = [...pending, "could not be opened: " + String(error.message ?? error).split(String.fromCharCode(10))[0].slice(0, 160)]; pending = [];
    const file = `${String(++n).padStart(2, "0")}-${slug(path)}-FAILED.png`;
    mkdirSync(join(outDir, vp.name), { recursive: true });
    await page.screenshot({ path: join(outDir, vp.name, file) }).catch(() => {});
    results.push({ viewport: vp.name, path: path.join(" > "), bodyChars: 0, problems, screenshot: `${vp.name}/${file}` });
    console.log(`[${vp.name}] ${path.join(" > ")}  PROBLEMS: ${problems.join(" | ")}`);
  }

  async function press(label, within) {
    const scope = within ? page.locator(`[aria-label="${within}"]`).first() : page;
    // Tabs are buttons or role=tab buttons; match the visible text or the aria-label exactly.
    await scope.locator(`button:text-is(${JSON.stringify(label)}):visible, button[aria-label=${JSON.stringify(label)}]:visible`).first().click({ timeout: 15_000 });
  }

  async function walkGroups(path, before, depth) {
    if (depth > MAX_DEPTH) return;
    const groups = newGroups(before, await readGroups(page)).filter((g) => g.label !== MAIN_NAV && g.label !== TOOLS_NAV);
    for (const group of groups) {
      for (const label of group.buttons) {
        if (!isSafeToOpen(label)) continue;
        const next = [...path, label], id = next.join(">") + "|" + group.key;
        if (visited.has(id)) continue;
        visited.add(id);
        const prior = await readGroups(page);
        try { await press(label, group.label === "toggle group" || group.label === "tabs" ? null : group.label); } catch (error) { await cannotOpen(next, error); continue; }
        await record(next);
        await walkGroups(next, prior, depth + 1);
      }
    }
  }

  const main = (await readGroups(page)).find((g) => g.label === MAIN_NAV);
  for (const tab of main.buttons) {
    try { await press(tab, MAIN_NAV); } catch (error) { await cannotOpen([tab], error); continue; }
    await record([tab]);
    let tools = (await readGroups(page)).find((g) => g.label === TOOLS_NAV)?.buttons ?? [];
    const afterTab = await readGroups(page);
    await walkGroups([tab], afterTab.filter((g) => g.label === MAIN_NAV || g.label === TOOLS_NAV), 1);
    for (const tool of tools) {
      if (!isSafeToOpen(tool)) continue;
      try { await press(tool, TOOLS_NAV); } catch (error) { await cannotOpen([tab, tool], error); continue; }
      await record([tab, tool]);
      const here = await readGroups(page);
      await walkGroups([tab, tool], here.filter((g) => g.label === MAIN_NAV || g.label === TOOLS_NAV), 1);
    }
  }
  await browser.close();
}

const summary = summarise(results);
writeFileSync(join(outDir, "smoke-screens.json"), JSON.stringify({ url, drawing: drawing ?? null, finishedAt: new Date().toISOString(), viewports: viewports.map((v) => v.name), screens: results, summary }, null, 2) + "\n");

if (flag("sheets")) {
  // Contact sheets so a person can inspect every capture at a readable size: 8 screens per sheet.
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1800, height: 1100 } });
  for (const vp of viewports) {
    const mine = results.filter((r) => r.viewport === vp.name);
    for (let i = 0; i < mine.length; i += 8) {
      const tiles = mine.slice(i, i + 8).map((r) => `<figure><img src="data:image/png;base64,${readFileSync(join(outDir, r.screenshot)).toString("base64")}"/><figcaption>${r.path.replace(/</g, "&lt;")}${r.problems.length ? " - PROBLEMS" : ""}</figcaption></figure>`).join("");
      await page.setContent(`<body style="margin:0;background:#fff;font:13px sans-serif"><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:8px">${tiles}</div><style>figure{margin:0}img{width:100%;border:1px solid #888}figcaption{padding:2px 0}</style></body>`);
      await page.waitForTimeout(400);
      mkdirSync(join(outDir, "sheets"), { recursive: true });
      await page.screenshot({ path: join(outDir, "sheets", `${vp.name}-sheet-${String(i / 8 + 1).padStart(2, "0")}.png`), fullPage: true });
    }
  }
  await browser.close();
}

console.log(`\n${summary.screens} screens visited; ${summary.problems.length} problem(s).`);
for (const problem of summary.problems) console.log("  " + problem);
process.exit(summary.ok ? 0 : 1);
