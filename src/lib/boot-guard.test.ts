import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createContext, runInContext, runInNewContext } from "node:vm";
import ts from "typescript";
import { BOOT_GUARD_SOURCE } from "./boot-guard.ts";
import { decideOfflineShell, loadedSiteUrls, OFFLINE_SHELL_PREP_SOURCE, type OfflineShellEnvironment } from "./offline-shell.ts";

type ElementStub = {
  tagName: string; attributes: Record<string, string>; children: ElementStub[];
  textContent: string; style: { cssText: string }; readonly firstChild: ElementStub | null;
  setAttribute(name: string, value: string): void;
  appendChild(child: ElementStub): void; removeChild(child: ElementStub): void;
};
function element(tagName = "div"): ElementStub {
  return {
    tagName, attributes: {}, children: [], textContent: "", style: { cssText: "" },
    get firstChild() { return this.children[0] ?? null; },
    setAttribute(name, value) { this.attributes[name] = value; },
    appendChild(child) { this.children.push(child); },
    removeChild(child) { this.children.splice(this.children.indexOf(child), 1); },
  };
}
function execute(prelude = "", hostKind: "root" | "marked" | "body" | "none" = "root") {
  const host = element(), skeleton = element(); skeleton.textContent = "Opening your workspace"; host.appendChild(skeleton);
  const document = {
    getElementById: (id: string) => hostKind === "root" && id === "root" ? host : null,
    querySelector: (selector: string) => hostKind === "marked" && selector === "[data-boot-host]" ? host : null,
    body: hostKind === "none" ? null : host, createElement: element,
  };
  const context = createContext({ document });
  if (prelude) runInContext(prelude, context);
  runInContext(BOOT_GUARD_SOURCE, context);
  return { host, skeleton, context };
}
function panelText(host: ElementStub) { return host.children.flatMap(child => child.children).map(child => child.textContent).join(" "); }

test("BOOT-01 emitted inline script is byte-identical under different server/client compilation targets", () => {
  const moduleSource = readFileSync(new URL("./boot-guard.ts", import.meta.url), "utf8");
  const emitted = [ts.ScriptTarget.ES5, ts.ScriptTarget.ES2018, ts.ScriptTarget.ES2022].map(target => {
    const output = ts.transpileModule(moduleSource, { compilerOptions: { target, module: ts.ModuleKind.CommonJS, removeComments: target === ts.ScriptTarget.ES5 } }).outputText;
    const exports: { BOOT_GUARD_SOURCE?: string } = {};
    runInNewContext(output, { exports });
    return exports.BOOT_GUARD_SOURCE;
  });
  for (const source of emitted) assert.equal(source, BOOT_GUARD_SOURCE);
  assert.doesNotMatch(BOOT_GUARD_SOURCE, /<\/script/i);
});
test("BOOT-02 writable global leaves existing server content untouched", () => {
  const { host, skeleton, context } = execute();
  assert.deepEqual(host.children, [skeleton]); assert.equal(host.attributes["data-boot-failure"], undefined);
  assert.equal(runInContext("Object.getOwnPropertyDescriptor(Object.prototype, 'toString').writable", context), true);
});
test("BOOT-03 configurable read-only global is repaired before dependent code assigns to it", () => {
  const { host, context } = execute("Object.defineProperty(Object.prototype, 'toString', { writable: false, configurable: true });");
  assert.equal(host.attributes["data-boot-failure"], undefined);
  assert.equal(runInContext("Object.getOwnPropertyDescriptor(Object.prototype, 'toString').writable", context), true);
  assert.equal(runInContext("'use strict'; function Tree() {} Tree.prototype.toString = function () { return 'ready'; }; new Tree().toString();", context), "ready");
});
for (const hostKind of ["root", "marked", "body"] as const) {
  test(`BOOT-04 frozen global replaces the ${hostKind} startup host with an actionable failure`, () => {
    const { host, skeleton } = execute("Object.freeze(Object.prototype);", hostKind);
    assert.equal(host.attributes["data-boot-failure"], "globals"); assert.equal(host.children.length, 1);
    assert.ok(!host.children.includes(skeleton)); assert.equal(host.children[0].tagName, "main");
    assert.match(panelText(host), /X-Ray could not start/); assert.match(panelText(host), /not configurable/);
    assert.match(panelText(host), /Object\.prototype\.toString is writable/);
  });
}
test("BOOT-05 missing and non-function descriptor values paint the named failure", () => {
  for (const prelude of ["delete Object.prototype.toString;", "Object.defineProperty(Object.prototype, 'toString', { value: 7 });"]) {
    const { host } = execute(prelude); assert.equal(host.attributes["data-boot-failure"], "globals");
    assert.match(panelText(host), /missing or is not a method/);
  }
});
test("BOOT-06 descriptor inspection failure retains its diagnostic detail", () => {
  const { host } = execute("Object.getOwnPropertyDescriptor = function () { throw new Error('inspection denied'); };");
  assert.equal(host.attributes["data-boot-failure"], "globals"); assert.match(panelText(host), /inspection denied/);
});
test("BOOT-07 missing document hosts do not create a second uncaught error", () => {
  const { host } = execute("Object.freeze(Object.prototype);", "none");
  assert.equal(host.attributes["data-boot-failure"], undefined);
});

