import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { createServer } from "vite";
import { waitForFunctionSource } from "../../../scripts/fast-cdp.mjs";
import { patchSupplierAdapter } from "./adapter-preview.mjs";

const mode = process.env.XRAY_P02_PROOF;
assert.ok(["baseline", "proposed-hook", "legacy-service"].includes(mode), "Use the capped P-02 browser runner");
const red = mode === "baseline";
const legacy = mode === "legacy-service";
const baseline = "27d318a32b291725326c0200c417ef31f90eaf33";
const origin = "http://127.0.0.1:8148";
const fixturePath = "/proof/growth/2026-12-04-p02-supplier-region/view.html";
const api = origin + "/api/pricing-research";
const scoped = "supplier-a.example";
const inside = "https://shop.supplier-a.example/pine";
const outside = "https://supplier-b.example/pine";
const out = path.resolve(process.argv[2]);
const audit = await readFile(path.join(homedir(), ".agents/skills/multi-view-audit/inject.js"), "utf8");
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const report = { mode, sourceCommit: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
  baseline, startUtc: new Date().toISOString(), auditSha256: sha(audit), observations: [], captures: [], errors: [], blockedExternalHosts: [], transforms: [] };
const paths = ["src/lib/pricingResearch.server.ts", "src/studio/pricing/PricingResearchPanel.tsx", "src/studio/pricing/pricingResearch.ts"];
let server, chrome, browser;

function replaceOnce(text, expected, changed) {
  assert.equal(text.split(expected).length, 2, "Provider injection point changed: " + expected);
  return text.replace(expected, changed);
}

function proofPlugin(fixtureHtml) {
  return { name: "p02-isolated-provider", enforce: "pre",
    transform(code, rawId) {
      const id = rawId.replaceAll("\\", "/").split("?")[0];
      const target = paths.find(file => id.endsWith("/" + file));
      if (!target) return;
      let source = red ? execFileSync("git", ["show", baseline + ":" + target], { encoding: "utf8" }) : code;
      if (target === paths[0]) {
        if (mode === "proposed-hook") source = patchSupplierAdapter(source);
        // Only the fixture's provider transport and provider status can run. No real provider or database is required.
        source = replaceOnce(source, "(options.fetcher ?? fetch)", "(options.fetcher ?? fixtureFetch)");
        source = replaceOnce(source, "env: Environment = process.env", "env: Environment = fixtureEnvironment");
        source = replaceOnce(source, "options.env ?? process.env", "options.env ?? fixtureEnvironment");
        source = 'import { fixtureFetch, fixtureEnvironment } from "../../proof/growth/2026-12-04-p02-supplier-region/catalogue-provider.mjs";\n' + source;
      }
      report.transforms.push({ path: target, sha256: sha(source) });
      return { code: source, map: null };
    },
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
  };
}

async function capture(session, name) {
  const { data } = await session.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  const bytes = Buffer.from(data, "base64");
  await writeFile(path.join(out, name + ".png"), bytes);
  report.captures.push({ name: name + ".png", width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), sha256: sha(bytes) });
}

async function separate(width, height) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 1000, deviceScaleFactor: 1 });
  await context.route(/^https?:\/\//, route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    report.blockedExternalHosts.push(url.hostname);
    return route.abort("blockedbyclient");
  });
  const page = await context.newPage();
  page.setDefaultTimeout(25000);
  page.on("pageerror", err => report.errors.push(String(err)));
  const session = await context.newCDPSession(page);
  return { context, page, session };
}

const panelOf = surface => surface.getByRole("region", { name: "Supplier product research", exact: true });

async function available(surface) {
  const panel = panelOf(surface);
  await panel.locator('[data-research-status-message]').waitFor();
  await surface.locator('[data-research-status="available"]').waitFor();
  return panel;
}

async function openEstimate(page, session) {
  await page.goto(origin);
  const ready = waitForFunctionSource("!!document.querySelector('[data-hydration-status=ready]')", 75000);
  const reply = await session.send("Runtime.evaluate", { expression: ready, awaitPromise: true });
  if (reply.exceptionDetails) throw Error(reply.exceptionDetails.exception?.description ?? reply.exceptionDetails.text);
  await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
  return available(page);
}

