import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { createServer } from "vite";
import { waitForFunctionSource } from "../../../scripts/fast-cdp.mjs";
import { industryDraftKey, updateIndustryDraft } from "../../../src/studio/industries/draftStorage.ts";
import { studyFixture } from "./fixtures.mjs";

if (process.env.XRAY_STRUCTURAL_PROOF_CAPPED !== "1") throw Error("Use the capped proof runner.");
const out = path.resolve(process.argv[2]);
const origin = "http://127.0.0.1:8147";
const milestone = process.env.XRAY_STRUCTURAL_MILESTONE2 ? await import("../2026-12-04-structural-milestone-two/fixtures.mjs") : null;
const fixtureFolder = milestone ? "2026-12-04-structural-milestone-two" : "2026-12-04-structural-studies";
const fixtureURL = origin + "/proof/growth/" + fixtureFolder + "/view.html";
const skill = await readFile(path.join(homedir(), ".agents/skills/multi-view-audit/inject.js"), "utf8");
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const report = { head: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
  start: new Date().toISOString(), auditScriptSha256: digest(skill), observations: [], captures: [], errors: [], external: [] };
const cases = [
  { study: "modal", selector: "[data-modal-result]", texts: ["0.3183099", "0.2546479", "One horizontal direction"] },
  { study: "steel", selector: '[aria-label="Steel utilization result"]', texts: ["Bending", "0.75", "0.25", "ST-24"] },
  { study: "concrete", selector: "[data-s07-result]", texts: ["38.25 kN", "PC-14", "300 mm²", "Synthetic detail drawing"] },
  { study: "materials", selector: "[data-material-method-result]", texts: ["Timber", "TM-2", "R3", "0.66666667", "Applies to this dry assembly"] },
  { study: "connections", selector: "[data-connection-result]", texts: ["CON-1", "M-1", "L-1", "-3.25 kN", "R6"] },
  { study: "foundation", selector: "[data-s10-result]", texts: ["SYN-F1", "100 kPa", "20 kPa", "10 mm", "SYN-GEO-17"] },
  { study: "retaining", selector: '[aria-label="Staged groundwater results"]', texts: ["Cut A", "Cut B", "21 kPa", "-25 kPa", "Synthetic benchmark"] },
];
const refusal = { study: "modal", selector: "[data-modal-error]", texts: ["Bridge", "outside this solver's scope"] };
let server, chrome, browser;

async function inspect(surface, item, device, mode) {
  await surface.getByLabel("Structural worksheet", { exact: true }).selectOption(item.study);
  const result = surface.locator(item.selector);
  await result.waitFor({ state: "visible", timeout: 25000 });
  const content = (await result.innerText()).replace(/\s+/g, " ");
  for (const value of item.texts) assert.ok(content.includes(value), value + " missing in " + content);
  await result.evaluate(node => node.scrollIntoView({ block: "center", behavior: "instant" }));
  const measured = await result.evaluate(node => ({
    width: innerWidth, height: innerHeight, documentWidth: document.documentElement.scrollWidth,
    left: Math.round(node.getBoundingClientRect().left), right: Math.round(node.getBoundingClientRect().right),
  }));
  assert.ok(measured.left >= 0 && measured.right <= measured.width + 1, "Result extends outside its viewport");
  if (item.selector === "[data-modal-result]") {
    const table = await result.evaluate(node => {
      const wrap = node.querySelector('[role="region"]');
      const digits = [...node.querySelectorAll("[data-modal-mode] td")].slice(0,3);
      return { lines: digits.map(cell => { const range = document.createRange(); range.selectNodeContents(cell); return range.getClientRects().length; }),
        hiddenRight: wrap.scrollWidth - wrap.clientWidth, hasCue: Boolean(node.querySelector("[data-scroll-hint]")) };
    });
    assert.deepEqual(table.lines, [1, 1, 1], "A modal number wraps across lines");
    if (table.hiddenRight > 8) assert.equal(table.hasCue, true, "A clipped table needs its lateral scroll cue");
    measured.modalTable = table;
  }
  if (item.study === "connections") {
    const lines = await result.evaluate(node => {
      const cells = [node.querySelector("thead th"), node.querySelector("tbody td:nth-child(2)")];
      return cells.map(cell => {
        const range = document.createRange();
        range.selectNodeContents(cell);
        // React renders the force, its separating space and its unit as distinct text nodes.
        return new Set([...range.getClientRects()].filter(rect => rect.width > 0).map(rect => Math.round(rect.top))).size;
      });
    });
    assert.deepEqual(lines, [1, 1], "Connection header or signed force and unit wrap");
    measured.connectionLines = lines;
  }
  if (item.study === "foundation") assert.doesNotMatch(content, /Table Table/i);
  report.observations.push({ mode, device, study: item.study, text: content, ...measured });
  return result;
}

