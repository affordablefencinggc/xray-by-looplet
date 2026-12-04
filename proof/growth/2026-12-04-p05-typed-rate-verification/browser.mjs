import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { createServer } from "vite";
import { waitForFunctionSource } from "../../../scripts/fast-cdp.mjs";
import { priceBookKey } from "../../../src/studio/pricing/priceBooks.ts";
import { emptyTypedRateDraft, typedRateDraftKey, writeTypedRateDraft } from "../../../src/studio/pricing/typedRateDraft.ts";
import { digest, expected, makeP05Fixture } from "./fixture.mjs";

assert.equal(process.env.XRAY_P05_PROOF_CAPPED, "1", "Use the P-05 Windows Job runner");
const output = path.resolve(process.argv[2]);
const origin = "http://127.0.0.1:8150";
const pairPath = "/proof/growth/2026-12-04-p05-typed-rate-verification/view.html";
const skill = await readFile(path.join(homedir(), ".agents/skills/multi-view-audit/inject.js"), "utf8");
const report = { sourceCommit: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(), origin,
  startedUtc: new Date().toISOString(), mode: "normal Estimate and paired production PriceBookPanel, stock host", skillSha256: digest(skill),
  observations: [], seeds: [], captures: [], protectedWrites: [], errors: [], blockedExternalHosts: [] };
const draftTerms = { pack: "Draft tray of 6", stock: "Confirm stock Friday", delivery: "Freight by arrangement" };
const labels = { pack: "Pack size", stock: "Stock or lead time", delivery: "Delivery terms" };
let server, chrome, browser;

async function seedFor(jobId) {
  const { library, storage, raw } = await makeP05Fixture(jobId);
  assert.deepEqual(library.books[1].revisions.map(r => r.source.sha256),
    [expected.legacySha256, expected.originalSha256, expected.changedSha256]);
  writeTypedRateDraft(storage, jobId, { ...emptyTypedRateDraft, description: "Unsubmitted fixture draft", quantity: "2", unit: "each", rate: "5.25", conditions: draftTerms });
  const draftKey = typedRateDraftKey(jobId);
  const records = [{ name: priceBookKey(jobId), value: raw }, { name: draftKey, value: storage.getItem(draftKey) }];
  assert.deepEqual(JSON.parse(records[1].value).conditions, draftTerms);
  report.seeds.push({ jobId, keys: records.map(r => ({ key: r.name, sha256: digest(r.value), bytes: Buffer.byteLength(r.value) })),
    typedRevisions: library.books[1].revisions.length, pricedLines: library.worksheet.length });
  return records;
}

async function contextFor(width, height, records) {
  const storageState = records ? { cookies: [], origins: [{ origin, localStorage: records }] } : undefined;
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: width < 1000, storageState });
  await context.route(/^https?:\/\//, route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    report.blockedExternalHosts.push(url.hostname);
    return route.abort("blockedbyclient");
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on("pageerror", error => report.errors.push(String(error)));
  page.on("console", msg => { if (msg.type() === "error" && !/ERR_BLOCKED_BY_CLIENT/.test(msg.text())) report.errors.push(msg.text()); });
  return { context, page, cdp: await context.newCDPSession(page) };
}

async function watch(context, records, surface) {
  await context.exposeBinding("__p05Write", (_source, event) => report.protectedWrites.push({ surface, ...event }));
  await context.addInitScript(keys => {
    for (const name of ["setItem", "removeItem", "clear"]) {
      const original = Storage.prototype[name];
      Storage.prototype[name] = function (...args) {
        if (this === localStorage && (keys.includes(args[0]) || (name === "clear" && keys.some(k => this.getItem(k) !== null))))
          void window.__p05Write({ name, key: args[0] ?? null });
        return original.apply(this, args);
      };
    }
  }, records.map(r => r.name));
}

