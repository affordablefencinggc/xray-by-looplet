import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs/promises";
import { createHash } from "node:crypto";
import { tmpdir, hostname, homedir } from "node:os";
import path from "node:path";
import { createServer } from "vite";
import { FastCdpCampaign } from "../../../scripts/fast-cdp.mjs";

if (process.env.XRAY_SYNTHETIC_RELOAD_CAPPED !== "1") throw Error("Use run-capped.py");
const output = path.resolve(process.argv[2]);
const origin = "http://127.0.0.1:8117";
const chromeExe = path.join(process.env.ProgramFiles ?? process.env.PROGRAMFILES, "Google/Chrome/Application/chrome.exe");
const sourceCommit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8", windowsHide: true }).trim();
const skill = await fs.readFile(path.join(homedir(), ".agents/skills/multi-view-audit/inject.js"), "utf8");
const profile = await fs.mkdtemp(path.join(tmpdir(), "xray-finish-reload-"));
const sha256 = (text) => createHash("sha256").update(text).digest("hex");
const report = { host: hostname(), origin, sourceCommit, startUtc: new Date().toISOString(),
  multiViewScriptSha256: sha256(skill), measurements: [], frames: [], browserEvents: [], errors: [], cleanup: {} };
let server, browser, socket, campaign;
let phase = "startup";
const responseBodies = [];
report.documents = [];

const deadline = (promise, ms, label) => {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => {
    timer = setTimeout(() => reject(Error(label + " deadline")), ms);
  })]).finally(() => clearTimeout(timer));
};
const save = () => fs.writeFile(path.join(output, "observations.json"), JSON.stringify(report, null, 2) + "\n");

