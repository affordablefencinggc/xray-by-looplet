// B-05: an airplane-mode restart restores the drawing and the attached original.
// Headless Chromium on a persistent throwaway profile, desktop 1280x800 and tablet 834x1112, real clicks and the real file chooser.
//
//   node b05-offline-restart.mjs <dev server url> [--expect-red] [--tag=name] [--viewport=desktop|tablet]
//
// The app is reached through a small proxy this script owns (http://127.0.0.1:<PROXY_PORT>/ -> the dev server), so "the network is
// gone" can be made real: for the restart the proxy is shut (nothing listens on that address any more) AND the browser is started
// with its network emulated offline. The browser's ordinary HTTP cache is deleted from the profile folder before the restart, so
// nothing can come from it. What the app may use after the restart is only what it kept on the device: its service worker's copy of
// its own files, and the project's records in localStorage and IndexedDB.
//
// The service worker is not registered in an automated browser unless the run opts in (src/lib/offline-shell.ts explains why);
// this run opts in by setting localStorage["xray.offline-shell.automation"] = "allow" before the app loads. Nothing else differs
// from a person's browser.
import assert from "node:assert/strict";
import { createServer, request as httpRequest } from "node:http";
import { connect } from "node:net";
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { makeEvidence, shotWriter, finish, clean, selectedViewports, viewportFilter, freshProfile, removeProfile, sha, watchErrors } from "../../2026-10-27-lifecycle-lib/lib.mjs";

const target = new URL(process.argv[2] ?? "http://127.0.0.1:8126/");
const PROXY_PORT = Number((process.argv.find((a) => a.startsWith("--proxy-port=")) ?? "--proxy-port=8128").slice(13));
const origin = `http://127.0.0.1:${PROXY_PORT}`;
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const vpSuffix = viewportFilter() ? "-" + viewportFilter() : "";
const resultPath = join(import.meta.dirname, `b05-offline-restart${red ? "-red" + (tag ? "-" + tag : "") : ""}${vpSuffix}.json`);
const PLAN = "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const evidence = makeEvidence({ schema: "xray.b05.offline-restart/v1", baseUrl: origin + "/", mode: red ? "red" : "green", repoRoot, fixtures: { plan: PLAN },
  sourcePaths: ["public/xray-sw.js", "src/lib/offline-shell.ts", "src/routes/__root.tsx"] });
evidence.devServer = target.href;
evidence.photoFixture = { name: "gate-post.png", bytes: PNG.length, sha256: sha(PNG), note: "an invented 1x1 PNG" };
evidence.offlineMethod = "the app's address shut (connection refused), every browser connection sent to a dead proxy (127.0.0.1:9, loopback included), the browser's network emulated offline, and the profile's HTTP cache folder deleted; not an OS airplane-mode switch";
const shot = shotWriter({ packageDir, evidence, red });
const t0 = Date.now(); const step = (name) => console.log(`[${Math.round((Date.now() - t0) / 1000)}s] ${name}`);