const panelOf = scope => scope.getByRole("region", { name: "Project price books", exact: true });
const centre = target => target.evaluate(node => node.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" }));
const selectTab = (panel, label) => panel.getByRole("group", { name: "Price book views" }).getByRole("button", { name: label }).click();
const termText = values => ["Pack: " + (values?.pack ?? "not stated"), "Stock: " + (values?.stock ?? "not stated"), "Delivery: " + (values?.delivery ?? "not stated")].join(" · ");

async function openDetails(summary) {
  if (!await summary.evaluate(node => node.parentElement.open)) await summary.click();
}
async function openForm(scope, label) {
  const panel = panelOf(scope);
  await panel.locator(".price-typed-details").waitFor({ state: "attached" });
  await openDetails(panel.locator(".price-typed-details > summary"));
  const form = panel.getByRole("form", { name: "Price a line with your own rate" });
  assert.equal(await form.getByLabel("What is it").inputValue(), "Unsubmitted fixture draft");
  const details = form.locator("details").filter({ hasText: "Pack, stock and delivery (optional)" });
  await openDetails(details.locator("summary"));
  const controls = {};
  for (const [field, accessibleName] of Object.entries(labels)) {
    const area = form.getByRole("textbox", { name: accessibleName, exact: true });
    assert.equal(await area.getAttribute("data-typed-rate-condition"), field);
    assert.equal(await area.inputValue(), draftTerms[field]);
    assert.equal(await area.getAttribute("maxlength"), "200");
    controls[accessibleName] = await area.inputValue();
  }
  const geometry = await details.evaluate(node => {
    const rect = node.getBoundingClientRect();
    return { width: innerWidth, left: rect.left, right: rect.right, ownWidth: node.clientWidth, contentWidth: node.scrollWidth };
  });
  assert.ok(geometry.left >= -1 && geometry.right <= geometry.width + 1 && geometry.contentWidth <= geometry.ownWidth + 1, JSON.stringify(geometry));
  const priced = panel.getByRole("region", { name: "Priced lines" });
  const typed = priced.locator("article.price-book-card").filter({ has: scope.getByRole("heading", { name: "Fixture cleat", exact: true }) });
  assert.equal(await typed.count(), 4);
  assert.deepEqual(await typed.locator("strong").allTextContents(), ["AUD 37.50", "AUD 37.50", "AUD 37.50", "AUD 25.00"]);
  assert.equal(await typed.locator("[data-price-conditions]").count(), 0, "Stock worksheet card currently suppresses typed conditions");
  report.observations.push({ label, view: "typed form", controls, geometry, typedPriceCards: 4, stockWorksheetTypedConditions: 0 });
  return details;
}

async function openLibrary(scope, label) {
  const panel = panelOf(scope);
  await selectTab(panel, /^Library \(2\)$/);
  const book = panel.locator("article.price-book-card").filter({ has: scope.getByRole("heading", { name: "Typed rate: Fixture cleat (each)", exact: true }) });
  await openDetails(book.locator("summary").filter({ hasText: "Browse 1 rates and source details" }));
  const selection = book.getByLabel("Price book revision");
  const row = book.locator("tbody tr").filter({ hasText: "Fixture cleat" });
  const values = [];
  for (const [number, conditions, hash] of [[3, expected.changed, expected.changedSha256], [2, expected.original, expected.originalSha256], [1, undefined, expected.legacySha256]]) {
    await selection.selectOption(String(number));
    await book.locator("p").filter({ hasText: hash }).waitFor();
    const terms = await row.getAttribute("data-price-conditions");
    assert.equal(terms, termText(conditions));
    assert.equal(await row.locator("td").nth(4).innerText(), terms);
    assert.deepEqual((await row.locator("td").allTextContents()).slice(0, 4), ["Fixture cleat", "—", "each", "12.50"]);
    values.push({ revision: number, hash, terms });
  }
  await selection.selectOption("3");
  await book.locator("p").filter({ hasText: expected.changedSha256 }).waitFor();
  report.observations.push({ label, view: "normal library", values });
  return row.locator("td").nth(4);
}

async function capture(cdp, name) {
  const { data } = await cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  const bytes = Buffer.from(data, "base64");
  await writeFile(path.join(output, name + ".png"), bytes);
  report.captures.push({ name: name + ".png", width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), sha256: digest(bytes) });
}
async function hydrated(cdp) {
  const expression = waitForFunctionSource("!!document.querySelector('[data-hydration-status=ready]')", 75000);
  const result = await cdp.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
}
async function unchanged(page, records, label) {
  for (const record of records) assert.equal(await page.evaluate(key => localStorage.getItem(key), record.name), record.value);
  report.observations.push({ label, view: "saved library and unsubmitted draft", byteIdentical: true });
}
async function normal(name, width, height) {
  const { context, page, cdp } = await contextFor(width, height);
  try {
    await page.goto(origin);
    await hydrated(cdp);
    const job = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
    const records = await seedFor(job);
    await page.evaluate(records => {
      for (const r of records) {
        if (localStorage.getItem(r.name) !== null) throw Error("Expected an isolated empty price library and draft");
        localStorage.setItem(r.name, r.value);
      }
    }, records);
    await watch(context, records, name);
    for (const phase of ["open", "reopen"]) {
      await page.reload();
      await hydrated(cdp);
      await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
      const form = await openForm(page, name + " " + phase);
      if (phase === "open") { await centre(form); await capture(cdp, name + "-typed-terms"); }
      const cell = await openLibrary(page, name + " " + phase);
      if (phase === "open") { await centre(cell); await capture(cdp, name + "-saved-terms"); }
      await unchanged(page, records, name + " " + phase);
    }
  } catch (error) {
    await capture(cdp, name + "-diagnostic");
    throw error;
  } finally { await context.close(); }
}