// ---------------------------------------------------------------- B-05: the app-shell service worker (public/xray-sw.js)

const SITE = "http://127.0.0.1:8126";
const WORKER_SOURCE = readFileSync(new URL("../../public/xray-sw.js", import.meta.url), "utf8");
type FakeRequest = { method: string; url: string; mode?: string; headers: Headers };
const req = (path: string, init: { method?: string; mode?: string; headers?: Record<string, string> } = {}): FakeRequest =>
  ({ method: init.method ?? "GET", url: new URL(path, SITE).href, mode: init.mode ?? "cors", headers: new Headers(init.headers ?? {}) });
function workerWorld(network: (url: string) => Promise<Response>, timing: { waitMs?: number; holdMs?: number } = {}) {
  const stores = new Map<string, Map<string, Response>>();
  const keyOf = (r: string | { url: string }) => new URL(typeof r === "string" ? r : r.url, SITE).href;
  const cacheFor = (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name)!;
    return {
      put: async (r: string | { url: string }, response: Response) => { store.set(keyOf(r), response.clone()); },
      match: async (r: string | { url: string }) => store.get(keyOf(r))?.clone(),
    };
  };
  const caches = { open: async (name: string) => cacheFor(name), keys: async () => [...stores.keys()], delete: async (name: string) => stores.delete(name) };
  const listeners: Record<string, (event: unknown) => void> = {};
  const self = { __xrayShellNetworkWaitMs: timing.waitMs, __xrayShellOfflineHoldMs: timing.holdMs, location: new URL(SITE + "/xray-sw.js"), addEventListener: (type: string, fn: (event: unknown) => void) => { listeners[type] = fn; }, skipWaiting: async () => undefined, clients: { claim: async () => undefined } };
  const fetch = (input: string | { url: string }) => network(keyOf(input));
  /** Every network wait the worker arms is recorded, so a test can tell "answered at once" from "waited first" without timing. */
  const waits: number[] = [];
  const armWait = (fn: () => void, ms: number) => { waits.push(ms); return setTimeout(fn, ms); };
  runInNewContext(WORKER_SOURCE, { self, caches, fetch, URL, Request, Response, Headers, Promise, Array, String, Date, setTimeout: armWait, clearTimeout });
  const settle = async (p: unknown) => { await p; await new Promise((r) => setTimeout(r, 0)); };
  return {
    stores, waits,
    async fetchEvent(request: FakeRequest): Promise<{ handled: boolean; response?: Response; error?: Error }> {
      let answer: Promise<Response> | null = null;
      listeners.fetch({ request, respondWith: (p: Promise<Response>) => { answer = p; } });
      if (!answer) return { handled: false };
      try { const response = await answer; await settle(null); return { handled: true, response }; }
      catch (error) { return { handled: true, error: error as Error }; }
    },
    async install() { let w: unknown; listeners.install({ waitUntil: (p: unknown) => { w = p; } }); await settle(w); },
    async activate() { let w: unknown; listeners.activate({ waitUntil: (p: unknown) => { w = p; } }); await settle(w); },
    async message(urls: unknown[]) {
      let reply: unknown; let w: unknown;
      listeners.message({ data: { type: "xray-shell-keep", urls }, ports: [{ postMessage: (m: unknown) => { reply = m; } }], waitUntil: (p: unknown) => { w = p; } });
      await settle(w); return reply as { kept: number; failed: number; skipped: number };
    },
  };
}
const ok = (body: string, type = "text/javascript") => Promise.resolve(new Response(body, { status: 200, headers: { "content-type": type } }));
const down = () => Promise.reject(new TypeError("Failed to fetch"));
const text = async (r: { response?: Response }) => r.response ? await r.response.text() : null;
const kept = async (w: { stores: Map<string, Map<string, Response>> }, path: string) => {
  const hit = w.stores.get("xray-shell-v1")?.get(new URL(path, SITE).href);
  return hit ? await hit.clone().text() : null;
};