async function screenshot(session, name) {
  const { data } = await session.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  const bytes = Buffer.from(data, "base64");
  await writeFile(path.join(out, name), bytes);
  report.captures.push({ name, sha256: digest(bytes), width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) });
}

async function isolated(width, height) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 1000, deviceScaleFactor: 1 });
  await context.route(/^https?:\/\//, route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    report.external.push(url.hostname);
    return route.abort("blockedbyclient");
  });
  const page = await context.newPage();
  page.setDefaultTimeout(25000);
  page.on("pageerror", err => report.errors.push(String(err)));
  page.on("console", msg => {
    if (msg.type() === "error" && !/ERR_BLOCKED_BY_CLIENT/.test(msg.text())) report.errors.push(msg.text());
  });
  const session = await context.newCDPSession(page);
  return { context, page, session };
}

async function ready(session) {
  const expression = waitForFunctionSource("!!document.querySelector('[data-hydration-status=ready]')", 75000);
  const reply = await session.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (reply.exceptionDetails) throw Error(reply.exceptionDetails.exception?.description ?? reply.exceptionDetails.text);
}

async function normal(device, width, height, asset = "shear-building") {
  const { context, page, session } = await isolated(width, height);
  try {
    await page.goto(origin);
    await ready(session);
    const project = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
    // Initialise an empty private browser context outside the audit, using the production storage envelope.
    if (milestone) {
      const bytes = await readFile(new URL("../2026-12-04-s13-bar-drawing/SYN-S13-R2.pdf", import.meta.url));
      const saved = await milestone.seedProject(page, bytes);
      assert.equal(saved.id, project);
      report.observations.push({ mode: "fixture PDF readback", device, ...saved });
    }
    const form = milestone ? milestone.studyFixture(project) : studyFixture(asset, project);
    const raw = JSON.stringify(updateIndustryDraft(null, project, "structural", 0, form));
    const key = industryDraftKey(project);
    await context.addInitScript(({ key, raw }) => {
      if (self !== top || localStorage.getItem(key) !== null) return;
      localStorage.setItem(key, raw);
      localStorage.setItem("xray:industry-worksheet:v1", JSON.stringify({ industry: "structural", open: true }));
    }, { key, raw });
    const open = async () => {
      await page.reload();
      await ready(session);
      await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
      await page.locator('[data-draft-industry="structural"][data-draft-save="saved"]').waitFor();
    };
    await open();
    const items = milestone?.cases ?? (asset === "bridge" ? [refusal] : cases);
    for (const item of items) {
      await inspect(page, item, device, "normal Studio");
      if (asset === "bridge") assert.equal(await page.locator("[data-modal-result]").count(), 0);
      await screenshot(session, device + "-" + (asset === "bridge" ? "refusal" : item.study) + ".png");
      if (device === "phone" && item.study === "bar-drawing") {
        const detail = page.locator('[data-s13-mark="B02"]');
        await detail.evaluate(node => node.scrollIntoView({ block: "center", behavior: "instant" }));
        await screenshot(session, "phone-bar-drawing-detail.png");
      }
      if (device === "phone" && item.study === "retaining") {
        const difference = page.locator("[data-retaining-stage-result]").last().locator("p").last();
        assert.match(await difference.innerText(), /-25 kPa/);
        await difference.evaluate(node => node.scrollIntoView({ block: "center", behavior: "instant" }));
        await screenshot(session, "phone-retaining-second-stage.png");
      }
    }
    await open();
    for (const item of items) await inspect(page, item, device, "normal Studio after reload");
    if (milestone) {
      const reread = await milestone.verifyReopenedDrawing(page);
      const before = report.observations.find(row => row.mode === "fixture PDF readback" && row.device === device);
      const { mode: _mode, device: _device, ...expected } = before;
      assert.deepEqual(reread, expected);
      report.observations.push({ mode: "reopened PDF readback", device, ...reread });
    }
    assert.equal(await page.evaluate(key => localStorage.getItem(key), key), raw, "Auditing changed the draft");
    report.observations.push({ mode: "normal Studio", device, storedBytesUnchangedAfterReload: true });
    if (device === "desktop" && asset !== "bridge") {
      await page.evaluate(skill + "; window.__mva.topLevel(false);");
      for (const child of ["phone", "tablet"]) {
        await page.evaluate(child => window.__mva[child](), child);
        const frame = page.locator("iframe").last().contentFrame();
        const notice = frame.getByRole("button", { name: /take over session/i });
        await notice.waitFor({ state: "visible", timeout: 25000 });
        report.observations.push({ mode: "simultaneous normal Studio", device: child, secondWindowReadOnly: true });
        await screenshot(session, "studio-with-" + child + ".png");
      }
      await page.evaluate(() => window.__mva.close());
    }
  } catch (error) {
    report.diagnostic = await page.locator('[data-draft-industry="structural"]').first().evaluate(element => ({
      text: element.innerText.slice(0, 1100), selects: [...element.querySelectorAll("select")].map(control => control.outerHTML.slice(0, 180)),
    })).catch(() => null);
    await screenshot(session, device + "-diagnostic.png");
    throw error;
  } finally { await context.close(); }
}