// FastCdpCampaign accepts this browser-level CDP transport. The extra event listener below
// counts pending script requests, including requests that the page's performance API cannot see yet.
async function connect(url) {
  const ws = new WebSocket(url);
  await deadline(once(ws, "open"), 15000, "CDP open");
  const pending = new Map();
  const listeners = new Set();
  let sequence = 0;
  ws.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const entry = pending.get(message.id);
      if (!entry) return;
      if (message.error) entry.reject(Error(entry.method + ": " + message.error.message));
      else entry.resolve(message.result);
    } else for (const listener of listeners) listener(message);
  });
  ws.addEventListener("close", () => {
    for (const item of pending.values()) item.reject(Error("CDP socket closed"));
  });
  const call = (method, params = {}, sessionId, timeoutMs = 30000) => {
    if (ws.readyState !== WebSocket.OPEN) return Promise.reject(Error("CDP socket is closed"));
    const id = ++sequence;
    return deadline(new Promise((resolve, reject) => {
      pending.set(id, { method, resolve, reject });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    }), timeoutMs, method).finally(() => pending.delete(id));
  };
  return { call, onEvent(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    close() { ws.close(); },
    async evaluate(expression, sessionId, { deadlineMs = 30000, userGesture = false } = {}) {
      const reply = await call("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture }, sessionId, deadlineMs);
      if (reply.exceptionDetails) throw Error(reply.exceptionDetails.exception?.description ?? reply.exceptionDetails.text);
      return reply.result.value;
    } };
}

function scriptTally(sessionId) {
  const pending = new Set(), failed = new Set(), scripts = new Set();
  const stop = socket.onEvent(({ sessionId: id, method, params: p }) => {
    if (id !== sessionId || !p?.requestId) return;
    if (method === "Network.requestWillBeSent" && p.type === "Script") {
      scripts.add(p.requestId);
      pending.add(p.requestId);
    }
    if (!scripts.has(p.requestId)) return;
    if (method === "Network.loadingFailed" || (method === "Network.responseReceived" && p.response.status >= 400)) failed.add(p.requestId);
    if (["Network.loadingFinished", "Network.loadingFailed"].includes(method)) pending.delete(p.requestId);
  });
  return () => { stop(); return { scriptsRequested: scripts.size, scriptsPending: pending.size, scriptsFailed: failed.size }; };
}

const stateSource = "({ hydration:document.querySelector('[data-hydration-status]')?.dataset.hydrationStatus ?? null," +
  " readyState:document.readyState, timeOrigin:performance.timeOrigin, navigation:performance.getEntriesByType('navigation')[0]?.type ?? null," +
  " width:innerWidth,height:innerHeight, recordedReadyMs:window.__reloadReadyAt ?? null," +
  " workspaceNotice:/take over session/i.test(document.body?.innerText ?? '') })";
const initSource = "new MutationObserver(function(_, observer){if(document.querySelector('[data-hydration-status=ready]')){" +
  "window.__reloadReadyAt=performance.now();observer.disconnect();}}).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['data-hydration-status']});";

async function observe(name, label, previousOrigin) {
  phase = name + "/" + label;
  const ctx = campaign.context(name);
  const finishNetwork = scriptTally(ctx.sessionId);
  const start = performance.now();
  const observation = { name, label, budgetMs: 65000 };
  try {
    if (previousOrigin == null) await campaign.execute(["navigate", name, origin + "/"]);
    else await socket.call("Page.reload", {}, ctx.sessionId);
    const fresh = previousOrigin == null ? "" : "performance.timeOrigin !== " + previousOrigin + " && ";
    await campaign.waitForFunction(ctx, fresh + "location.origin === '" + origin + "' && !!document.querySelector('[data-hydration-status=ready]')", observation.budgetMs);
  } catch (error) { observation.waitError = error.message; }
  observation.wallMs = Math.round(performance.now() - start);
  Object.assign(observation, finishNetwork());
  try { Object.assign(observation, await socket.evaluate(stateSource, ctx.sessionId, { deadlineMs: 5000 })); }
  catch (error) { observation.sampleError = error.message; }
  report.measurements.push(observation);
  await save();
  return observation;
}

async function viewport(name, width, height) {
  await campaign.execute(["context", name]);
  await campaign.execute(["viewport", name, width, height]);
  const context = campaign.context(name);
  await socket.call("Network.setBlockedURLs", { urls: ["https://*"] }, context.sessionId);
  await campaign.execute(["init-script", name, initSource]);
  return context;
}

async function framed(device, expectedWidth, expectedHeight, mode = "default") {
  phase = (mode === "default" ? "" : "normal-") + "desktop-with-" + device;
  const ctx = campaign.context("desktop");
  await campaign.execute(["eval", "desktop", "__mva." + device + "(); __mva.moveTo(innerWidth-600,8); true"]);
  const frame = "document.querySelector('#__multi_view_audit iframe')";
  const frameState = "(()=>{const f=" + frame + ";const w=f?.contentWindow,d=f?.contentDocument;if(!w||!d)return null;" +
    "return {width:w.innerWidth,height:w.innerHeight,readyState:d.readyState,hydration:d.querySelector('[data-hydration-status]')?.dataset.hydrationStatus ?? null," +
    "workspaceNotice:/take over session/i.test(d.body?.innerText ?? ''),bodyTextLength:d.body?.innerText.length ?? 0," +
    " sameSelf:w.self===w, workerControlled:!!w.navigator.serviceWorker?.controller, deskWidth:innerWidth, deskHeight:innerHeight};})()";
  const row = { device, mode, expectedWidth, expectedHeight };
  try { await campaign.waitForFunction(ctx, "(()=>{const s=" + frameState + ";return s?.width===" + expectedWidth + " && s.height===" + expectedHeight + " && (s.hydration==='ready' || s.workspaceNotice);})()", 18000); }
  catch (error) { row.waitError = error.message; }
  row.observed = await socket.evaluate(frameState, ctx.sessionId);
  report.frames.push(row);
  await campaign.execute(["screenshot", "desktop", phase + ".png"]);
  await save();
}

try {
  const deps = JSON.parse(await fs.readFile("package.json", "utf8"));
  for (const pkg of Object.keys({ ...deps.dependencies, ...deps.devDependencies })) {
    await fs.access(path.join("node_modules", pkg, "package.json"));
  }
  server = await createServer({ cacheDir: path.resolve("node_modules", ".vite-finish-line", path.basename(output)),
    server: { host: "127.0.0.1", port: 8117, strictPort: true }, clearScreen: false });
  await server.listen();
  report.vite = { pid: process.pid, version: (await import("vite")).version, address: server.httpServer.address() };
  const args = ["--headless=new", "--enable-automation", "--remote-debugging-address=127.0.0.1", "--remote-debugging-port=0",
    "--no-first-run", "--no-default-browser-check", "--disable-background-networking", "--disable-component-update", "--disable-sync",
    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1", "--user-data-dir=" + profile, "about:blank"];
  browser = spawn(chromeExe, args, { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
  report.browser = { pid: browser.pid, executable: chromeExe, command: args, startedUtc: new Date().toISOString(), purpose: "isolated synthetic reload" };
  await save();
  const wsUrl = await deadline(new Promise((resolve, reject) => {
    let startup = "";
    browser.once("error", reject);
    browser.once("exit", (code) => reject(Error("Browser exited during startup " + code)));
    browser.stderr.on("data", (data) => {
      startup = (startup + data).slice(-8192);
      const match = startup.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\/[\w-]+)/);
      if (match) resolve(match[1]);
    });
  }), 30000, "Chrome loopback");
  socket = await connect(wsUrl);
  report.browser.version = (await socket.call("Browser.getVersion")).product;
  campaign = new FastCdpCampaign(socket, output);
  const documentRequests = new Map();
  socket.onEvent(({ sessionId, method, params }) => {
    const context = campaign.sessions.get(sessionId);
    if (!context) return;
    const requestKey = sessionId + ":" + params.requestId;
    if (method === "Network.responseReceived" && params.type === "Document" && params.response.url === origin + "/") {
      const response = params.response;
      const record = { phase, context, status: response.status, fromServiceWorker: response.fromServiceWorker ?? false,
        serviceWorkerResponseSource: response.serviceWorkerResponseSource ?? null };
      report.documents.push(record);
      documentRequests.set(requestKey, record);
    } else if (method === "Network.loadingFinished" && documentRequests.has(requestKey)) {
      const record = documentRequests.get(requestKey);
      documentRequests.delete(requestKey);
      responseBodies.push(socket.call("Network.getResponseBody", { requestId: params.requestId }, sessionId).then((reply) => {
        const html = reply.base64Encoded ? Buffer.from(reply.body, "base64").toString() : reply.body;
        record.tanstackBootstrap = html.includes("self.$_TSR");
        record.viteClient = html.includes("/@vite/client");
        record.sha256 = sha256(html);
      }).catch((error) => { record.bodyError = error.message; }));
    } else if (method === "Network.loadingFailed") {
      const request = campaign.requests.get(sessionId + ":" + params.requestId);
      let location = null;
      if (request?.url) {
        const parsed = new URL(request.url);
        location = parsed.origin + parsed.pathname;
      }
      report.browserEvents.push({ phase, context, kind: "load-failure", type: params.type, location,
        blockedReason: params.blockedReason ?? null, errorText: params.errorText ?? null });
    } else if (method === "Runtime.exceptionThrown") {
      const info = params.exceptionDetails;
      const message = (info.exception?.description ?? info.text ?? "").split("\n", 1)[0];
      report.browserEvents.push({ phase, context, kind: "exception", message });
    }
  });
  await viewport("desktop", 1280, 800);
  const cold = await observe("desktop", "cold", null);
  if (cold.waitError || !cold.timeOrigin) throw Error(cold.waitError ?? "The initial document identity could not be read");
  const first = await observe("desktop", "reload-1", cold.timeOrigin);
  if (first.waitError || !first.timeOrigin) throw Error(first.waitError ?? "The reloaded document identity could not be read");
  await observe("desktop", "reload-2", first.timeOrigin);
  await campaign.execute(["screenshot", "desktop", "desktop.png"]);
  phase = "desktop-with-phone";
  await campaign.execute(["eval", "desktop", skill]);
  await framed("phone", 390, 844);
  await framed("tablet", 820, 1180);
  phase = "normal-desktop-with-phone";
  await campaign.execute(["eval", "desktop", "__mva.phone(); __mva.topLevel(false); true"]);
  await framed("phone", 390, 844, "normal-self");
  await framed("tablet", 820, 1180, "normal-self");
  await campaign.execute(["eval", "desktop", "__mva.close(); true"]);
  for (const [name, width, height] of [["phone", 390, 844], ["tablet", 834, 1112]]) {
    await viewport(name, width, height);
    await observe(name, "cold", null);
    await campaign.execute(["screenshot", name, name + ".png"]);
  }
  assert.equal(report.measurements.length, 5);
  for (const row of report.measurements) {
    assert.equal(row.waitError, undefined, row.name + " " + row.label + " readiness");
    assert.equal(row.hydration, "ready");
    assert.equal(row.navigation, row.label === "cold" ? "navigate" : "reload");
    assert.equal(row.scriptsFailed, 0);
  }
} catch (error) { report.errors.push(error.message); }
finally {
  if (campaign) {
    await Promise.all(responseBodies);
    report.browserErrors = campaign.browserErrors.map(({ kind, message, context }) => ({ kind, message, context }));
    try { await campaign.cleanupContexts(); } catch (error) { report.errors.push(error.message); }
    report.cleanup.contexts = campaign.cleanup;
    report.captures = campaign.screenshots;
  }
  if (socket) {
    try { await socket.call("Browser.close", {}, undefined, 4000); } catch (error) { report.cleanup.closeReply = error.message; }
    socket.close();
  }
  if (browser) {
    if (browser.exitCode === null && browser.signalCode === null) {
      try { await deadline(once(browser, "exit"), 6000, "browser exit"); }
      catch { browser.kill(); report.cleanup.browserForced = true; }
    }
    report.cleanup.browserExitCode = browser.exitCode;
  }
  if (server) { await server.close(); report.cleanup.viteClosed = true; }
  report.endUtc = new Date().toISOString();
  await save();
}
if (report.errors.length || report.browserErrors?.length || report.cleanup.browserForced) process.exitCode = 1;