test("B05-01 online, a site file is answered by the network and a copy is kept", async () => {
  const w = workerWorld((url) => ok("network:" + url));
  assert.equal(await text(await w.fetchEvent(req("/src/studio/store.ts"))), "network:" + SITE + "/src/studio/store.ts");
  assert.equal(await kept(w, "/src/studio/store.ts"), "network:" + SITE + "/src/studio/store.ts");
});
test("B05-02 offline, the kept copy answers; a file never kept fails as it would without the worker", async () => {
  let online = true;
  const w = workerWorld((url) => online ? ok("v1:" + url) : down());
  await w.fetchEvent(req("/assets/app.js"));
  online = false;
  assert.equal(await text(await w.fetchEvent(req("/assets/app.js"))), "v1:" + SITE + "/assets/app.js");
  const missing = await w.fetchEvent(req("/assets/never-loaded.js"));
  assert.equal(missing.handled, true); assert.ok(missing.error instanceof Error, "no invented answer for a file that was never kept");
});
test("B05-03 offline, opening a page of the app with no copy of its own address gets the kept app page", async () => {
  let online = true;
  const w = workerWorld((url) => online ? ok("<html>app page " + url + "</html>", "text/html") : down());
  await w.install();
  online = false;
  assert.equal(await text(await w.fetchEvent(req("/?project=1", { mode: "navigate" }))), "<html>app page " + SITE + "/</html>");
  assert.ok((await w.fetchEvent(req("/?project=1"))).error, "only a page navigation falls back to the app page");
});
test("B05-04 network first: online, a changed file is used and replaces the copy (an update is never hidden)", async () => {
  let version = "v1";
  const w = workerWorld((url) => ok(version + ":" + url));
  await w.fetchEvent(req("/assets/app.js"));
  version = "v2";
  assert.equal(await text(await w.fetchEvent(req("/assets/app.js"))), "v2:" + SITE + "/assets/app.js");
  assert.equal(await kept(w, "/assets/app.js"), "v2:" + SITE + "/assets/app.js");
});
test("B05-05 server calls, sign-in, other sites, writes, partial reads and the dev server's ping are never answered from the copy", async () => {
  const w = workerWorld((url) => ok("network:" + url));
  for (const request of [req("/api/plan-trace"), req("/api/auth/get-session"), req("/auth/popup?providerId=x"), req("/__app-env"), req("/xray-sw.js"),
    { ...req("/"), url: "https://fonts.example.org/font.woff2" }, req("/assets/app.js", { method: "POST" }), req("/models/site.glb", { headers: { range: "bytes=0-99" } }),
    req("/", { headers: { accept: "text/x-vite-ping" } })]) {
    assert.equal((await w.fetchEvent(request)).handled, false, request.method + " " + request.url);
  }
  assert.equal(w.stores.get("xray-shell-v1")?.size ?? 0, 0, "none of them was stored");
});
test("B05-06 only complete answers are kept: a 404, a 500 and a partial 206 are not", async () => {
  const w = workerWorld((url) => Promise.resolve(new Response("x", { status: url.endsWith("404") ? 404 : url.endsWith("500") ? 500 : 206 })));
  for (const path of ["/a404", "/a500", "/a206"]) await w.fetchEvent(req(path));
  assert.equal(w.stores.get("xray-shell-v1")?.size ?? 0, 0);
});
test("B05-07 the page's list of files it loaded before the worker ran is kept; other sites and server calls are skipped", async () => {
  const w = workerWorld((url) => url.endsWith("/gone.js") ? Promise.resolve(new Response("", { status: 404 })) : ok("kept:" + url));
  const result = await w.message([SITE + "/", SITE + "/src/router.tsx", SITE + "/src/router.tsx#x", "https://other.example/x.js", SITE + "/api/assistant-ai", SITE + "/gone.js"]);
  assert.deepEqual({ ...result }, { kept: 2, failed: 1, skipped: 3 });
  assert.deepEqual([...w.stores.get("xray-shell-v1")!.keys()].sort(), [SITE + "/", SITE + "/src/router.tsx"]);
});
test("B05-08 a new worker version removes only its own older copies", async () => {
  const w = workerWorld((url) => ok(url));
  w.stores.set("xray-shell-v0", new Map()); w.stores.set("someone-elses-cache", new Map());
  await w.activate();
  assert.deepEqual([...w.stores.keys()].sort(), ["someone-elses-cache"]);
});
test("B05-12 a connection that hangs instead of failing: after the wait the kept copy answers, and the next files do not wait again", async () => {
  let mode: "online" | "hang" = "online"; let calls = 0;
  const w = workerWorld((url) => { calls++; return mode === "online" ? ok("v1:" + url) : new Promise<Response>(() => {}); }, { waitMs: 60, holdMs: 60000 });
  await w.fetchEvent(req("/assets/a.js")); await w.fetchEvent(req("/assets/b.js"));
  mode = "hang";
  const armedBefore = w.waits.length;
  assert.equal(await text(await w.fetchEvent(req("/assets/a.js"))), "v1:" + SITE + "/assets/a.js");
  assert.deepEqual(w.waits.slice(armedBefore), [60], "the network was given its wait first");
  const armedAfter = w.waits.length;
  assert.equal(await text(await w.fetchEvent(req("/assets/b.js"))), "v1:" + SITE + "/assets/b.js");
  assert.equal(w.waits.length, armedAfter, "the next file is answered from the copy without a wait");
  assert.ok(calls >= 4, "the network is still tried in the background");
});
test("B05-13 a hanging connection with no kept copy keeps waiting for the network instead of inventing an answer", async () => {
  let release: (r: Response) => void = () => {};
  const w = workerWorld(() => new Promise<Response>((r) => { release = r; }), { waitMs: 20 });
  const pending = w.fetchEvent(req("/assets/never-kept.js"));
  await new Promise((r) => setTimeout(r, 60));
  release(new Response("late but real", { status: 200 }));
  assert.equal(await text(await pending), "late but real");
});
test("B05-14 once the network answers again, the copy stops answering first", async () => {
  let mode: "v1" | "down" | "v2" = "v1";
  const w = workerWorld((url) => mode === "down" ? down() : ok(mode + ":" + url), { holdMs: 10000 });
  await w.fetchEvent(req("/assets/a.js")); await w.fetchEvent(req("/assets/b.js"));
  mode = "down";
  assert.equal(await text(await w.fetchEvent(req("/assets/a.js"))), "v1:" + SITE + "/assets/a.js");
  mode = "v2";
  assert.equal(await text(await w.fetchEvent(req("/assets/a.js"))), "v1:" + SITE + "/assets/a.js", "still within the hold: the copy answers first");
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(await text(await w.fetchEvent(req("/assets/b.js"))), "v2:" + SITE + "/assets/b.js", "the background attempt succeeded, so the network answers again");
});
const browserEnv = (over: Partial<OfflineShellEnvironment> = {}): OfflineShellEnvironment =>
  ({ protocol: "https:", hostname: "xray.example", isSecureContext: true, hasServiceWorker: true, webdriver: false, tauri: false, automationOptIn: false, ...over });
