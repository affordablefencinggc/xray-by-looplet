// Red runs with no source edit (wk-r3d, 2026-11-11). Passed to node with --import before an UNCHANGED journey: every browser context the
// journey opens gets a Playwright route that fetches ONE module from the dev server, rewrites one piece of its TRANSFORMED text and serves
// the rewrite. Nothing on disk changes. The break is named by the env var XRAY_ROUTE_BREAK; XRAY_ROUTE_BREAK_OUT is where the counts go
// (how many times the rewritten module was served, per viewport), written when the process exits.
import { writeFileSync } from "node:fs";
import playwright from "playwright";

export const BREAKS = {
  // The arithmetic of the reported distance: computed in centimetres and still labelled metres (the 2026-11-05 package's wrong-unit break, served instead of written).
  "wrong-unit": { module: "/src/studio/modelMeasurement.ts", find: "const distance = Math.hypot(...components);", put: "const distance = Math.hypot(...components) * 100;" },
  // The refusal in words (owner answer 35): the sentence shown with the disabled measure no longer says to set and verify the scale or that nothing is guessed.
  "refusal-words-dropped": { module: "/src/studio/planTraceGate.ts", find: "\"Set and verify the scale in Takeoff (Measure, Pick two points, Lock scale) to see the traced building. Nothing is guessed.\"", put: "\"Measuring is not available for this model.\"" },
};

const name = process.env.XRAY_ROUTE_BREAK;
const out = process.env.XRAY_ROUTE_BREAK_OUT;
if (name) {
  const brk = BREAKS[name];
  if (!brk) throw Error("unknown break " + name);
  const served = {}, requested = {};
  const key = (opts) => (opts?.viewport ? `${opts.viewport.width}x${opts.viewport.height}` : "default");
  const install = async (context, opts) => {
    const k = key(opts); served[k] ??= 0; requested[k] ??= 0;
    await context.route((url) => new URL(url).pathname === brk.module, async (route) => {
      requested[k]++;
      const response = await route.fetch(), before = await response.text();
      const body = typeof brk.find === "string" ? before.split(brk.find).join(brk.put) : before.replace(brk.find, brk.put);
      if (body !== before) served[k]++;
      const headers = { ...response.headers() }; delete headers["content-length"]; delete headers["content-encoding"];
      await route.fulfill({ response, body, headers });
    });
  };
  const launch = playwright.chromium.launch.bind(playwright.chromium);
  playwright.chromium.launch = async (...args) => {
    const browser = await launch(...args);
    const newContext = browser.newContext.bind(browser), newPage = browser.newPage.bind(browser);
    browser.newContext = async (opts = {}) => { const c = await newContext(opts); await install(c, opts); return c; };
    browser.newPage = async (opts = {}) => { const c = await browser.newContext(opts); return c.newPage(); };
    void newPage;
    return browser;
  };
  process.on("exit", () => { if (out) writeFileSync(out, JSON.stringify({ break: name, module: brk.module, served, requested }, null, 2) + "\n"); });
}
