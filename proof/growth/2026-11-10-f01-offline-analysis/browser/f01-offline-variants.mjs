// F-01 the project's own offline package opens with no connection.
// Journey (needs B-05's app-shell service worker): online, two synthetic files are imported as the fixture; with real events drawing
// A-101 revision P2 is registered and confirmed current under Project, a pre-pour checklist is added to the supporting documents and
// confirmed current, A-101 is opened once in Measure, and in the construction worksheet the offline package is taken from the project
// and "Check what this device holds" reports both files held, fingerprints checked. The browser is then closed, the app's address
// shut, every connection sent to a dead proxy, the network emulated offline and the HTTP cache deleted (B-05's method). On restart
// with no connection the app opens from its own copy; the device check is run again offline (both held), A-101 P2 opens in Measure
// from the register, and after the checklist's stored copy is removed from this device (a simulated loss, done in the page) the check
// says it will not open without a connection.
// Headless Chromium on a persistent throwaway profile, desktop 1280x800 and tablet 834x1112.
// Usage: node f01-offline-package.mjs [devServerUrl] [outName] [--proxy-port=8139]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createServer, request as httpRequest } from "node:http";
import { connect } from "node:net";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const positional = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const target = new URL(positional[0] ?? "http://127.0.0.1:8137/");
const outName = positional[1] ?? "f01-offline-package";
const runsRoot = outName === "f01-offline-package" ? "runs" : `runs-${outName}`;
const PROXY_PORT = Number((process.argv.find((a) => a.startsWith("--proxy-port=")) ?? "--proxy-port=8139").slice(13));
// wk-ph01 2026-11-09: the 2026-10-29 journey with three modes. sw: unchanged. no-sw: the app's offline worker is NOT allowed to register (its default in an automated browser), so the page that is already open
// keeps working with no connection (its device check and its drawing) and a RESTART with no connection does not open the app. sw-unvisited: the worker is on but Measure was never opened online; what a restart offline
// then shows of Measure and of a screen never opened online is recorded, not asserted.
const MODE = (process.argv.find((a) => a.startsWith("--mode=")) ?? "--mode=sw").slice(7);
if (!["sw", "no-sw", "sw-unvisited"].includes(MODE)) { console.error("unknown --mode " + MODE); process.exit(2); }
let probing = false; // set while a page is being asked for something it never loaded online: its failed loads are the finding, not a browser error
let goneOffline = false; // set once this page's network is taken away while it stays open
const origin = `http://127.0.0.1:${PROXY_PORT}`;
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const svg = (lines) => `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="white"/>${lines.map((l, i) => `<text x="20" y="${40 + 30 * i}">${l}</text>`).join("")}</svg>`;
const FILES = [
  { name: "Synthetic-A101-P2.svg", text: svg(["SYNTHETIC A-101 GROUND FLOOR", "Revision P2 - for proof only"]) },
  { name: "Synthetic-Pre-pour-checklist.svg", text: svg(["SYNTHETIC PRE-POUR CHECKLIST", "Formwork, reo, cover - for proof only"]) },
];
const SHA = Object.fromEntries(FILES.map((f) => [f.name, createHash("sha256").update(Buffer.from(f.text, "utf8")).digest("hex")]));
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const evidence = {
  schema: "xray.field.f01-offline-package/v2", mode: MODE, baseUrl: origin + "/", devServer: target.href, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src", "public"]) },
  fixture: { files: FILES.map((f) => ({ name: f.name, sha256: SHA[f.name] })), note: "synthetic SVG files written by this script and imported through the app's own import function" },
  offlineMethod: "B-05's: the app's address shut (connection refused), every browser connection sent to a dead proxy (127.0.0.1:9, loopback included), the browser's network emulated offline, and the profile's HTTP cache folder deleted; not an OS airplane-mode switch",
  input: "Playwright locator clicks (trusted mouse events), typing and native select choice; headless Chromium on a persistent throwaway profile.",
  runs: [], browserErrors: [],
};
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const flat = (s) => s.replace(/\s+/g, " ").trim();
const dirBytes = (dir) => { if (!existsSync(dir)) return 0; let n = 0; for (const e of readdirSync(dir, { recursive: true })) { try { const st = statSync(join(dir, String(e))); if (st.isFile()) n += st.size; } catch { /* raced */ } } return n; };