async function edit(panel, { query = "treated pine", country = "AU", location = "Brisbane", domain = scoped, limit = 1 } = {}) {
  await panel.getByLabel("Product query").fill(query);
  await panel.locator('select[name="country"]').selectOption(country);
  await panel.locator('select[name="limit"]').selectOption(String(limit));
  if (!red) {
    const field = panel.getByLabel("Location (optional)", { exact: true });
    assert.equal(await field.getAttribute("maxlength"), "120");
    await field.fill(location);
  }
  await panel.getByLabel(/Supplier domain/).fill(domain);
}

async function submit(page, panel, label = "Search supplier products") {
  const response = page.waitForResponse(r => r.url() === api && r.request().method() === "POST");
  await panel.getByRole("button", { name: label, exact: true }).click();
  const reply = await response;
  assert.match(reply.headers()["cache-control"], /no-store/);
  return { sent: reply.request().postDataJSON(), received: await reply.json(), http: reply.status() };
}

async function result(panel, exchange, scope, expectedLinks, detail, wireLinks = expectedLinks) {
  const { received: { result: receipt }, sent, http } = exchange;
  assert.equal(http, 200);
  assert.equal(receipt.requestId, sent.requestId);
  for (const key of ["country", "location", "includeDomains"]) {
    assert.deepEqual(sent[key], scope[key], "submitted " + key);
    assert.deepEqual(receipt[key], scope[key], "returned " + key);
  }
  assert.equal(sent.limit, scope.limit);
  assert.equal(receipt.providerJobId, [scope.country, scope.location || "all"].join("-"), "Provider saw region");
  assert.ok(Date.parse(receipt.finishedAt) >= Date.parse(receipt.startedAt));
  const block = panel.locator(".pricing-research-result");
  await block.waitFor();
  assert.equal(Number(await block.getAttribute("data-candidate-count")), expectedLinks.length);
  assert.deepEqual(receipt.candidates.map(r => r.url), wireLinks);
  assert.deepEqual(await block.locator("a").evaluateAll(links => links.map(link => link.href)), expectedLinks);
  const text = await block.innerText();
  for (const term of [scope.country, scope.location ?? "", ...(scope.includeDomains ?? []), receipt.finishedAt]) assert.ok(text.includes(term));
  if (!expectedLinks.length) assert.match(text, /No (?:matching |public )?supplier links/i);
  await block.evaluate(node => node.scrollIntoView({ block: "center", behavior: "instant" }));
  const dimensions = await block.evaluate(node => {
    const rect = node.getBoundingClientRect();
    return { width: innerWidth, height: innerHeight, left: rect.left, right: rect.right,
      resultWidth: node.clientWidth, resultScrollWidth: node.scrollWidth };
  });
  assert.ok(dimensions.left >= -1 && dimensions.right <= dimensions.width + 1);
  assert.ok(dimensions.resultScrollWidth <= dimensions.resultWidth + 1, "Result content overflows");
  report.observations.push({ detail, sent, receipt, links: expectedLinks, dimensions });
}

