import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { createServer } from "vite";
import { waitForFunctionSource } from "../../../scripts/fast-cdp.mjs";
import { createPricingResearchHandlers } from "../../../src/lib/pricingResearchHttp.server.ts";

assert.equal(process.env.XRAY_P09_PROOF_CAPPED, "1", "Use the verified Windows Job runner for P-09");
assert.ok(process.env.FIRECRAWL_API_KEY === "synthetic-p09-status-only-no-provider", "Use only the synthetic status sentinel");
assert.ok(process.env.XRAY_PRICING_RESEARCH_WEB_ENABLED === "true" && !process.env.XRAY_PRICING_RESEARCH_CREDIT_LIMIT && !process.env.DATABASE_URL);
const combined = "6ae68c433d4eb65a391cab323fa947c93484a74d";
const output = path.resolve(process.argv[2]);
const origin = "http://127.0.0.1:8151", api = origin + "/api/pricing-research";
const controlPath = "/p09-fixture/configured-status";
const query = "Synthetic fixture bracket";
const pairedPath = "/proof/growth/2026-12-04-p02-supplier-region/view.html";
const pairedHtml = await readFile(new URL("../2026-12-04-p02-supplier-region/view.html", import.meta.url), "utf8");
const audit = await readFile(path.join(homedir(), ".agents/skills/multi-view-audit/inject.js"), "utf8");
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
git("diff", "--exit-code", combined, "--", "src", "server", "migrations", "vite.config.ts", "proof/growth/2026-12-04-p02-supplier-region/view.html",
  "proof/growth/2026-12-04-p02-supplier-region/view.tsx", "proof/growth/2026-12-04-structural-studies/run-capped.py", "scripts/fast-cdp.mjs");
const report = { sourceCommit: git("rev-parse", "HEAD"), combinedProduct: combined, origin, startedUtc: new Date().toISOString(), skillSha256: sha(audit),
  views: [], captures: [], apiRequests: [], browserStatusGets: [], configuredControlGets: 0, configuredControlStoreOpens: 0,
  protectedWrites: [], errors: [], blockedExternalHosts: [], offlineFontStylesheets: 0 };
const knownFetch = globalThis.fetch;
let server, chrome, browser, responseBody;

function isStatus(request) { return request.method() === "GET" && request.url() === api; }
async function contextFor(surface, width, height, configuredControl = false) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: width < 1000, serviceWorkers: "block" });
  await context.exposeBinding("__p09ProtectedWrite", (_sender, detail) => report.protectedWrites.push({ surface, ...detail }));
  await context.addInitScript(() => {
    // Capture each document's own completed GET, including frames that were navigated through a dev reload.
    // A copied response body leaves the original Response instance available to the production component.
    window.__p09StatusReceipts = [];
    const realFetch = window.fetch;
    window.fetch = async function (input, init) {
      const response = await realFetch.call(this, input, init);
      const url = new URL(input instanceof Request ? input.url : input, location.href);
      if (url.origin === location.origin && url.pathname === "/api/pricing-research" && (init?.method ?? "GET") === "GET") {
        const receipt = response.clone().json().then(body => ({ status: response.status, cache: response.headers.get("cache-control"), body }), () => null);
        window.__p09StatusReceipts.push(receipt);
      }
      return response;
    };
    const isProtected = key => /^xray:(?:price-books|typed-rate-draft|pricing-research|procurement)(?::|$)/.test(key);
    for (const op of ["setItem", "removeItem", "clear"]) {
      const original = Storage.prototype[op];
      Storage.prototype[op] = function (...args) {
        if (isProtected(args[0]) || (op === "clear" && Object.keys(this).some(isProtected))) {
          void window.__p09ProtectedWrite({ op, key: args[0] ?? null });
          throw Error("Protected procurement storage write in a read-only status audit");
        }
        return original.apply(this, args);
      };
    }
  });
  await context.route(/^https?:\/\//, route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== origin) {
      report.blockedExternalHosts.push(url.hostname);
      if (url.hostname === "fonts.googleapis.com" && request.resourceType() === "stylesheet") {
        report.offlineFontStylesheets++;
        return route.fulfill({ status: 200, contentType: "text/css", body: "/* Offline system-font fallback. */" });
      }
      return route.abort("blockedbyclient");
    }
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method())) {
      report.protectedWrites.push({ surface, method: request.method(), path: url.pathname });
      return route.abort("blockedbyclient");
    }
    if (configuredControl && isStatus(request)) return route.continue({ url: origin + controlPath });
    return route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(45000);
  page.on("pageerror", error => report.errors.push({ surface, error: error.message }));
  page.on("console", message => {
    if (message.type() === "error") report.errors.push({ surface, console: message.text() });
  });
  return { context, page, cdp: await context.newCDPSession(page) };
}