function startProxy() {
  const sockets = new Set();
  const server = createServer((req, res) => {
    const upstream = httpRequest({ host: target.hostname, port: target.port, method: req.method, path: req.url, headers: { ...req.headers, host: target.host } }, (up) => { res.writeHead(up.statusCode ?? 502, up.headers); up.pipe(res); });
    upstream.on("error", () => { if (!res.headersSent) res.writeHead(502); res.end(); });
    req.pipe(upstream);
  });
  server.on("upgrade", (req, socket, head) => {
    const up = connect(Number(target.port), target.hostname, () => {
      up.write(`${req.method} ${req.url} HTTP/1.1\r\n` + Object.entries({ ...req.headers, host: target.host }).map(([k, v]) => `${k}: ${v}`).join("\r\n") + "\r\n\r\n");
      if (head?.length) up.write(head);
      up.pipe(socket); socket.pipe(up);
    });
    const end = () => { up.destroy(); socket.destroy(); };
    up.on("error", end); socket.on("error", end); sockets.add(socket); sockets.add(up);
  });
  server.on("connection", (s) => { sockets.add(s); s.on("close", () => sockets.delete(s)); });
  return new Promise((done) => server.listen(PROXY_PORT, "127.0.0.1", () => done({ async close() { for (const s of sockets) s.destroy(); await new Promise((r) => server.close(() => r())); } })));
}
const refused = () => new Promise((done) => { const s = connect(PROXY_PORT, "127.0.0.1"); s.once("connect", () => { s.destroy(); done(false); }); s.once("error", () => done(true)); });

async function launch(profile, viewport, offline) {
  for (const name of ["Sessions", "Session Storage"]) rmSync(join(profile, "Default", name), { recursive: true, force: true });
  const context = await chromium.launchPersistentContext(profile, { headless: true, viewport, deviceScaleFactor: 1, offline,
    args: ["--no-first-run", "--disable-background-networking", ...(offline ? ["--proxy-server=http://127.0.0.1:9", "--proxy-bypass-list=<-loopback>"] : [])] });
  if (MODE !== "no-sw") await context.addInitScript(() => { try { localStorage.setItem("xray.offline-shell.automation", "allow"); } catch { /* opaque */ } });
  if (offline) await context.setOffline(true);
  const page = await context.newPage();
  for (const other of context.pages()) if (other !== page) await other.close().catch(() => {});
  page.setDefaultTimeout(60_000);
  return { context, page };
}