test("B05-09 registered in a person's browser; not in the desktop app, an insecure page or an automated browser without opt-in", () => {
  assert.deepEqual(decideOfflineShell(browserEnv()), { register: true });
  assert.deepEqual(decideOfflineShell(browserEnv({ protocol: "http:", hostname: "127.0.0.1" })), { register: true });
  assert.deepEqual(decideOfflineShell(browserEnv({ tauri: true })), { register: false, reason: "desktop app" });
  assert.deepEqual(decideOfflineShell(browserEnv({ protocol: "http:", hostname: "tauri.localhost" })), { register: false, reason: "desktop app" });
  assert.deepEqual(decideOfflineShell(browserEnv({ isSecureContext: false })), { register: false, reason: "not a secure context" });
  assert.deepEqual(decideOfflineShell(browserEnv({ hasServiceWorker: false })), { register: false, reason: "this browser has no service workers" });
  assert.deepEqual(decideOfflineShell(browserEnv({ webdriver: true })), { register: false, reason: "automated browser without opt-in" });
  assert.deepEqual(decideOfflineShell(browserEnv({ webdriver: true, automationOptIn: true })), { register: true });
});
test("B05-10 the page lists itself, the app page and this site's loaded files, never another site's", () => {
  const win = { location: new URL(SITE + "/?a=1#top"), performance: { getEntriesByType: () => [{ name: SITE + "/src/router.tsx" }, { name: "https://fonts.example.org/f.css" }, { name: SITE + "/pdfjs/pdf.worker.mjs#x" }] } };
  assert.deepEqual(loadedSiteUrls(win as never), [SITE + "/?a=1", SITE + "/", SITE + "/src/router.tsx", SITE + "/pdfjs/pdf.worker.mjs"]);
});
test("B05-11 the resource-list prep runs before the modules and raises the browser's 250-entry default", () => {
  let size = 0;
  runInNewContext(OFFLINE_SHELL_PREP_SOURCE, { performance: { setResourceTimingBufferSize: (n: number) => { size = n; } } });
  assert.ok(size >= 5000, "a development page loads hundreds of modules");
  assert.doesNotThrow(() => runInNewContext(OFFLINE_SHELL_PREP_SOURCE, {}), "no performance object: nothing breaks");
});
