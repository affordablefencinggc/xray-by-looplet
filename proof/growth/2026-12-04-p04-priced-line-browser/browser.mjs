import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { createServer } from "vite";
import { priceBookKey } from "../../../src/studio/pricing/priceBooks.ts";
import { matchPricingFixture, matchPricingIds as id } from "../2026-12-04-p04-match-pricing-ui/fixture.mjs";
import { patchWorksheetSource, worksheetPatchPaths } from "../2026-12-04-p04-accepted-match-pricing/worksheet-preview.mjs";

assert.equal(process.env.XRAY_P04_PROOF_CAPPED, "1", "Use the P-04 Windows Job runner.");
const out = path.resolve(process.argv[2]);
const origin = "http://127.0.0.1:8149";
const fixturePath = "/proof/growth/2026-12-04-p04-priced-line-browser/view.html";
const framedJob = "p04-component-fixture";
const digest = data => createHash("sha256").update(data).digest("hex");
const skill = await readFile(path.join(homedir(), ".agents/skills/multi-view-audit/inject.js"), "utf8");
const report = {
  mode: "normal Estimate with proposed worksheet schema", sourceCommit: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
  startedAt: new Date().toISOString(), skillSha256: digest(skill), origin, seeds: [], observations: [], captures: [],
  transforms: {}, errors: [], blockedExternalHosts: [], priceBookWrites: [],
};
let server, chrome, browser;

function prepared(jobId) {
  const library = matchPricingFixture(jobId, { pricedEast: true });
  assert.equal(library.jobId, jobId);
  assert.equal(library.revision, 6);
  assert.equal(library.worksheet.length, 1);
  const [line] = library.worksheet;
  assert.deepEqual(line.acceptedMatch, { matchId: id.eastMatch, itemId: id.eastItem });
  assert.equal(line.id, id.eastLine);
  assert.equal(line.quantity, "3");
  assert.equal(line.bookRevision, 1);
  assert.equal(line.sourceLine, 2);
  assert.equal(library.books[0].revisions[0].source.sha256, "65b88edc4343e582bfd5edc0ecf887df7cd3f94d2e9b392026b3ad436a365647");
  const raw = JSON.stringify(library);
  const seed = { jobId, key: priceBookKey(jobId), raw, hash: digest(raw) };
  report.seeds.push({ jobId, key: seed.key, libraryRevision: library.revision, bytes: Buffer.byteLength(raw), sha256: seed.hash,
    lineId: line.id, ...line.acceptedMatch, bookId: line.bookId, bookRevision: line.bookRevision, sourceLine: line.sourceLine });
  return seed;
}

function proofPlugin(html) {
  return {
    name: "p04-worksheet-proposal", enforce: "pre",
    transform(code, rawId) {
      const file = rawId.replaceAll("\\", "/").split("?")[0];
      const target = worksheetPatchPaths.find(name => file.endsWith("/" + name));
      if (!target) return;
      const candidate = patchWorksheetSource(target, code);
      report.transforms[target] = { stockSha256: digest(code), proposalSha256: digest(candidate) };
      return { code: candidate, map: null };
    },
    configureServer(vite) {
      vite.middlewares.use(async (req, res, next) => {
        if (req.url?.split("?")[0] !== fixturePath) return next();
        try {
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.end(await vite.transformIndexHtml(fixturePath, html));
        } catch (error) { next(error); }
      });
    },
  };
}

async function isolated(width, height, seed) {
  const storageState = seed ? { cookies: [], origins: [{ origin, localStorage: [{ name: seed.key, value: seed.raw }] }] } : undefined;
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: width < 1000, storageState });
  await context.route(/^https?:\/\//, route => {
    const host = new URL(route.request().url());
    if (host.origin === origin) return route.continue();
    report.blockedExternalHosts.push(host.hostname);
    return route.abort("blockedbyclient");
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on("pageerror", error => report.errors.push(String(error)));
  page.on("console", msg => { if (msg.type() === "error" && !/ERR_BLOCKED_BY_CLIENT/.test(msg.text())) report.errors.push(msg.text()); });
  return { context, page, cdp: await context.newCDPSession(page) };
}

async function watchStorage(context, seed, surface) {
  await context.exposeBinding("__p04PriceWrite", (_source, operation) => report.priceBookWrites.push({ surface, operation }));
  await context.addInitScript(key => {
    for (const method of ["setItem", "removeItem", "clear"]) {
      const original = Storage.prototype[method];
      Storage.prototype[method] = function (...args) {
        if (this === localStorage && (args[0] === key || (method === "clear" && this.getItem(key) !== null))) {
          void window.__p04PriceWrite(method);
        }
        return original.apply(this, args);
      };
    }
  }, seed.key);
}