async function paired() {
  const records = await seedFor("p05-paired-verification");
  const { context, page, cdp } = await contextFor(1440, 900, records);
  try {
    await watch(context, records, "paired");
    await page.goto(origin + pairPath);
    const form = await openForm(page, "paired desktop");
    const result = await cdp.send("Runtime.evaluate", { expression: skill });
    if (result.exceptionDetails) throw Error(result.exceptionDetails.text);
    for (const [name, width] of [["phone", 390], ["tablet", 820]]) {
      await page.evaluate(name => { window.__mva[name](); window.__mva.topLevel(false); window.__mva.zoom("fit"); window.__mva.moveTo(765, 15); }, name);
      const frame = page.locator("iframe").last().contentFrame();
      const innerForm = await openForm(frame, "paired " + name);
      assert.equal(await innerForm.evaluate(() => innerWidth), width);
      await centre(form);
      await centre(innerForm);
      await capture(cdp, "desktop-with-" + name + "-typed-terms");
      const outerCell = await openLibrary(page, "paired desktop " + name);
      const innerCell = await openLibrary(frame, "paired " + name);
      await centre(outerCell);
      await centre(innerCell);
      await capture(cdp, "desktop-with-" + name + "-saved-terms");
      await selectTab(panelOf(page), /^Priced worksheet/);
      await openForm(page, "paired desktop worksheet restored");
      await selectTab(panelOf(frame), /^Priced worksheet/);
    }
    await page.evaluate(() => window.__mva.close());
    await unchanged(page, records, "paired");
  } catch (error) {
    await capture(cdp, "paired-diagnostic");
    throw error;
  } finally { await context.close(); }
}

try {
  const html = await readFile(new URL("./view.html", import.meta.url), "utf8");
  server = await createServer({ server: { host: "127.0.0.1", port: 8150, strictPort: true }, clearScreen: false,
    cacheDir: path.resolve(".cache/p05-browser-vite"), plugins: [{ name: "p05-fixture-page", configureServer(vite) {
      vite.middlewares.use(async (req, res, next) => {
        if (req.url?.split("?")[0] !== pairPath) return next();
        try { res.setHeader("Content-Type", "text/html; charset=utf-8"); res.end(await vite.transformIndexHtml(pairPath, html)); }
        catch (error) { next(error); }
      });
    } }] });
  await server.listen();
  chrome = await chromium.launchServer({ channel: "chrome", headless: true, args: ["--disable-background-networking", "--disable-sync",
    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1"] });
  report.chromePid = chrome.process().pid;
  browser = await chromium.connect(chrome.wsEndpoint());
  for (const [name, width, height] of [["desktop", 1280, 800], ["phone", 390, 844], ["tablet", 834, 1112]]) await normal(name, width, height);
  await paired();
  assert.deepEqual(report.protectedWrites, []);
  assert.deepEqual(report.errors, []);
} catch (error) {
  report.failure = error.stack;
  process.exitCode = 1;
} finally {
  await browser?.close();
  await chrome?.close();
  await server?.close();
  report.endedUtc = new Date().toISOString();
  await writeFile(path.join(output, "browser.json"), JSON.stringify(report, null, 2) + "\n");
}
