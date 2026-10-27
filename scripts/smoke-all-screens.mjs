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
 *                                      [--states empty,drawing,design,priced,traced] [--dialogs] [--trace-pdf plan.pdf]
 *
 * With --drawing the plan is opened through the real Open drawing chooser first, so the screens are walked with a source loaded as well
 * as with an empty project. --states walks the app in several states, each in a fresh browser profile, so screens that only render with data
 * are reached: design (the demonstration design loaded, its material register synced, a drawing set issued), priced (a price book, priced
 * lines and an issued quote), traced (a plan traced into a 3D model) and drawing (needs --drawing). Setting a state up presses buttons that
 * change data, on purpose, in that throwaway profile; the walk itself still never does. A state that cannot be set up fails the run.
 * The priced state uses the module URLs of the dev server, so it needs the dev server (the gate is not run against a built bundle). --dialogs
 * also opens the header and bottom dialogs (Project, MCP, Commands, Settings, Live assistant, Diagnostics), walks their own tabs and closes them.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { DIALOG_OPENERS, MAIN_NAV, TOOLS_NAV, groupKey, isBenignConsole, isSafeToOpen, looseText, newGroups, parseStates, screenProblem, setupFailure, slug, summarise, summariseByState } from "./smoke-screens-lib.mjs";

const arg = (name, fallback) => { const i = process.argv.indexOf("--" + name); return i < 0 ? fallback : process.argv[i + 1]; };
const flag = (name) => process.argv.includes("--" + name);
const url = arg("url", "http://127.0.0.1:8080/");
const outDir = resolve(arg("out", "smoke-screens-out"));
const viewports = arg("viewports", "1280x800,834x1112").split(",").map((v) => { const [width, height] = v.split("x").map(Number); return { name: `${width}x${height}`, width, height }; });
const drawing = arg("drawing", null);
const states = parseStates(arg("states", null), { drawing });
const withDialogs = flag("dialogs");
const tracePdf = resolve(arg("trace-pdf", "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf"));
const MAX_DEPTH = 4, SETTLE_MS = 1100;
mkdirSync(outDir, { recursive: true });