async function capture(cdp, label) {
  const { data } = await cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  const bytes = Buffer.from(data, "base64");
  const name = label + ".png";
  await writeFile(path.join(out, name), bytes);
  report.captures.push({ name, width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), sha256: digest(bytes) });
}

async function hydration(page) {
  // A first Vite optimisation can reload the document. The locator follows that navigation.
  await page.locator("[data-hydration-status=ready]").first().waitFor({ state: "attached", timeout: 75000 });
}

const section = surface => surface.getByRole("region", { name: "Price an accepted match", exact: true });
const scrollTo = target => target.evaluate(node => node.scrollIntoView({ block: "center", behavior: "instant" }));

async function inspect(surface, label, { locked = false, selectWest = true } = {}) {
  const panel = section(surface);
  await panel.waitFor();
  const field = panel.locator("select[name=acceptedMatchId]");
  const receipt = panel.locator("[data-priced-line-id]");
  assert.equal(await receipt.count(), 1);
  assert.equal(await receipt.getAttribute("data-priced-match-id"), id.eastMatch);
  assert.equal(await receipt.getAttribute("data-priced-request-id"), id.eastItem);
  assert.equal(await receipt.getAttribute("data-priced-line-id"), id.eastLine);
  const receiptText = await receipt.innerText();
  for (const text of ["East bracket", "Bracket A, 40 mm, zinc", "3 ea / AUD 36.00", "Fixture bracket catalogue, revision 1, row 2", "Fixture estimator"]) {
    assert.ok(receiptText.includes(text), label + " / " + text);
  }
  const choices = await field.locator("option").evaluateAll(options => options.map(option => [option.value, option.textContent]));
  assert.deepEqual(choices, [["", "Choose an accepted match"], [id.westMatch, "West bracket / Fixture bracket catalogue, revision 1, row 2"]]);
  assert.equal(await field.inputValue(), "");
  assert.equal(await field.isDisabled(), locked);
  assert.equal(await panel.locator("[data-accepted-match-preview]").count(), 0);
  const observation = { label, receipt: { matchId: id.eastMatch, itemId: id.eastItem, lineId: id.eastLine, text: receiptText }, choices,
    initialSelection: "", selectDisabled: locked };
  if (selectWest) {
    await field.selectOption(id.westMatch);
    const preview = panel.locator('[data-accepted-match-preview="' + id.westMatch + '"]');
    await preview.waitFor();
    assert.equal(await preview.locator("h4").innerText(), "West bracket");
    const text = await preview.innerText();
    for (const part of ["Fixture supplier", "fixture-brackets.csv, row 2", "revision 1", "Fixture estimator", "2026-12-04"]) assert.ok(text.includes(part), label + " / " + part);
    const requirements = await preview.getByRole("table", { name: "Accepted product requirements" }).locator("tbody tr").evaluateAll(rows =>
      rows.map(row => Array.from(row.cells).map(cell => cell.textContent)));
    assert.deepEqual(requirements, [["Grade", "A", "A"], ["Size", "40 mm", "40 mm"], ["Finish", "zinc", "zinc"], ["Unit", "ea", "ea"]]);
    const amount = await preview.locator(".price-amount").innerText();
    assert.match(amount, /3 ea at AUD 12 per ea = AUD 36.00\. Tax basis exclusive/);
    const add = preview.getByRole("button", { name: "Add matched priced line", exact: true });
    assert.equal(await add.isEnabled(), true);
    const dimensions = await panel.evaluate(node => {
      const box = node.getBoundingClientRect();
      return { width: innerWidth, height: innerHeight, left: box.left, right: box.right, clientWidth: node.clientWidth, scrollWidth: node.scrollWidth };
    });
    assert.ok(dimensions.left >= -1 && dimensions.right <= dimensions.width + 1 && dimensions.scrollWidth <= dimensions.clientWidth + 1, JSON.stringify(dimensions));
    Object.assign(observation, { selected: await field.inputValue(), previewId: id.westMatch, amount, requirements, addDisabled: await add.isDisabled(), dimensions });
  }
  report.observations.push(observation);
  return { panel, field, receipt };
}