async function evaluate(cdp, expression) {
  const result = await cdp.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result.result.value;
}
async function capture(cdp, name) {
  const { data } = await cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  const bytes = Buffer.from(data, "base64"), file = name + ".png";
  await writeFile(path.join(output, file), bytes);
  report.captures.push({ file, width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), sha256: sha(bytes) });
}
async function observe(surface, name, width, height, expected = responseBody) {
  const panel = surface.getByRole("region", { name: "Supplier product research", exact: true });
  const status = panel.locator("[data-research-status-message]");
  const state = expected.available ? "available" : "disabled";
  await surface.locator('[data-research-status="' + state + '"]').waitFor();
  const wire = await panel.evaluate(async () => (await Promise.all(window.__p09StatusReceipts)).filter(Boolean).at(-1));
  assert.equal(wire?.status, 200, "The current document must have received its own status response");
  assert.equal(wire.cache, "no-store");
  assert.deepEqual(wire.body, expected);
  report.browserStatusGets.push({ name, http: wire.status, payloadSha256: sha(JSON.stringify(wire.body)) });
  assert.equal(await panel.getAttribute("data-research-state"), "idle");
  assert.equal(await status.innerText(), expected.provider + ": " + expected.message);
  const field = panel.getByLabel("Product query"), submit = panel.getByRole("button", { name: "Search supplier products" });
  const initialQuery = await field.inputValue();
  assert.ok(initialQuery === "" || initialQuery === query);
  if (!initialQuery) assert.equal(await submit.isDisabled(), true);
  await field.fill(query);
  assert.equal(await field.inputValue(), query);
  assert.equal(await submit.isDisabled(), !expected.available);
  const bounds = await status.evaluate(async node => {
    node.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    const box = node.getBoundingClientRect();
    const range = document.createRange(); range.selectNodeContents(node);
    const lines = [...range.getClientRects()].map(r => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom }));
    return { width: innerWidth, height: innerHeight, left: box.left, right: box.right, top: box.top, bottom: box.bottom,
      clientWidth: node.clientWidth, scrollWidth: node.scrollWidth, lines };
  });
  assert.deepEqual([bounds.width, bounds.height], [width, height]);
  for (const rect of [bounds, ...bounds.lines]) {
    assert.ok(rect.left >= -1 && rect.right <= width + 1 && rect.top >= -1 && rect.bottom <= height + 1, JSON.stringify(rect));
  }
  assert.ok(bounds.scrollWidth <= bounds.clientWidth + 1);
  report.views.push({ name, phase: "idle", providerStatus: state, message: await status.innerText(), initialQuery, typedQuery: query,
    submitDisabledWithQuery: await submit.isDisabled(), bounds });
}

async function normal(name, width, height) {
  const { context, page, cdp } = await contextFor(name, width, height);
  try {
    await page.goto(origin);
    await evaluate(cdp, waitForFunctionSource("!!document.querySelector('[data-hydration-status=ready]')", 75000));
    await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
    await observe(page, name + " normal Estimate", width, height);
    await capture(cdp, name + "-estimate-status");
    const submit = page.getByRole("region", { name: "Supplier product research" }).getByRole("button", { name: "Search supplier products" });
    const fullyVisible = await submit.evaluate(node => {
      const rect = node.getBoundingClientRect();
      return rect.top >= 0 && rect.bottom <= innerHeight && rect.left >= 0 && rect.right <= innerWidth;
    });
    if (!fullyVisible) {
      await submit.evaluate(async node => {
        node.scrollIntoView({ block: "center", behavior: "instant" });
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
      });
      await capture(cdp, name + "-disabled-search");
    }
  } finally { await context.close(); }
}

async function paired() {
  const { context, page, cdp } = await contextFor("paired", 1440, 900);
  try {
    await page.goto(origin + pairedPath);
    await observe(page, "paired production component desktop", 1440, 900);
    await evaluate(cdp, audit);
    for (const [device, width, height] of [["phone", 390, 844], ["tablet", 820, 1180]]) {
      await page.evaluate(device => {
        window.__mva[device](); window.__mva.topLevel(false); window.__mva.zoom("fit"); window.__mva.moveTo(780, 15);
      }, device);
      const inside = page.locator("iframe").last().contentFrame();
      await observe(inside, "paired production component " + device, width, height);
      await capture(cdp, "desktop-with-" + device + "-status");
    }
    await page.evaluate(() => window.__mva.close());
  } finally { await context.close(); }
}

