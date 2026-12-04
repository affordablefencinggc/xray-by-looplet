// Z-11 stage 7 (2026-11-11): an expected-red run with NO edit of any source file. Loaded before the harness:
//   Z11_RED=commit-not-recorded node --import <file URL of this file> support-report-identity.mjs <base url> --expect-red --tag=commit-not-recorded
// It wraps playwright's chromium.launch so that every browser context the harness opens gets one Playwright route, installed before
// any page loads, that fetches the real module from the dev server, rewrites ONE text in the TRANSFORMED module and serves that.
// The text must be found exactly once in what the server sends, or the route fails the request, so a red run can never be silently
// green because nothing was rewritten. How many times the rewrite was served, per viewport, is written to red-route-<break>.json at
// exit. The file on disk is never touched: it is the same bytes after the run.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const name = process.env.Z11_RED;
const spec = JSON.parse(readFileSync(join(import.meta.dirname, "z11-red-predictions.json"), "utf8")).breaks[name];
if (!spec) throw new Error(`Z11_RED must name a break in z11-red-predictions.json, got ${name}`);
const served = {}, requests = {}, problems = [];
const launch = chromium.launch.bind(chromium);
chromium.launch = async (options) => {
  const browser = await launch(options);
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (contextOptions = {}) => {
    const context = await newContext(contextOptions);
    const vp = contextOptions.viewport ? `${contextOptions.viewport.width}x${contextOptions.viewport.height}` : "none";
    served[vp] ??= 0; requests[vp] ??= [];
    await context.route(`**${spec.module}*`, async (route) => {
      const url = route.request().url(); requests[vp].push(url);
      const response = await route.fetch(), before = await response.text(), count = before.split(spec.from).length - 1;
      if (count !== 1) { problems.push(`${vp}: ${url}: the text to rewrite was found ${count} times`); await route.fulfill({ status: 500, body: "red-route: text not found exactly once" }); return; }
      const headers = { ...response.headers() }; delete headers["content-length"]; delete headers["content-encoding"];
      served[vp] += 1;
      await route.fulfill({ response, body: before.replace(spec.from, () => spec.to), headers });
    });
    return context;
  };
  return browser;
};
process.on("exit", () => {
  writeFileSync(join(import.meta.dirname, `red-route-${name}.json`), JSON.stringify({ break: name, module: spec.module, from: spec.from, to: spec.to, served, requests, problems }, null, 2) + "\n");
});
