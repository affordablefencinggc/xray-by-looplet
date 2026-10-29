// Owner decision 2026-10-29: no page of the app loads https://grok.com/grok-app-builder/extensions.js. This walk loads the app the way a person does, at
// desktop 1280x800 and tablet 834x1112 (headless, fresh profile each time), opens Drawings and Visualise, and records every network request the page makes.
// It checks: no request to grok.com (or any grok host); the served HTML names no extensions script; the web manifest and the home-screen icon the app links
// are still served by the app. Every other host the page contacts is listed, not hidden.
//   node no-grok-script.mjs <base url> <label: dev|built> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8139/";
const label = process.argv.find((a) => a === "dev" || a === "built") ?? "dev";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `no-grok-script-${label}-red${tag ? "-" + tag : ""}.json` : `no-grok-script-${label}.json`);
const evidence = makeEvidence({ schema: "xray.no-grok-script/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["scripts/grok-pwa-shared.mjs", "scripts/grok-pwa-plugin.mjs", "server/middleware/grok-pwa.ts", "vite.config.ts", "index.html"] });
evidence.server = label;
const shot = shotWriter({ packageDir, evidence, red, redDir: `runs-red-${label}${tag ? "-" + tag : ""}` });

let browser = null, failure = null;
const failedChecks = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: `${label} server`, steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) { failedChecks.push(`${vp.name}: ${id}`); if (!red) throw Error(`${vp.name}: ${id}: ${text}`); } };
    const origin = new URL(baseUrl).origin, hosts = new Map(), grok = [];
    const watch = (request) => {
      const url = request.url();
      if (!/^https?:/.test(url) || url.startsWith(origin)) return;
      const host = new URL(url).host;
      hosts.set(host, (hosts.get(host) ?? 0) + 1);
      if (/grok/i.test(host) || /extensions\.js/.test(url)) grok.push(url);
    };
    const context0 = await browser.newContext();     // the document the server sends, before any script runs
    const raw = await (await context0.request.get(baseUrl, { headers: { accept: "text/html" } })).text();
    const manifest = await context0.request.get(new URL("/__grok/manifest.webmanifest", baseUrl).href);
    const icon = await context0.request.get(new URL("/__grok/icon-180.png", baseUrl).href);
    await context0.close();
    note("the-served-html-names-no-extensions-script", `extensions.js in the HTML: ${/extensions\.js/.test(raw)}; grok.com in the HTML: ${/grok\.com/.test(raw)}`, !/extensions\.js|grok\.com/.test(raw));
    note("the-manifest-link-is-kept-and-served", `manifest link in the HTML: ${raw.includes('rel="manifest" href="/__grok/manifest.webmanifest"')}; /__grok/manifest.webmanifest ${manifest.status()} ${manifest.headers()["content-type"]}`,
      raw.includes('rel="manifest" href="/__grok/manifest.webmanifest"') && manifest.status() === 200);
    note("the-home-screen-icon-is-kept-and-served", `/__grok/icon-180.png ${icon.status()} ${icon.headers()["content-type"]}`, icon.status() === 200);
    const { context, page } = await boot(browser, vp, baseUrl, errors, );
    page.on("request", watch);
    await page.reload({ waitUntil: "domcontentloaded" });          // record from the first request of a full load
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
    await page.waitForTimeout(4000);
    for (const area of ["Drawings", "Visualise", "Estimate"]) {
      await page.getByRole("button", { name: area, exact: true }).first().click();
      await page.waitForTimeout(2500);
    }
    note("no-request-to-grok", `requests to a grok host or an extensions script: ${JSON.stringify(grok)}`, grok.length === 0);
    run.otherHosts = Object.fromEntries(hosts);
    note("other-hosts-the-page-contacts-are-listed", `hosts other than the app: ${JSON.stringify(run.otherHosts)}`, true);
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
    await page.waitForTimeout(800);
    await shot(page, vp.name, `01-app-loaded-${label}.png`, `The app loaded from the ${label} server, Drawings open`);
    await context.close();
    if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
  }
  if (red && failedChecks.length) failure = Error(`${failedChecks.length} checks failed, e.g. ${failedChecks.slice(0, 3).join(" | ")}`);
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `No-grok red run failed as expected: ${evidence.failure}` : "No-grok red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`No-grok PASS (${label}): ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