async function configured() {
  const { context, page, cdp } = await contextFor("configured control", 1280, 800, true);
  try {
    await page.goto(origin + pairedPath);
    const available = page.locator('[data-research-status="available"]');
    await available.waitFor();
    const body = await available.evaluate(async () => (await Promise.all(window.__p09StatusReceipts)).filter(Boolean).at(-1).body);
    assert.ok(body.configured && body.available);
    assert.ok(!JSON.stringify(body).includes(process.env.FIRECRAWL_API_KEY));
    await observe(page, "configured production component control", 1280, 800, body);
    await capture(cdp, "desktop-configured-control");
    report.configuredStatus = body;
  } finally { await context.close(); }
}

try {
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.origin !== origin) { report.blockedExternalHosts.push(url.hostname); throw Error("External server fetch blocked"); }
    return knownFetch(input, init);
  };
  server = await createServer({ clearScreen: false, cacheDir: path.resolve("node_modules/.vite-p09-status"),
    server: { host: "127.0.0.1", port: 8151, strictPort: true }, plugins: [{ name: "p09-observe-real-status",
      configureServer(vite) { vite.middlewares.use(async (req, res, next) => {
        const pathname = req.url?.split("?")[0];
        if (pathname === "/api/pricing-research") {
          res.once("finish", () => report.apiRequests.push({ method: req.method, http: res.statusCode }));
        }
        if (pathname === controlPath && req.method === "GET") {
          report.configuredControlGets++;
          const handler = createPricingResearchHandlers({
            env: { XRAY_PRICING_RESEARCH_CREDIT_LIMIT: "2", XRAY_PRICING_RESEARCH_WEB_ENABLED: "true", FIRECRAWL_API_KEY: process.env.FIRECRAWL_API_KEY },
            getStore: async () => { report.configuredControlStoreOpens++; throw Error("GET must not open the fixture credit store"); },
          });
          const response = handler.getStatus();
          res.writeHead(response.status, Object.fromEntries(response.headers)); res.end(await response.text()); return;
        }
        if (pathname !== pairedPath) return next();
        try { res.setHeader("Content-Type", "text/html; charset=utf-8"); res.end(await vite.transformIndexHtml(pairedPath, pairedHtml)); }
        catch (error) { next(error); }
      }); },
    }] });
  await server.listen();
  const wire = await fetch(api);
  assert.equal(wire.status, 200);
  assert.equal(wire.headers.get("cache-control"), "no-store");
  responseBody = await wire.json();
  assert.equal(responseBody.configured, true); assert.equal(responseBody.available, false);
  assert.equal(responseBody.provider, "Firecrawl");
  assert.match(responseBody.message, /XRAY_PRICING_RESEARCH_CREDIT_LIMIT/);
  assert.ok(!JSON.stringify(responseBody).includes(process.env.FIRECRAWL_API_KEY));
  report.statusResponse = responseBody;
  chrome = await chromium.launchServer({ channel: "chrome", headless: true, args: ["--disable-background-networking", "--disable-sync",
    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1"] });
  report.chromePid = chrome.process().pid;
  browser = await chromium.connect(chrome.wsEndpoint());
  await normal("desktop", 1280, 800);
  await normal("phone", 390, 844);
  await normal("tablet", 834, 1112);
  await paired();
  await configured();
  assert.ok(report.apiRequests.length >= 7);
  assert.ok(report.apiRequests.every(r => r.method === "GET" && r.http === 200));
  assert.deepEqual(report.protectedWrites, []); assert.deepEqual(report.errors, []);
  assert.ok(report.configuredControlGets >= 1); assert.equal(report.configuredControlStoreOpens, 0);
  assert.ok(report.captures.length >= 6 && report.captures.length <= 9);
} catch (error) {
  report.failure = error.stack; process.exitCode = 1;
} finally {
  await browser?.close(); await chrome?.close(); await server?.close();
  globalThis.fetch = knownFetch;
  report.endedUtc = new Date().toISOString();
  await writeFile(path.join(output, "browser.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ views: report.views.length, captures: report.captures.length, errors: report.errors, failure: report.failure }));
}