/** Labelled navigation groups and button groups made of toggles, as the person sees them on this screen. */
const readGroups = (page) => page.evaluate(() => {
  // Not inside a closed <details>: its content is not on screen however the layout reports it.
  const visible = (el) => !!(el.offsetParent || el.getClientRects().length) && getComputedStyle(el).visibility !== "hidden" && !el.closest("details:not([open])");
  // Settings toggles (a cut-list source, a schedule layout, a stock length) share aria-pressed with tabs but change data. Only groups
  // that say they are views, tabs or workspaces are walked.
  const TAB_GROUP = /\b(views?|tabs?|workspaces?)\b/i;
  const text = (b) => (b.getAttribute("aria-label") || Array.from(b.childNodes, (n) => n.textContent).join(" ") || "").trim().replace(/\s+/g, " ");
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

const named = (page, label, exact = true) => page.getByRole("button", { name: label, exact }).first();
/** Each setup puts data on the screens by real clicks (and, for the price book, the app's own functions in the page) in a fresh profile. */
const SETUPS = {
  empty: async () => {},
  drawing: async (page) => {
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click({ force: true })]);
    await chooser.setFiles(resolve(drawing));
    await page.waitForFunction(async () => { const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState(); return s.activePlanBinary !== null && s.lastSavedJobRevision === s.job.revision && s.persistenceError === null; }, null, { timeout: 60_000 });
    await page.waitForTimeout(1500);
  },
  design: async (page) => {
    await named(page, "Design").click(); await page.waitForTimeout(1200);
    await named(page, "Architectural workspace").click(); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(2500);
    await page.getByRole("button", { name: "Materials & cost" }).click(); await page.locator("section.arch-assembly").waitFor({ timeout: 30_000 });
    await page.getByRole("button", { name: "Sync to project material register" }).click();
    await page.getByRole("button", { name: "Confirm design change" }).click();
    await page.getByText(/added, .* updated, .* retired/).first().waitFor({ timeout: 60_000 });
    await named(page, "Drawing sheets").click(); await page.waitForTimeout(1200);
    await page.getByText(/^Issue a drawing set/).first().click(); await page.waitForTimeout(600);
    const issue = page.locator("details", { hasText: "Issue purpose" }).last();
    await issue.locator('input[type="checkbox"]').first().check();
    await page.getByRole("button", { name: "Review issue" }).click();
    const review = page.locator('[aria-label="Review drawing issue"]'); await review.waitFor({ timeout: 30_000 });
    const [download] = await Promise.all([page.waitForEvent("download", { timeout: 90_000 }), review.getByRole("button", { name: "Export issue PDF" }).click()]);
    await download.path(); await page.waitForTimeout(1500);
  },
  priced: async (page) => {
    await page.evaluate(async () => {
      const pb = await import("/src/studio/pricing/priceBooks.ts"), qp = await import("/src/studio/pricing/quotePdf.ts"), st = await import("/src/studio/store.ts");
      const jobId = st.useStudio.getState().job.id;
      const rates = (effectiveDate, rate, sha) => ({ metadata: { supplier: "Synthetic supplier", currency: "AUD", amountDecimals: 2, taxBasis: "exclusive", taxPercent: 10, effectiveDate, sourceReference: "Synthetic fixture" },
        source: { fileName: "synthetic-rates.csv", sizeBytes: 100, sha256: sha.repeat(64), delimiter: ",", headers: ["Code", "Description", "Unit", "Rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } },
        rows: [{ sourceLine: 2, stockCode: "SYN-1", description: "Synthetic post", unit: "ea", rate }, { sourceLine: 3, stockCode: "SYN-2", description: "Synthetic rail", unit: "m", rate: Math.round(rate) / 4 }] });
      // Each step is saved on its own, as the app saves them: the saved revision moves on by one each time.
      const step = (make) => { const session = pb.readBrowserPriceBooks(jobId); return pb.persistPriceBooks(localStorage, session, make(session.value)).value; };
      let lib = step((v) => pb.appendPriceBookRevision(v, rates("2026-09-23", 18.5, "c"), "Synthetic rates", null));
      const bookId = lib.books[0].id;
      lib = step((v) => pb.addPricedLine(v, bookId, 1, 2, "10"));
      lib = step((v) => pb.addPricedLine(v, bookId, 1, 3, "24.5"));
      lib = step((v) => qp.issueQuote(v, { from: "Synthetic Builder", customer: "Synthetic customer", siteAddress: "1 Synthetic Street", reference: "Q-SMOKE-1", validDays: 30, notes: "" }, null, new Date()));
      step((v) => pb.appendPriceBookRevision(v, rates("2026-10-01", 21, "d"), "Synthetic rates", bookId));
    });
    await named(page, "Estimate").click(); await page.waitForTimeout(1500);
  },
  traced: async (page) => {
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click({ force: true })]);
    await chooser.setFiles(tracePdf); await page.waitForTimeout(3500);
    await named(page, "Visualise").click();
    await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
    await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 170_000 });
    await page.waitForSelector("section.live-wireframe canvas", { timeout: 60_000 }); await page.waitForTimeout(1800);
  },
};