// ---------------------------------------------------------------- the proxy this script owns
function startProxy() {
  const sockets = new Set();
  const server = createServer((req, res) => {
    const upstream = httpRequest({ host: target.hostname, port: target.port, method: req.method, path: req.url, headers: { ...req.headers, host: target.host } }, (up) => {
      res.writeHead(up.statusCode ?? 502, up.headers); up.pipe(res);
    });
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
  return new Promise((resolve) => server.listen(PROXY_PORT, "127.0.0.1", () => resolve({
    async close() { for (const s of sockets) s.destroy(); await new Promise((r) => server.close(() => r())); },
  })));
}
async function refused() {
  return await new Promise((resolve) => { const s = connect(PROXY_PORT, "127.0.0.1"); s.once("connect", () => { s.destroy(); resolve(false); }); s.once("error", () => resolve(true)); });
}

// ---------------------------------------------------------------- the browser
async function launch(profile, vp, offline) {
  // A closed profile reopens the tab it had (session restore); that second tab would hold the editing lock. The relaunch is the
  // person opening the app again, so the old session is dropped; the stored data is untouched.
  for (const name of ["Sessions", "Session Storage"]) rmSync(join(profile, "Default", name), { recursive: true, force: true });
  const context = await chromium.launchPersistentContext(profile, { headless: true, viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, offline,
    // Offline, every connection (loopback included) is also sent to a proxy address where nothing listens, so it fails at once.
    args: ["--no-first-run", "--disable-background-networking", ...(offline ? ["--proxy-server=http://127.0.0.1:9", "--proxy-bypass-list=<-loopback>"] : [])] });
  await context.addInitScript(() => {
    Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); };
    try { localStorage.setItem("xray.offline-shell.automation", "allow"); } catch { /* opaque origin */ }
  });
  if (offline) await context.setOffline(true);
  const page = await context.newPage();
  for (const other of context.pages()) if (other !== page) await other.close().catch(() => {});
  page.setDefaultTimeout(60000);
  return { context, page };
}
const appState = (page) => page.evaluate(async () => {
  const { useStudio } = await import("/src/studio/store.ts");
  const s = useStudio.getState(), doc = s.job.documents.find((d) => d.id === s.job.activeDocumentId);
  const { createBrowserPhotoStore } = await import("/src/studio/evidence.ts");
  const photos = await createBrowserPhotoStore().list(s.job.id);
  const hex = async (bytes) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const preview = document.querySelector(".measure-document-preview[data-source-ready='true'] img.document-source-page");
  return { jobId: s.job.id, jobName: s.job.name, revision: s.job.revision, savedRevision: s.lastSavedJobRevision ?? null,
    documentName: doc?.name ?? null, planSha: s.activePlanBinary?.sha256 ?? null,
    photoRecords: s.job.photos.map((p) => ({ name: p.name, sha256: p.sha256 })),
    photoBytes: await Promise.all(photos.map(async (p) => ({ name: p.name, sha256: await hex(p.bytes) }))),
    previewLoaded: preview instanceof HTMLImageElement && preview.complete && preview.naturalWidth > 0,
    onLine: navigator.onLine, controlled: !!navigator.serviceWorker?.controller, offlineShell: document.documentElement.dataset.offlineShell ?? null };
});
const shellCount = (page) => page.evaluate(async () => (await caches.has("xray-shell-v1")) ? (await (await caches.open("xray-shell-v1")).keys()).length : 0);
async function showDrawing(page) {
  const measureIt = page.getByRole("button", { name: "Measure it", exact: true }).first();
  if (await measureIt.count() && await measureIt.isVisible()) await measureIt.click();
  else await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await page.locator('.measure-document-preview[data-source-ready="true"] img.document-source-page').waitFor({ timeout: 60000 });
}
const dirBytes = (dir) => { if (!existsSync(dir)) return 0; let n = 0; for (const e of readdirSync(dir, { recursive: true })) { try { const st = statSync(join(dir, String(e))); if (st.isFile()) n += st.size; } catch { /* raced */ } } return n; };