async function normal(device, width, height) {
  const { context, page, cdp } = await isolated(width, height);
  try {
    await page.goto(origin);
    await hydration(page);
    const job = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
    const seed = prepared(job);
    // This one-time setup runs before the audited navigation. Reload has no seeding hook.
    await page.evaluate(({ key, raw }) => {
      if (localStorage.getItem(key) !== null) throw new Error("Expected an empty synthetic price-book key.");
      localStorage.setItem(key, raw);
    }, { key: seed.key, raw: seed.raw });
    await watchStorage(context, seed, device);
    for (const step of ["open", "reopen"]) {
      await page.reload();
      await hydration(page);
      await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
      const { panel, receipt } = await inspect(page, device + " " + step);
      assert.equal(await page.evaluate(key => localStorage.getItem(key), seed.key), seed.raw);
      if (step === "open") {
        await scrollTo(panel.locator("[data-accepted-match-preview]"));
        await capture(cdp, device + "-west-preview");
        await scrollTo(receipt);
        await capture(cdp, device + "-east-receipt");
      }
    }
    report.observations.push({ label: device + " storage after reload", jobId: job, sha256: seed.hash, byteIdentical: true });
  } catch (error) {
    await capture(cdp, device + "-diagnostic");
    throw error;
  } finally { await context.close(); }
}

async function paired() {
  const seed = prepared(framedJob);
  const { context, page, cdp } = await isolated(1280, 800, seed);
  try {
    await watchStorage(context, seed, "paired component");
    await page.goto(origin + fixturePath);
    await inspect(page, "paired component desktop");
    const injected = await cdp.send("Runtime.evaluate", { expression: skill });
    if (injected.exceptionDetails) throw new Error(injected.exceptionDetails.text);
    for (const [kind, expectedWidth] of [["phone", 390], ["tablet", 820]]) {
      await page.evaluate(kind => { window.__mva[kind](); window.__mva.topLevel(false); }, kind);
      const frame = page.locator("iframe").last().contentFrame();
      const { panel } = await inspect(frame, "paired component " + kind);
      assert.equal(await panel.evaluate(() => innerWidth), expectedWidth);
      await scrollTo(panel.locator("[data-accepted-match-preview]"));
      const headingTop = await panel.getByRole("heading", { level: 3 }).evaluate(node => node.getBoundingClientRect().top);
      assert.ok(headingTop >= (kind === "phone" ? 50 : 24), "Component heading overlaps the simulated device status bar");
      report.observations.at(-1).headingTopCssPx = headingTop;
      await capture(cdp, "desktop-with-" + kind);
    }
    await page.evaluate(() => window.__mva.close());
    await page.goto(origin + fixturePath + "?locked=1");
    await inspect(page, "disabled component", { locked: true, selectWest: false });
    assert.equal(await page.evaluate(key => localStorage.getItem(key), seed.key), seed.raw);
  } finally { await context.close(); }
}

try {
  const html = await readFile(new URL("./view.html", import.meta.url), "utf8");
  const localRequire = createRequire(import.meta.url);
  const alias = {};
  try { localRequire.resolve("@pdf-lib/fontkit"); } catch {
    // The private clone can share an older installed dependency tree. Reuse the
    // adjacent coordinator's installed copy of the same PDF dependency.
    const coordinator = createRequire(path.resolve("..", "xray-engine-codex-t1", "package.json"));
    const manifest = coordinator.resolve("@pdf-lib/fontkit/package.json");
    const metadata = JSON.parse(await readFile(manifest, "utf8"));
    alias["@pdf-lib/fontkit"] = path.join(path.dirname(manifest), metadata.module ?? metadata.main);
    report.reusedDependency = { name: "@pdf-lib/fontkit", version: metadata.version };
  }
  server = await createServer({ plugins: [proofPlugin(html)], server: { host: "127.0.0.1", port: 8149, strictPort: true },
    resolve: { alias }, cacheDir: path.resolve(".cache/p04-browser-vite"), clearScreen: false });
  await server.listen();
  chrome = await chromium.launchServer({ channel: "chrome", headless: true,
    args: ["--disable-background-networking", "--disable-sync", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1"] });
  report.chromePid = chrome.process().pid;
  browser = await chromium.connect(chrome.wsEndpoint());
  for (const [name, width, height] of [["desktop", 1280, 800], ["phone", 390, 844], ["tablet", 834, 1112]]) await normal(name, width, height);
  await paired();
  assert.deepEqual(Object.keys(report.transforms).sort(), [...worksheetPatchPaths].sort());
  assert.deepEqual(report.priceBookWrites, []);
  assert.deepEqual(report.errors, []);
} catch (error) {
  report.failure = error.stack;
  process.exitCode = 1;
} finally {
  await browser?.close();
  await chrome?.close();
  await server?.close();
  report.finishedAt = new Date().toISOString();
  await writeFile(path.join(out, "browser.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ observations: report.observations.length, captures: report.captures.length, priceBookWrites: report.priceBookWrites, failure: report.failure }));
}