const results = [], allSkipped = [];
for (const vp of viewports) for (const state of states) {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
  // Pointer lock confines a real mouse; refuse it so an automated run never grabs the owner's cursor.
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = await context.newPage();
  let pending = [];
  page.on("pageerror", (e) => pending.push("uncaught page error: " + String(e.message).slice(0, 300)));
  page.on("console", (m) => { if (m.type() === "error" && !isBenignConsole(m.text())) pending.push("console error: " + m.text().slice(0, 300)); });
  page.on("response", (r) => { if (r.status() >= 500) pending.push(`response ${r.status()} ${r.url().replace(/^https?:\/\/[^/]+/, "").slice(0, 120)}`); });
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 180_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 180_000 });
  await page.waitForTimeout(2000);
  try { await SETUPS[state](page); }
  catch (error) {
    const failure = { viewport: vp.name, ...setupFailure(state, error), bodyChars: 0, screenshot: "" };
    const file = `00-${state}-SETUP-FAILED.png`;
    mkdirSync(join(outDir, vp.name, state), { recursive: true });
    await page.screenshot({ path: join(outDir, vp.name, state, file) }).catch(() => {});
    failure.screenshot = `${vp.name}/${state}/${file}`;
    results.push(failure);
    console.log(`[${vp.name}/${state}] ${failure.problems[0]}`);
    await browser.close();
    continue;
  }
  pending = [];
  let n = 0;
  const visited = new Set(), skipped = [];

  async function record(path) {
    await page.waitForTimeout(SETTLE_MS);
    const bodyText = await page.evaluate(() => document.body.innerText);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const problems = [...pending]; pending = [];
    const text = screenProblem({ bodyText });
    if (text) problems.push(text);
    if (overflow > 2) problems.push(`horizontal overflow of ${overflow}px`);
    const file = `${String(++n).padStart(2, "0")}-${slug(path)}.png`;
    mkdirSync(join(outDir, vp.name, state), { recursive: true });
    await page.screenshot({ path: join(outDir, vp.name, state, file) });
    results.push({ viewport: vp.name, state, path: path.join(" > "), bodyChars: bodyText.replace(/\s+/g, " ").trim().length, problems, screenshot: `${vp.name}/${state}/${file}` });
    console.log(`[${vp.name}/${state}] ${path.join(" > ")}${problems.length ? "  PROBLEMS: " + problems.join(" | ") : ""}`);
  }

  /** A screen that cannot be opened is a failure, not something to skip: after an application crash the navigation is gone. */
  async function cannotOpen(path, error) {
    const problems = [...pending, "could not be opened: " + String(error.message ?? error).split(String.fromCharCode(10))[0].slice(0, 160)]; pending = [];
    const file = `${String(++n).padStart(2, "0")}-${slug(path)}-FAILED.png`;
    mkdirSync(join(outDir, vp.name, state), { recursive: true });
    await page.screenshot({ path: join(outDir, vp.name, state, file) }).catch(() => {});
    results.push({ viewport: vp.name, state, path: path.join(" > "), bodyChars: 0, problems, screenshot: `${vp.name}/${state}/${file}` });
    console.log(`[${vp.name}/${state}] ${path.join(" > ")}  PROBLEMS: ${problems.join(" | ")}`);
  }

  async function press(label, within) {
    const scope = within ? page.locator(`[aria-label="${within}"]`).first() : page;
    // Tabs are buttons or role=tab buttons; match the visible text or the aria-label exactly. A tab with a count badge ("Logs 35") has no
    // whitespace between its parts in the DOM, so when the exact match finds nothing the label is matched with the spaces optional.
    const exact = scope.locator(`button:text-is(${JSON.stringify(label)}):visible, button[aria-label=${JSON.stringify(label)}]:visible`);
    const target = (await exact.count()) ? exact.first() : scope.locator("button:visible", { hasText: looseText(label) }).first();
    await target.click({ timeout: 15_000 });
  }

  async function walkGroups(path, before, depth) {
    if (depth > MAX_DEPTH) return;
    const groups = newGroups(before, await readGroups(page)).filter((g) => g.label !== MAIN_NAV && g.label !== TOOLS_NAV);
    for (const group of groups) {
      // An earlier press on this screen can replace the view (pressing Source annotations unmounts the architectural workspace tabs listed beside it).
      // A group that is no longer on the screen is not a failure; the same tabs are walked again on the path that shows them.
      if (!(await readGroups(page)).some((g) => g.key === group.key)) { skipped.push({ viewport: vp.name, state, path: path.join(" > "), group: group.label }); continue; }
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

  /** Opens each header and bottom dialog, records it, walks its own tabs, and closes it again; a dialog that cannot be closed is a failure. */
  async function walkDialogs() {
    for (const label of DIALOG_OPENERS) {
      if (!isSafeToOpen(label)) continue;
      // The button is found by its accessible name or by its visible text: a bar toggle can say "Expand workspace diagnostics" and show "Diagnostics".
      const named = new RegExp("^\\s*" + label), path = ["dialog", label];
      const opener = page.getByRole("button", { name: named }).or(page.locator("button", { hasText: named })).locator("visible=true").first();
      if (!(await opener.count())) { await cannotOpen(path, Error("the button is not on the screen")); continue; }
      const before = await readGroups(page), buttonsBefore = await visibleButtons();
      try { await opener.click({ timeout: 15_000 }); } catch (error) { await cannotOpen(path, error); continue; }
      await record(path);
      await walkGroups(path, before, 1);
      await closeOverlay(opener, path, buttonsBefore);
    }
  }
  /** The labels of the buttons inside the window now (a drawer parked off screen does not count), so a Close button that a dialog added can be told from the ones the screen already had. */
  const visibleButtons = () => page.evaluate(() => [...document.querySelectorAll("button")].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight; }).map((b) => (b.getAttribute("aria-label") || b.textContent || "").trim().replace(/\s+/g, " ")));
  async function closeOverlay(opener, path, buttonsBefore) {
    const reachable = async () => page.locator(`[aria-label="${MAIN_NAV}"] button:visible`).first().click({ trial: true, timeout: 3000 }).then(() => true, () => false);
    // Escape first: a modal covers its own opener, so clicking the opener again would only wait. A bar that toggles (Live assistant, Diagnostics) is still
    // expanded afterwards, and with the modal gone its opener can be pressed again.
    await page.keyboard.press("Escape"); await page.waitForTimeout(600);
    if ((await opener.getAttribute("aria-expanded").catch(() => null)) === "true") { await opener.click({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(600); }
    // A drawer such as Settings can stay open after Escape without covering the navigation: press the Close button the dialog itself added, if there is one.
    let settled = false;
    for (let attempt = 0; attempt < 3; attempt++) {
      const added = (await visibleButtons()).filter((label) => !buttonsBefore.includes(label) && /^(close|done)\b/i.test(label));
      // The drawer can still be sliding when this runs, so the first empty look is repeated once before it is believed.
      if (!added.length) { if (attempt === 0 && !settled) { settled = true; await page.waitForTimeout(800); attempt = -1; continue; } break; }
      const closer = page.locator(`button[aria-label=${JSON.stringify(added[0])}]:visible`).or(page.locator("button:visible", { hasText: looseText(added[0]) })).first();
      await closer.click({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(600);
    }
    if (!(await reachable())) await cannotOpen([...path, "close"], Error("the dialog could not be closed, so the screens behind it cannot be reached"));
  }

  const main = (await readGroups(page)).find((g) => g.label === MAIN_NAV);
  // An application that is gone after its state was set up (a render error unmounted it) has no navigation to walk. That is a failure with the
  // page errors it raised, not a crash of the gate.
  if (!main) await cannotOpen(["main navigation"], Error("the main workflow navigation is not on the screen after the " + state + " state was set up, so nothing can be walked"));
  for (const tab of main?.buttons ?? []) {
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
  if (withDialogs && main) await walkDialogs();
  allSkipped.push(...skipped);
  await browser.close();
}

const summary = summarise(results);
writeFileSync(join(outDir, "smoke-screens.json"), JSON.stringify({ url, drawing: drawing ?? null, states, dialogs: withDialogs, finishedAt: new Date().toISOString(), viewports: viewports.map((v) => v.name), byState: summariseByState(results), skippedGroups: allSkipped, screens: results, summary }, null, 2) + "\n");

if (flag("sheets")) {
  // Contact sheets so a person can inspect every capture at a readable size: 8 screens per sheet.
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1800, height: 1100 } });
  for (const vp of viewports) for (const state of states) {
    const mine = results.filter((r) => r.viewport === vp.name && r.state === state && r.screenshot);
    for (let i = 0; i < mine.length; i += 8) {
      const tiles = mine.slice(i, i + 8).map((r) => `<figure><img src="data:image/png;base64,${readFileSync(join(outDir, r.screenshot)).toString("base64")}"/><figcaption>${r.path.replace(/</g, "&lt;")}${r.problems.length ? " - PROBLEMS" : ""}</figcaption></figure>`).join("");
      await page.setContent(`<body style="margin:0;background:#fff;font:13px sans-serif"><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:8px">${tiles}</div><style>figure{margin:0}img{width:100%;border:1px solid #888}figcaption{padding:2px 0}</style></body>`);
      await page.waitForTimeout(400);
      mkdirSync(join(outDir, "sheets"), { recursive: true });
      await page.screenshot({ path: join(outDir, "sheets", `${vp.name}-${state}-sheet-${String(i / 8 + 1).padStart(2, "0")}.png`), fullPage: true });
    }
  }
  await browser.close();
}

console.log(`\n${summary.screens} screens visited; ${summary.problems.length} problem(s).`);
for (const problem of summary.problems) console.log("  " + problem);
process.exit(summary.ok ? 0 : 1);