let proxy = null;
try {
  for (const vp of selectedViewports()) {
    const errors = [], found = {}, profile = freshProfile("b05-" + vp.name.split("-")[0]);
    evidence.runs.push({ viewport: vp.name, found, errors });
    try {
      step(vp.name + " online session");
      // ---- 1. online: open the app, a drawing through the file chooser and an evidence photo through Checks
      proxy = await startProxy();
      let { context, page } = await launch(profile, vp, false);
      watchErrors(page, errors);
      evidence.browser = { channel: "chromium", headless: true, version: context.browser()?.version() ?? null };
      await page.goto(origin + "/", { waitUntil: "domcontentloaded", timeout: 120000 });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
      found.webdriver = await page.evaluate(() => navigator.webdriver === true);
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
      await chooser.setFiles(join(repoRoot, PLAN));
      await page.waitForFunction(async (want) => { const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState(); return s.activePlanBinary?.sha256 === want && s.lastSavedJobRevision === s.job.revision; }, sha(readFileSync(join(repoRoot, PLAN))), { timeout: 90000 });
      step("drawing imported");
      await showDrawing(page);
      await page.getByRole("button", { name: "Checks", exact: true }).first().click();
      await page.getByRole("button", { name: "Evidence & exports", exact: true }).click();
      await page.locator('input[aria-label="Choose site evidence photos"]').setInputFiles({ name: "gate-post.png", mimeType: "image/png", buffer: PNG });
      await page.waitForFunction(async () => { const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState(); return s.job.photos.length === 1 && s.lastSavedJobRevision === s.job.revision; }, null, { timeout: 30000 });
      await page.keyboard.press("Escape").catch(() => {});
      step("photo added");
      // The offline copy reports once it has kept the files the page loaded (it is not asserted here: the restart decides).
      await page.waitForFunction(() => document.documentElement.dataset.offlineShell !== undefined, null, { timeout: 180000 }).catch(() => {});
      await showDrawing(page);
      await page.waitForTimeout(1500);
      found.before = await appState(page);
      found.before.keptFiles = await shellCount(page);
      assert.equal(found.before.planSha, sha(readFileSync(join(repoRoot, PLAN))), "the drawing's original bytes are the fixture's");
      assert.deepEqual(found.before.photoBytes.map((p) => p.sha256), [sha(PNG)], "the photo's original bytes are the fixture's");
      assert.equal(found.before.savedRevision, found.before.revision, "the project is saved before the browser is closed");
      await shot(page, vp.name, "01-online-drawing-and-photo-saved.png", "online: the drawing open in Takeoff, saved on this device, before the browser is closed");

      step("offline copy: " + found.before.offlineShell + ", " + found.before.keptFiles + " files");
      // ---- 2. close the browser, take the network away, delete the HTTP cache
      await context.close();
      await proxy.close(); proxy = null;
      found.addressRefusesConnections = await refused();
      assert.equal(found.addressRefusesConnections, true, "nothing listens on the app's address any more");
      const httpCache = join(profile, "Default", "Cache");
      found.httpCacheBytesDeleted = dirBytes(httpCache);
      rmSync(httpCache, { recursive: true, force: true });
      found.serviceWorkerFolderBytes = dirBytes(join(profile, "Default", "Service Worker"));

      step("restart offline");
      // ---- 3. restart offline
      ({ context, page } = await launch(profile, vp, true));
      const answered = { fromServiceWorker: 0, fromNetwork: [] }, failed = [];
      // blob: and data: addresses are the page's own in-memory objects (the drawing and the photo read from this device), not network answers.
      page.on("response", (r) => { if (r.fromServiceWorker()) answered.fromServiceWorker++; else if (/^https?:/.test(r.url())) answered.fromNetwork.push(r.status() + " " + r.url()); else answered.local = (answered.local ?? 0) + 1; });
      page.on("requestfailed", (r) => failed.push(r.url() + " " + (r.failure()?.errorText ?? "")));
      const offlineConsole = []; page.on("console", (m) => { if (offlineConsole.length < 60) offlineConsole.push(m.type() + ": " + clean(m.text()).slice(0, 300)); });
      found.offlineConsole = offlineConsole; found.offlineFailed = failed; found.offlineAnswered = answered;
      watchErrors(page, errors, /Failed to load resource|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION_REFUSED|WebSocket|\[vite\]|Failed to fetch|NetworkError|get-session|net::ERR/);
      let opened = null;
      try { await page.goto(origin + "/", { waitUntil: "domcontentloaded", timeout: 60000 }); opened = "loaded"; }
      catch (error) { opened = clean(error.message.split("\n")[0]); }
      found.offlineOpen = opened;
      if (opened !== "loaded") {
        await shot(page, vp.name, "02-offline-restart.png", "offline restart: what the browser shows").catch(() => {});
        assert.equal(opened, "loaded", "the app opens after an offline restart");
      }
      try { await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); }
      catch (error) { found.pagesOpen = context.pages().map((p) => p.url()); found.bodyText = clean((await page.locator("body").innerText().catch(() => "")).slice(0, 600)); await shot(page, vp.name, "02-offline-restart-not-ready.png", "offline restart: the app did not finish opening").catch(() => {}); throw error; }
      step("hydrated offline");
      found.after = await appState(page);
      // navigator.onLine is recorded as the browser reports it (the headless browser's emulation does not always change it);
      // what decides is that no network answer is possible: a server call and the development server's own address both fail.
      found.networkProbe = await page.evaluate(async (devServer) => {
        const probe = async (url) => { try { const r = await fetch(url, { cache: "no-store" }); return "answered " + r.status; } catch (e) { return "failed: " + e.message; } };
        return { serverCall: await probe("/api/auth/get-session"), devServerDirect: await probe(devServer + "@vite/client") };
      }, target.href);
      assert.match(found.networkProbe.serverCall, /^failed/, "a server call cannot reach the network");
      assert.match(found.networkProbe.devServerDirect, /^failed/, "the development server cannot be reached directly either");
      assert.equal(found.after.jobId, found.before.jobId, "the same project is open");
      assert.equal(found.after.jobName, found.before.jobName);
      assert.equal(found.after.revision, found.before.revision, "the saved revision is back");
      await showDrawing(page);
      found.after = await appState(page);
      assert.equal(found.after.previewLoaded, true, "the drawing is shown");
      assert.equal(found.after.planSha, found.before.planSha, "the drawing's original bytes are back, byte for byte");
      assert.equal(found.after.documentName, found.before.documentName);
      await shot(page, vp.name, "02-offline-restart-drawing-shown.png", "offline restart: the same drawing shown in Takeoff, no network");
      assert.deepEqual(found.after.photoBytes, found.before.photoBytes, "the attached photo's original bytes are back, byte for byte");
      assert.deepEqual(found.after.photoRecords, found.before.photoRecords);
      await page.getByRole("button", { name: "Checks", exact: true }).first().click();
      await page.getByRole("button", { name: "Evidence & exports", exact: true }).click();
      await page.waitForTimeout(800);
      const photoView = await page.locator("img").evaluateAll((imgs) => {
        const hit = imgs.find((i) => (/gate-post/i.test(i.alt || "") || /gate-post/i.test(i.closest("figure,li,article")?.textContent || "")) && i.complete && i.naturalWidth > 0);
        if (!hit) return { shown: false };
        hit.scrollIntoView({ block: "center" });
        return { shown: true, alt: hit.alt, caption: (hit.closest("figure,li,article")?.textContent || "").replace(/\s+/g, " ").trim().slice(0, 160) };
      });
      found.photoShownOffline = photoView.shown; found.photoView = { ...photoView, caption: clean(photoView.caption) };
      assert.equal(photoView.shown, true, "the evidence photo is shown from this device");
      await shot(page, vp.name, "03-offline-restart-photo-listed.png", "offline restart: Checks shows the evidence photo, read from this device");
      found.answeredFromDevice = answered.fromServiceWorker;
      found.answeredByNetwork = answered.fromNetwork;
      found.answeredInMemory = answered.local ?? 0;
      found.failedRequests = [...new Set(failed.map((u) => u.replace(/\?.*$/, "")))].slice(0, 30);
      assert.equal(answered.fromNetwork.length, 0, "no answer came from the network");
      assert.ok(answered.fromServiceWorker > 20, "the app's files came from its own copy on this device");
      await context.close();
    } finally {
      if (proxy) { await proxy.close().catch(() => {}); proxy = null; }
      removeProfile(profile);
    }
  }
  evidence.browserErrors = evidence.runs.flatMap((r) => r.errors);
  finish(evidence, resultPath, null);
  console.log(`B-05 ${red ? "red run unexpectedly PASSED" : "PASS"}: ${evidence.runs.length} viewports, ${evidence.screenshots.length} captures`);
  for (const r of evidence.runs) console.log(r.viewport, JSON.stringify({ offlineOpen: r.found.offlineOpen, kept: r.found.before?.keptFiles, fromDevice: r.found.answeredFromDevice, photoShown: r.found.photoShownOffline }));
  if (red) process.exitCode = 1;
} catch (error) {
  evidence.browserErrors = evidence.runs.flatMap((r) => r.errors);
  finish(evidence, resultPath, error);
  console.log(`B-05 ${red ? "red run failed as expected" : "FAIL"}: ${evidence.failure}`);
  for (const r of evidence.runs) console.log(r.viewport, JSON.stringify({ offlineOpen: r.found.offlineOpen, kept: r.found.before?.keptFiles }));
  if (!red) process.exitCode = 1;
}
// Lingering keep-alive sockets of the proxy or the browser must not keep this script running after its result is written.
process.exit(process.exitCode ?? 0);
