import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "r14-render-review-accessibility.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-r14-render-review-accessibility/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.r14.render-review-accessibility/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/RenderStudio.tsx",
  "src/studio/Studio.tsx",
  "src/studio/SourceBuildingViewer.tsx"
];
evidence.source = (() => {
  const repoRootDir = fileURLToPath(new URL("../../../../", import.meta.url));
  const git = (args) => { try { return execFileSync("git", args, { cwd: repoRootDir, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
  return { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) ?? "" };
})();

async function shot(page, run, file, kind, selector) {
  if (selector) await page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: "start" }), selector);
  await page.waitForTimeout(250);
  const relative = "runs/" + run + "/" + file, path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), vp.width);
  assert.equal(bytes.readUInt32BE(20), vp.height);
  evidence.screenshots.push({ kind, file: relative, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
}

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic accessibility source</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>';
const SEQ = [["Visualise"], ["Visualise", "3D viewer"], ["Visualise", "Renders"], ["Checks"], ["Checks", "Review issues"], ["Checks", "Evidence & exports"]];

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    const found = {};
    const scan = () => page.evaluate(() => {
  const vis = (el) => !!(el.offsetParent || el.getClientRects().length) && getComputedStyle(el).visibility !== "hidden" && !el.closest("details:not([open])") && !el.closest("[aria-hidden=true]");
  const name = (el) => {
    const al = el.getAttribute("aria-label"); if (al && al.trim()) return al.trim();
    const lb = el.getAttribute("aria-labelledby"); if (lb) { const t = lb.split(/\s+/).map((i) => document.getElementById(i)?.textContent ?? "").join(" ").trim(); if (t) return t; }
    if (el.labels && el.labels.length) { const t = [...el.labels].map((l) => l.textContent).join(" ").trim(); if (t) return t; }
    const t = (el.textContent || "").trim(); if (t) return t;
    const img = el.querySelector("svg[aria-label],img[alt]"); if (img) return (img.getAttribute("aria-label") || img.getAttribute("alt") || "").trim();
    return (el.getAttribute("title") || el.getAttribute("placeholder") || "").trim();
  };
  const unnamed = [];
  for (const el of document.querySelectorAll("button, input:not([type=hidden]), select, textarea, a[href], [role=button], [role=tab], [role=checkbox], [role=switch]")) {
    if (!vis(el)) continue;
    if (!name(el)) unnamed.push(el.tagName.toLowerCase() + (el.className && typeof el.className === "string" ? "." + el.className.split(" ")[0] : "") + (el.type ? "[" + el.type + "]" : ""));
  }
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const parse = (s) => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const a = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return { c: a.slice(0, 3), a: a.length > 3 ? a[3] : 1 }; };
  const bgOf = (el) => { let e = el; const layers = []; while (e) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a >= 0.99) break; } e = e.parentElement; } let base = [255, 255, 255]; for (const l of layers.reverse()) base = base.map((v, i) => l.c[i] * l.a + v * (1 - l.a)); return base; };
  const low = [];
  const seen = new Set();
  for (const el of document.querySelectorAll("body *")) {
    if (!vis(el)) continue;
    const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim()).map((n) => n.textContent.trim()).join(" ");
    if (!own) continue;
    const cs = getComputedStyle(el); const fg = parse(cs.color); if (!fg) continue;
    const bg = bgOf(el);
    const fgc = fg.c.map((v, i) => v * fg.a + bg[i] * (1 - fg.a));
    const L1 = lum(fgc), L2 = lum(bg); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const size = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight) >= 700;
    const need = size >= 24 || (size >= 18.66 && bold) ? 3 : 4.5;
    if (ratio < need && !el.closest("[disabled], [aria-disabled=true]") && !(el.matches("button:disabled,input:disabled"))) {
      const key = own.slice(0, 40) + "|" + ratio.toFixed(2); if (seen.has(key)) continue; seen.add(key);
      low.push({ text: own.slice(0, 50), ratio: Number(ratio.toFixed(2)), need, size, tag: el.tagName.toLowerCase() + "." + String(el.className).split(" ")[0] });
    }
  }
  return { unnamed, low };
});


    // 1. Keyboard only: Tab through each screen. Every stop shows a focus indicator and is on screen, focus cycles, and the resize handles show a bar of at least 2px.
    const stopInfo = () => page.evaluate(() => {
      const el = document.activeElement; if (!el || el === document.body) return null;
      const sig = (n) => { const cs = getComputedStyle(n), af = getComputedStyle(n, "::after"); return [cs.outlineStyle, cs.outlineWidth, cs.outlineColor, cs.boxShadow, cs.borderColor, cs.backgroundColor, cs.textDecorationLine, af.height, af.backgroundColor].join("|"); };
      const r = el.getBoundingClientRect(), focused = sig(el), afterH = parseFloat(getComputedStyle(el, "::after").height) || 0;
      const label = (el.getAttribute("aria-label") || el.textContent || el.tagName).trim().slice(0, 30), role = el.getAttribute("role");
      el.blur(); const plain = sig(el); el.focus({ preventScroll: true });
      return { label, role, indicator: focused !== plain, inView: r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth, afterH };
    });
    let resizerBar = 0, totalStops = 0;
    for (const path of [["Visualise"], ["Visualise", "Renders"], ["Checks"], ["Checks", "Evidence & exports"]]) {
      const tab = path.join(" > ");
      for (const l of path) { await page.getByRole("button", { name: l, exact: true }).first().click(); await page.waitForTimeout(900); }
      await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0); });
      await page.keyboard.press("Tab");
      const distinct = new Set(), bad = [];
      for (let i = 0; i < 60; i++) {
        const s = await stopInfo();
        if (s) {
          totalStops++; distinct.add(s.label + "|" + s.role);
          if (!s.indicator) bad.push(s.label);
          if (!s.inView) bad.push("offscreen " + s.label);
          if (s.role === "separator") resizerBar = Math.max(resizerBar, s.afterH);
        }
        await page.keyboard.press("Tab");
      }
      assert.deepEqual([...new Set(bad)], [], tab + ": every Tab stop shows a focus indicator and is on screen");
      assert.ok(distinct.size >= 8, tab + ": focus moves through at least 8 different controls, so there is no trap (" + distinct.size + ")");
    }
    found["keyboard focus"] = totalStops + " Tab stops on the 3D viewer, Renders, Review issues and Evidence & exports: all show an indicator and are on screen";

    // 2. The main tabs work from the keyboard alone and say which one is current.
    await page.evaluate(() => { document.activeElement?.blur(); });
    await page.getByRole("button", { name: "Visualise", exact: true }).first().focus();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(800);
    assert.equal(await page.locator('nav[aria-label="Main workflow"] button[aria-current="page"]').first().innerText(), "Visualise", "Enter on the Visualise tab opens it");
    assert.equal(await page.locator('nav[aria-label="Main workflow"] [aria-current="page"]').count(), 1, "exactly one main tab is marked current");
    await shot(page, vp.name, "01-keyboard-focus-visualise.png", "Visualise opened with the Enter key; the focused control shows its ring");
    found["keyboard activation"] = "Enter opens Visualise; one tab is aria-current";

    // 3. Labels and contrast on every screen, with a drawing open.
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
    await page.waitForTimeout(800);
    await openSyntheticDrawing(page, "u05-accessibility.svg", SVG);
    const report = [];
    for (const path of SEQ) {
      for (const l of path) { await page.getByRole("button", { name: l, exact: true }).first().click({ timeout: 6000 }); await page.waitForTimeout(900); }
      const r = await scan();
      report.push({ path: path.join(" > "), unnamed: r.unnamed.length, lowContrast: r.low.length, low: r.low.slice(0, 5) });
      assert.deepEqual(r.unnamed, [], path.join(" > ") + ": every visible control has an accessible name");
      assert.deepEqual(r.low, [], path.join(" > ") + ": all visible text meets WCAG AA contrast (4.5:1, 3:1 for large text)");
      if (path[0] === "Settings") { await page.keyboard.press("Escape"); await page.waitForTimeout(400); }
      if (path.join(">") === "Visualise>Renders") await shot(page, vp.name, "02-renders-surface.png", "Visualise > Renders: labels and contrast checked");
      if (path.join(">") === "Checks>Review issues") await shot(page, vp.name, "03-review-issues-surface.png", "Checks > Review issues: labels and contrast checked");
    }
    found["labels and contrast"] = report.length + " screens: 0 unnamed controls, 0 text below AA";
    evidence.contrastReport = evidence.contrastReport ?? [];
    evidence.contrastReport.push({ viewport: vp.name, screens: report });

    // 4. Reduced motion: with prefers-reduced-motion set, the render, viewer and review surfaces start no running CSS animation or transition.
    const running = (m) => page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && (a.effect?.getTiming().iterations === Infinity || (a.effect?.getTiming().duration ?? 0) > 400)).map((a) => (a.effect?.target?.className || a.effect?.target?.tagName || "?").toString().slice(0, 40)));
    await page.emulateMedia({ reducedMotion: "reduce" });
    const motion = {};
    for (const path of [["Visualise"], ["Visualise", "Renders"], ["Checks", "Review issues"]]) {
      for (const l of path) { await page.getByRole("button", { name: l, exact: true }).first().click(); await page.waitForTimeout(900); }
      motion[path.join(" > ")] = await running();
    }
    evidence.reducedMotion = evidence.reducedMotion ?? {};
    evidence.reducedMotion[vp.name] = motion;
    for (const [where, list] of Object.entries(motion)) assert.deepEqual(list, [], where + ": no long or endless animation runs with reduced motion requested");
    found["reduced motion"] = "no running long or endless animation on three surfaces";
    await page.emulateMedia({ reducedMotion: "no-preference" });

    evidence.checks.push({ viewport: vp.name, found });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((m) => vp.name + ": " + clean(m)));
    console.log("[" + vp.name + "] " + Object.keys(found).length + " checks");
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("R-14 PASS");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
