// Red runs with no source edit (wk-r3d, 2026-11-11). Passed to node with --import before an UNCHANGED journey: every browser context the
// journey opens gets a Playwright route that fetches ONE module from the dev server, rewrites one piece of its TRANSFORMED text and serves
// the rewrite. Nothing on disk changes. The break is named by the env var XRAY_ROUTE_BREAK; XRAY_ROUTE_BREAK_OUT is where the counts go
// (how many times the rewritten module was served, per viewport), written when the process exits.
import { writeFileSync } from "node:fs";
import playwright from "playwright";

export const BREAKS = {
  // Keyboard operation: arrow keys on a focused 3D canvas no longer mean pan or orbit.
  "arrows-do-nothing": { module: "/src/studio/orbitKeyboard.ts", find: "if (arrow) return event.shiftKey ? arrow[1] : arrow[0];", put: "if (arrow) return null;" },
  // Legible output: the model PNG footer lines come back empty (no name, no kind, no identity).
  "footer-lines-empty": { module: "/src/studio/modelExportFooter.ts", find: /return \[\n\t\tname,/g, put: "return [\"\", \"\", \"\"] || [\n\t\tname," },
  // Image download: the AI render download keeps the .png extension whatever the image type.
  "render-extension-always-png": { module: "/src/studio/RenderStudio.tsx", find: 'latestRender.mimeType === "image/jpeg" ? "jpg" : latestRender.mimeType === "image/webp" ? "webp" : "png"', put: '"png"' },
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