async function framed(asset) {
  const { context, page, session } = await isolated(1280, 800);
  try {
    await page.goto(fixtureURL + (asset === "bridge" ? "?asset=bridge" : ""));
    await page.getByLabel("Structural worksheet", { exact: true }).waitFor();
    const items = milestone?.cases ?? (asset === "bridge" ? [refusal] : cases);
    await session.send("Runtime.evaluate", { expression: skill });
    for (const [device, expected] of [["phone",390], ["tablet",820]]) {
      // The skill documents this option for applications that require real window identity.
      await page.evaluate(device => { window.__mva[device](); window.__mva.topLevel(false); }, device);
      const frameElement = page.locator("iframe").last();
      await frameElement.waitFor();
      const frame = frameElement.contentFrame();
      await frame.getByLabel("Structural worksheet", { exact: true }).waitFor();
      for (const item of items) {
        await inspect(page, item, "desktop", "read-only component");
        const inFrame = await inspect(frame, item, device, "simultaneous component");
        assert.equal(await inFrame.evaluate(() => innerWidth), expected);
        if (asset === "bridge") assert.equal(await frame.locator("[data-modal-result]").count(), 0);
        await screenshot(session, "desktop-with-" + device + "-" + (asset === "bridge" ? "refusal" : item.study) + ".png");
      }
    }
    await page.evaluate(() => window.__mva.close());
  } finally { await context.close(); }
}

try {
  const fixturePath = new URL(fixtureURL).pathname;
  const fixtureHtml = await readFile(new URL("../" + fixtureFolder + "/view.html", import.meta.url), "utf8");
  server = await createServer({ plugins: [{ name: "read-only-structural-fixture", enforce: "pre",
    configureServer(vite) {
      vite.middlewares.use(async (req, res, next) => {
        if (req.url?.split("?")[0] !== fixturePath) return next();
        try {
          const html = await vite.transformIndexHtml(fixturePath, fixtureHtml);
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.end(html);
        } catch (error) { next(error); }
      });
    },
  }], server: { host: "127.0.0.1", port: 8147, strictPort: true },
    cacheDir: path.resolve("node_modules/.vite-structural-dec04"), clearScreen: false });
  await server.listen();
  chrome = await chromium.launchServer({ channel: "chrome", headless: true,
    args: ["--disable-background-networking", "--disable-sync", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1"] });
  report.chrome = { pid: chrome.process().pid, executable: chrome.process().spawnfile, started: new Date().toISOString() };
  browser = await chromium.connect(chrome.wsEndpoint());
  for (const device of [["desktop",1280,800], ["phone",390,844], ["tablet",834,1112]]) {
    await normal(...device);
    if (!milestone) await normal(...device, "bridge");
  }
  await framed("shear-building");
  if (!milestone) await framed("bridge");
  assert.deepEqual(report.errors, []);
} catch (error) {
  report.failure = error.stack;
  process.exitCode = 1;
} finally {
  await browser?.close();
  await chrome?.close();
  await server?.close();
  report.end = new Date().toISOString();
  await writeFile(path.join(out, "browser.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ observations: report.observations.length, captures: report.captures.length, errors: report.errors, failure: report.failure }));
}