async function runOne(spec) {
  const runDir = join(packageDir, runsRoot, spec.name);
  mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-f01-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [], found: {} };
  evidence.runs.push(run);
  const check = (id, detail) => run.checks.push({ id, pass: true, ...detail });
  let proxy = await startProxy().catch((error) => { rmSync(profile, { recursive: true, force: true }); throw error; });
  let { context, page } = await launch(profile, spec.viewport, false);
  const errorsOf = (p, offline) => {
    p.on("console", (m) => { if (m.type() !== "error") return; const t = m.text(); if ((offline || goneOffline) && /Failed to load resource|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION_REFUSED|WebSocket|\[vite\]|Failed to fetch|NetworkError|get-session|net::ERR|Failed to send error to Vite server/.test(t)) return; if (probing) { (evidence.probeErrors ??= []).push(`console[${spec.name}]: ${t}`); return; } evidence.browserErrors.push(`console[${spec.name}${offline ? " offline" : ""}]: ${t}`); });
    p.on("pageerror", (e) => { if (probing) { (evidence.probeErrors ??= []).push(`page[${spec.name}]: ${e.message}`); return; } evidence.browserErrors.push(`page[${spec.name}${offline ? " offline" : ""}]: ${e.message}`); });
  };
  errorsOf(page, false);
  const shot = async (file, label, target, block = "start") => {
    if (target) { await target.evaluate((e, b) => e.scrollIntoView({ block: b }), block); await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(250); }
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `${runsRoot}/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.waitForTimeout(200); };
  const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.fill(value); await page.waitForTimeout(60); };
  const choose = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.selectOption(value); await page.waitForTimeout(150); };
  const state = (body, arg) => page.evaluate(async ({ body, arg }) => { const { useStudio } = await import("/src/studio/store.ts"); return new Function("s", "arg", body)(useStudio.getState(), arg); }, { body, arg });
  const poll = async (body, arg, label) => { for (let i = 0; i < 150; i += 1) { if (await state(body, arg)) return; await page.waitForTimeout(200); } throw new Error(`timed out: ${label}`); };
  const settle = () => page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  let form;
  const openWorksheet = async () => {
    await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
    const workbench = page.locator(".industry-workbench");
    await workbench.waitFor({ timeout: 60_000 });
    if (!(await workbench.evaluate((el) => el.hasAttribute("open")))) await press(workbench.locator("> summary"));
    await choose(workbench.getByLabel("Industry worksheet", { exact: true }), "construction");
    await page.keyboard.press("Escape");
    form = workbench.locator("form[data-construction-worksheet]");
    await form.waitFor({ timeout: 60_000 });
  };
  const offlineText = async () => flat(await form.locator('[data-construction-section="offline-package"]').innerText());
  const checkDevice = async () => {
    const before = await form.locator("[data-offline-project]").innerText();
    await press(form.getByRole("button", { name: "Check what this device holds", exact: true }));
    for (let i = 0; i < 100 && (await form.locator("[data-offline-project]").innerText()) === before; i += 1) await page.waitForTimeout(200);
    await form.getByRole("button", { name: "Check what this device holds", exact: true }).waitFor();
    await press(form.getByRole("button", { name: "Calculate construction draft", exact: true }));
    await form.locator("[data-construction-result]").waitFor();
  };
  try {
    // 1. Online: the fixture files, the register, the supporting document, Measure once, the worksheet's package and device check.
    await page.goto(origin + "/", { waitUntil: "domcontentloaded", timeout: 120_000 });
    await settle();
    const ids = await page.evaluate(async (files) => {
      const { useStudio } = await import("/src/studio/store.ts");
      const { inspectPlanBytes } = await import("/src/studio/documents.ts");
      for (const f of files) await useStudio.getState().importPlan(await inspectPlanBytes({ name: f.name, bytes: new TextEncoder().encode(f.text), source: "web" }, "2026-10-29T00:00:00.000Z"));
      const docs = useStudio.getState().job.documents;
      return Object.fromEntries(files.map((f) => [f.name, docs.find((d) => d.name === f.name)?.id]));
    }, FILES);
    await press(page.getByRole("button", { name: "Project", exact: true }));
    const dialog = page.locator('dialog[aria-label="Project"]');
    const register = dialog.locator('section[aria-label="Project source drawing register"]');
    await register.waitFor();
    const field = (label) => register.locator(`.sdr-source-form label.sdr-field:has(> span:text-matches("^${label}", "i"))`).locator("input, select").first();
    await choose(field("Source file name"), ids["Synthetic-A101-P2.svg"]);
    await press(register.getByRole("radio", { name: "Register as a new drawing" }));
    await fill(field("Drawing title"), "Ground floor");
    await fill(field("Drawing number"), "A-101");
    await fill(field("Revision label"), "P2");
    await fill(field("Issue date"), "2026-10-15");
    await press(register.getByRole("button", { name: "Register source drawing", exact: true }));
    const issue = register.locator(".sdr-issue").first();
    await issue.waitFor();
    await press(issue.getByRole("button", { name: "Confirm source metadata", exact: true }));
    await issue.getByRole("button", { name: "Reopen metadata review", exact: true }).waitFor();
    assert.equal(await issue.locator(".sdr-status").getAttribute("aria-label"), "Revision status: Current");
    const details = dialog.locator("details.project-supporting-documents");
    if (!(await details.evaluate((el) => el.hasAttribute("open")))) await press(details.locator("> summary"));
    const supporting = details.locator(".supporting-document-register");
    const addForm = supporting.getByRole("region", { name: "Add a supporting document" }).locator("form");
    await choose(addForm.locator("label:has(> span:text-is('Imported source file')) select"), ids["Synthetic-Pre-pour-checklist.svg"]);
    await choose(addForm.locator("label:has(> span:text-is('Document type')) select"), "specification");
    await fill(addForm.locator("label:has(> span:text-is('Title as shown on the source')) input"), "Pre-pour checklist");
    await press(addForm.getByRole("button", { name: "Add supporting document", exact: true }));
    const entry = supporting.locator("article.sdr-support-entry", { has: page.locator('h4:text-is("Pre-pour checklist")') });
    await entry.waitFor();
    await choose(entry.locator("label:has(> span:text-is('Review state')) select"), "confirmed-current");
    await press(entry.getByRole("button", { name: "Save document details", exact: true }));
    await page.waitForFunction(() => [...document.querySelectorAll("article.sdr-support-entry .sdr-support-status")].some((s) => s.textContent?.trim() === "Confirmed current"));
    // In sw-unvisited mode Measure is never opened online: the drawing is registered and confirmed, and that is all.
    if (MODE !== "sw-unvisited") {
      await press(issue.getByRole("button", { name: "Review this issue in Measure", exact: true }));
      await page.locator('.measure-document-preview[data-source-ready="true"] img.document-source-page').waitFor({ timeout: 60_000 });
    } else {
      // the Project dialog is closed by hand (opening Measure would have closed it)
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden", timeout: 15_000 }).catch(() => {});
    }
    check("register-and-checklist-online", { drawing: "A-101 P2 current", checklist: "Pre-pour checklist confirmed current" });

    await openWorksheet();
    await press(form.getByLabel("Take this project's current drawings and confirmed documents offline", { exact: true }));
    const need = flat(await form.locator("[data-offline-project]").innerText());
    assert.match(need, /The crew needs 2 files: A-101 revision P2; Pre-pour checklist\./, need);
    await checkDevice();
    let text = await offlineText();
    assert.match(text, /2 required, 2 bundled/, text);
    assert.ok(text.includes("Drawing A-101 revision P2 (Synthetic-A101-P2.svg): held on this device, its fingerprint checked."), text);
    assert.ok(text.includes("Document Pre-pour checklist (Synthetic-Pre-pour-checklist.svg): held on this device, its fingerprint checked."), text);
    assert.match(text, /No issues reported by this check\./, text);
    check("online-device-check-complete", {});
    const controls = form.locator("fieldset", { has: page.locator('legend:text-is("Offline field package")') });
    const controlText = flat(await controls.innerText());
    assert.ok(controlText.includes("This device was last checked at"), controlText);
    assert.equal(await controls.getByLabel("Take this project's current drawings and confirmed documents offline", { exact: true }).isChecked(), true);
    await shot("00-online-package-controls.png", "Online: the worksheet's offline package taken from the project, the files it needs, and the device check button", controls);
    await shot("01-online-package.png", "Online: the offline package taken from the project, both files held on this device", form.locator('[data-construction-section="offline-package"]'));
    await poll("return s.lastSavedJobRevision === s.job.revision", null, "project saved");
    await page.waitForFunction(() => document.documentElement.dataset.offlineShell !== undefined, null, { timeout: 180_000 }).catch(() => {});
    run.found.offlineShell = await page.evaluate(() => document.documentElement.dataset.offlineShell ?? null);
    run.found.keptFiles = await page.evaluate(async () => (await caches.has("xray-shell-v1")) ? (await (await caches.open("xray-shell-v1")).keys()).length : 0);
    await page.waitForTimeout(1500);

    if (MODE === "no-sw") {
      // 2a. No worker is registered (asserted). The network is taken away while THIS page stays open: its device check and its drawing still work, because they read this device's own storage.
      assert.equal(run.found.offlineShell === "ready", false, "the app's offline worker did not register in this mode");
      run.found.serviceWorkers = await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length);
      assert.equal(run.found.serviceWorkers, 0, "no service worker is registered");
      await proxy.close(); proxy = null;
      run.found.addressRefused = await refused();
      assert.equal(run.found.addressRefused, true, "nothing listens on the app's address any more");
      await context.setOffline(true);
      goneOffline = true;
      run.found.networkProbeOpenPage = await page.evaluate(async (devServer) => {
        const probe = async (url) => { try { const r = await fetch(url, { cache: "no-store" }); return "answered " + r.status; } catch (e) { return "failed: " + e.message; } };
        return { serverCall: await probe("/api/auth/get-session"), appAddress: await probe("/"), devServerDirect: await probe(devServer + "@vite/client") };
      }, target.href);
      assert.match(run.found.networkProbeOpenPage.appAddress, /^failed/, "the app's own address cannot be reached");
      await openWorksheet();
      await checkDevice();
      text = await offlineText();
      assert.ok(text.includes("Drawing A-101 revision P2 (Synthetic-A101-P2.svg): held on this device, its fingerprint checked."), text);
      assert.ok(text.includes("Document Pre-pour checklist (Synthetic-Pre-pour-checklist.svg): held on this device, its fingerprint checked."), text);
      assert.match(text, /No issues reported by this check\./, text);
      check("open-page-offline-device-check-complete", { networkProbe: run.found.networkProbeOpenPage });
      await press(page.getByRole("button", { name: "Project", exact: true }));
      const openIssue = page.locator('dialog[aria-label="Project"] section[aria-label="Project source drawing register"] .sdr-issue').first();
      await press(openIssue.getByRole("button", { name: "Review this issue in Measure", exact: true }));
      await page.locator('.measure-document-preview[data-source-ready="true"] img.document-source-page').waitFor({ timeout: 60_000 });
      const stillShown = await state("return { pane: s.pane, sha: s.activePlanBinary?.sha256 ?? null };");
      assert.equal(stillShown.sha, SHA["Synthetic-A101-P2.svg"], "the drawing opened offline on the open page is the registered original, byte for byte");
      check("open-page-offline-drawing-opens", { sha256: stillShown.sha });
      await shot("05-open-page-offline-drawing.png", "No worker, network gone, the page left open: A-101 P2 opened in Measure from this device's storage", page.locator(".measure-document-preview").first(), "center");
      // 2b. The browser is closed and started again with no connection: nothing can serve the app, so it does not open.
      await context.close();
      const cacheDir = join(profile, "Default", "Cache");
      run.found.httpCacheBytesDeleted = dirBytes(cacheDir);
      rmSync(cacheDir, { recursive: true, force: true });
      goneOffline = false;
      ({ context, page } = await launch(profile, spec.viewport, true));
      errorsOf(page, true);
      let navigation = "opened";
      probing = true;
      try { await page.goto(origin + "/", { waitUntil: "domcontentloaded", timeout: 45_000 }); } catch (error) { navigation = String(error.message).split("\n")[0]; }
      await page.waitForTimeout(1500);
      probing = false;
      run.found.restart = { navigation, url: page.url(), appLoaded: (await page.locator('[data-hydration-status="ready"]').count()) > 0 };
      assert.notEqual(navigation, "opened", "the restart did not open the app");
      assert.equal(run.found.restart.appLoaded, false, "the app did not load");
      check("restart-offline-without-a-worker-does-not-open", run.found.restart);
      await shot("06-restart-offline-no-worker.png", "No worker, no connection, the browser restarted: the app does not open", null);
      return;
    }

    // 2. The network taken away (B-05's method).
    await context.close();
    await proxy.close(); proxy = null;
    run.found.addressRefused = await refused();
    assert.equal(run.found.addressRefused, true, "nothing listens on the app's address any more");
    const httpCache = join(profile, "Default", "Cache");
    run.found.httpCacheBytesDeleted = dirBytes(httpCache);
    rmSync(httpCache, { recursive: true, force: true });

    // 3. Offline restart: the app, the package check, the drawing.
    ({ context, page } = await launch(profile, spec.viewport, true));
    errorsOf(page, true);
    const answered = { fromServiceWorker: 0, fromNetwork: [] };
    page.on("response", (r) => { if (r.fromServiceWorker()) answered.fromServiceWorker++; else if (/^https?:/.test(r.url())) answered.fromNetwork.push(r.status() + " " + r.url()); });
    await page.goto(origin + "/", { waitUntil: "domcontentloaded", timeout: 90_000 });
    await settle();
    run.found.networkProbe = await page.evaluate(async (devServer) => {
      const probe = async (url) => { try { const r = await fetch(url, { cache: "no-store" }); return "answered " + r.status; } catch (e) { return "failed: " + e.message; } };
      return { serverCall: await probe("/api/auth/get-session"), devServerDirect: await probe(devServer + "@vite/client") };
    }, target.href);
    assert.match(run.found.networkProbe.serverCall, /^failed/, "a server call cannot reach the network");
    assert.match(run.found.networkProbe.devServerDirect, /^failed/, "the development server cannot be reached directly");
    await openWorksheet();
    await checkDevice();
    text = await offlineText();
    assert.ok(text.includes("Drawing A-101 revision P2 (Synthetic-A101-P2.svg): held on this device, its fingerprint checked."), text);
    assert.ok(text.includes("Document Pre-pour checklist (Synthetic-Pre-pour-checklist.svg): held on this device, its fingerprint checked."), text);
    assert.match(text, /No issues reported by this check\./, text);
    check("offline-device-check-complete", { networkProbe: run.found.networkProbe });
    await shot("02-offline-package.png", "Offline restart, no connection: the device check run again, both files held", form.locator('[data-construction-section="offline-package"]'));

    await press(page.getByRole("button", { name: "Project", exact: true }));
    const offlineIssue = page.locator('dialog[aria-label="Project"] section[aria-label="Project source drawing register"] .sdr-issue').first();
    if (MODE === "sw-unvisited") {
      // Recorded, not asserted: Measure was never opened online. Does it open on a restart with no connection? (Its failed loads, if any, are the finding.)
      probing = true;
      let measure = "opened";
      try {
        await press(offlineIssue.getByRole("button", { name: "Review this issue in Measure", exact: true }));
        await page.locator('.measure-document-preview[data-source-ready="true"] img.document-source-page').waitFor({ timeout: 25_000 });
      } catch (error) { measure = "did not open: " + String(error.message).split("\n")[0]; }
      const shownU = await state("return { pane: s.pane, sha: s.activePlanBinary?.sha256 ?? null };").catch(() => ({ pane: null, sha: null }));
      run.found.measureNeverOpenedOnline = { measure, pane: shownU.pane, shaIsTheRegisteredOriginal: shownU.sha === SHA["Synthetic-A101-P2.svg"] };
      await shot("03u-offline-measure-never-opened-online.png", "Offline restart, Measure never opened online: what the drawing screen shows", null);
      // A second screen that was never opened online: the 3D view.
      let visualise = "opened";
      try {
        await press(page.getByLabel("Main workflow").getByRole("button", { name: "Visualise", exact: true }));
        await page.locator("canvas").first().waitFor({ timeout: 25_000 });
      } catch (error) { visualise = "did not open: " + String(error.message).split("\n")[0]; }
      run.found.visualiseNeverOpenedOnline = { visualise, bodyStart: flat((await page.locator("body").innerText().catch(() => "")).slice(0, 240)) };
      await shot("03v-offline-visualise-never-opened-online.png", "Offline restart, the 3D view never opened online: what it shows", null);
      probing = false;
      check("recorded-what-a-restart-offline-does-with-screens-never-opened-online", { measure: run.found.measureNeverOpenedOnline, visualise: run.found.visualiseNeverOpenedOnline });
      run.found.answeredFromDevice = answered.fromServiceWorker;
      run.found.answeredByNetwork = answered.fromNetwork;
      return;
    } else {
    await press(offlineIssue.getByRole("button", { name: "Review this issue in Measure", exact: true }));
    await page.locator('.measure-document-preview[data-source-ready="true"] img.document-source-page').waitFor({ timeout: 60_000 });
    const shown = await state("return { pane: s.pane, sha: s.activePlanBinary?.sha256 ?? null };");
    assert.equal(shown.pane, "measure");
    assert.equal(shown.sha, SHA["Synthetic-A101-P2.svg"], "the drawing opened offline is the registered original, byte for byte");
    check("drawing-opens-offline", { sha256: shown.sha });
    await shot("03-offline-drawing.png", "Offline: A-101 P2 opened in Measure from the register, its original read from this device", page.locator(".measure-document-preview").first(), "center");
    }

    // 4. A simulated loss: the checklist's stored copy removed from this device, then the check again.
    await page.evaluate(async (docId) => {
      const { useStudio } = await import("/src/studio/store.ts");
      const { createBrowserPlanStore } = await import("/src/studio/documents.ts");
      await createBrowserPlanStore().remove(useStudio.getState().job.id, docId);
    }, ids["Synthetic-Pre-pour-checklist.svg"]);
    await openWorksheet();
    await checkDevice();
    text = await offlineText();
    assert.ok(text.includes("Document Pre-pour checklist (Synthetic-Pre-pour-checklist.svg): not held on this device."), text);
    assert.ok(text.includes("Document Pre-pour checklist is not held on this device, so it will not open without a connection."), text);
    assert.match(text, /The package is not complete\./, text);
    check("missing-copy-is-said", {});
    await shot("04-offline-missing-copy.png", "Offline, after the checklist's stored copy is removed from this device: the check says it will not open without a connection", form.locator('[data-construction-section="offline-package"]'));
    run.found.answeredFromDevice = answered.fromServiceWorker;
    run.found.answeredByNetwork = answered.fromNetwork;
    assert.equal(answered.fromNetwork.length, 0, "no answer came from the network");
    assert.ok(answered.fromServiceWorker > 20, "the app's files came from its own copy on this device");
  } finally {
    await context.close().catch(() => {});
    if (proxy) await proxy.close().catch(() => {});
    // Removing the throwaway profile never decides the run: Chrome can hold a file for a moment after closing.
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { console.warn(`profile not removed: ${profile}`); }
  }
}

let failure = null;
try {
  for (const spec of RUNS) await runOne(spec);
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
} catch (error) {
  failure = error;
}
evidence.completedAt = new Date().toISOString();
evidence.result = failure ? "FAIL" : "PASS";
if (failure) evidence.failure = String(failure.stack ?? failure).split("\n").slice(0, 6).join("\n");
writeFileSync(join(browserDir, `${outName}.json`), `${JSON.stringify(evidence, null, 2)}\n`);
console.log(`${evidence.result}: ${evidence.runs.map((r) => `${r.name} ${r.checks.length} checks`).join("; ")}${failure ? `\n${evidence.failure}` : ""}`);
process.exit(failure ? 1 : 0);