async function normal(device, width, height) {
  const { context, page, session } = await separate(width, height);
  try {
    const panel = await openEstimate(page, session);
    if (red) assert.equal(await panel.locator("[name=location]").count(), 0);
    await edit(panel);
    if (!red) {
      await panel.locator("[name=location]").evaluate(node => node.scrollIntoView({ block: "center", behavior: "instant" }));
      await capture(session, device + "-form");
    }
    const reply = await submit(page, panel);
    if (legacy) {
      const scope = { country: "AU", location: "Brisbane", includeDomains: [scoped], limit: 1 };
      await result(panel, reply, scope, [], "older service returned an unrelated link first", [outside]);
      assert.match(await panel.locator(".pricing-research-result").innerText(), /outside.*supplier/i);
      await capture(session, "desktop-legacy-wrong-only");
      await edit(panel, { limit: 2 });
      await result(panel, await submit(page, panel), { ...scope, limit: 2 }, [inside],
        "older service returned both catalogues", [outside, inside]);
      await capture(session, "desktop-legacy-mixed");
      return;
    }
    await result(panel, reply, { country: "AU", location: red ? undefined : "Brisbane", includeDomains: [scoped], limit: 1 },
      [red ? outside : inside], device + " normal Estimate");
    await capture(session, device + (red ? "-baseline" : "-result"));
    if (red || device !== "desktop") return;

    let release, captured;
    const hold = new Promise(resolve => { release = resolve; });
    const intercepted = new Promise(resolve => { captured = resolve; });
    await page.route(api, async route => {
      if (route.request().method() === "POST") { captured(); await hold; }
      await route.continue();
    }, { times: 1 });
    await edit(panel, { country: "NZ", location: " Wellington ", domain: "no-catalogue.example" });
    const pending = submit(page, panel);
    await intercepted;
    try {
      await panel.locator("[name=location]").fill("Auckland");
      const snapshot = await panel.locator("[data-research-submitted]").innerText();
      assert.match(snapshot, /Wellington/);
      assert.doesNotMatch(snapshot, /Auckland/);
      await panel.locator("[data-research-filters-changed]").waitFor();
      report.observations.push({ detail: "edited pending search", snapshot, currentLocation: "Auckland" });
    } finally { release(); }
    await result(panel, await pending, { country: "NZ", location: "Wellington", includeDomains: ["no-catalogue.example"], limit: 1 }, [], "empty submitted region after form edit");
    await edit(panel, { query: "temporary catalogue outage", country: "NZ", location: "Auckland", domain: "" });
    const failure = await submit(page, panel);
    assert.equal(failure.http, 502);
    assert.equal(failure.received.failure.code, "rate-limited");
    await panel.locator('[data-failure-code="rate-limited"]').waitFor();
    await edit(panel, { query: "treated pine", country: "NZ", location: " ", domain: "", limit: 2 });
    const retry = await submit(page, panel, "Try again");
    assert.notEqual(retry.sent.requestId, failure.sent.requestId);
    await result(panel, retry, { country: "NZ", limit: 2 }, [outside, inside], "retry with current country and blank location/supplier");
    report.observations.push({ detail: "explicit retry", failureCode: failure.received.failure.code, freshRequestId: true });
  } catch (error) {
    report.diagnostic = (await page.locator("body").innerText().catch(() => "")).slice(-1900);
    throw error;
  } finally { await context.close(); }
}

async function paired() {
  const { context, page, session } = await separate(1280, 800);
  try {
    await page.goto(origin + fixturePath);
    const panel = await available(page);
    const scope = { country: "AU", location: "Brisbane", includeDomains: [scoped], limit: 1 };
    await edit(panel);
    await result(panel, await submit(page, panel), scope, [inside], "paired component desktop");
    await session.send("Runtime.evaluate", { expression: audit });
    for (const [device, width] of [["phone", 390], ["tablet", 820]]) {
      await page.evaluate(device => { window.__mva[device](); window.__mva.topLevel(false); }, device);
      const frame = page.locator("iframe").last().contentFrame();
      const child = await available(frame);
      await edit(child);
      await result(child, await submit(page, child), scope, [inside], "paired component " + device);
      assert.equal(await child.evaluate(() => innerWidth), width);
      await capture(session, "desktop-with-" + device);
    }
    await page.evaluate(() => window.__mva.close());
  } finally { await context.close(); }
}

try {
  const html = await readFile(new URL("./view.html", import.meta.url), "utf8");
  server = await createServer({ plugins: [proofPlugin(html)], server: { host: "127.0.0.1", port: 8148, strictPort: true },
    cacheDir: path.resolve("node_modules/.vite-p02-dec04"), clearScreen: false });
  await server.listen();
  chrome = await chromium.launchServer({ channel: "chrome", headless: true,
    args: ["--disable-background-networking", "--disable-sync", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1"] });
  report.chromePid = chrome.process().pid;
  browser = await chromium.connect(chrome.wsEndpoint());
  await normal("desktop", 1280, 800);
  if (!red && !legacy) { await normal("phone", 390, 844); await normal("tablet", 834, 1112); await paired(); }
  assert.deepEqual(report.errors, []);
  for (const target of paths) assert.ok(report.transforms.some(r => r.path === target), target + " not instrumented");
} catch (error) {
  report.failure = error.stack;
  process.exitCode = 1;
} finally {
  await browser?.close();
  await chrome?.close();
  await server?.close();
  report.endUtc = new Date().toISOString();
  await writeFile(path.join(out, "browser.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ mode, observations: report.observations.length, captures: report.captures.length, errors: report.errors, failure: report.failure }));
}
