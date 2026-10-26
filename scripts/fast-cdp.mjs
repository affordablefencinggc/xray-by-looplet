#!/usr/bin/env node
/**
 * Repo-native raw Chrome DevTools Protocol runner.
 *
 * The hot path is deliberately small: one Node process, one browser-level
 * WebSocket and one in-memory declarative opcode batch.  No Playwright,
 * Puppeteer, Selenium or agent-browser process participates in a campaign.
 */
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, realpath, stat, writeFile } from "node:fs/promises";
import { hostname } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const DEFAULT_DEADLINE_MS = 30_000;
const MAX_SCENARIO_BYTES = 32_000_000;
const SAFE_SCREENSHOT = /^[a-zA-Z0-9][a-zA-Z0-9_./-]*\.png$/;

class InfrastructureFailure extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = "InfrastructureFailure";
  }
}

class ProductFailure extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = "ProductFailure";
  }
}

export async function waitAcrossNavigation(evaluate, predicate, timeout) {
  const deadline = performance.now() + timeout;
  for (let attempt = 0; ; attempt++) {
    const remaining = Math.ceil(deadline - performance.now());
    if (remaining <= 0) throw new InfrastructureFailure("wait-for-function navigation deadline");
    try {
      return await evaluate(waitForFunctionSource(predicate, remaining), remaining + 5_000);
    } catch (error) {
      // A product-triggered reload destroys the old document's pending promise.
      // Re-evaluate in the new document without extending the original deadline.
      if (attempt >= 3 || !/^Runtime\.evaluate: (Inspected target navigated or closed|Execution context was destroyed|Cannot find context with specified id)/.test(error.message)) throw error;
    }
  }
}

export function proofFixtureRelativePath(requested) {
  if (typeof requested !== "string" || requested.length === 0 || requested.length > 512) throw new InfrastructureFailure("set-files requires one repo-relative proof fixture path");
  const normalized = requested.replace(/\\/g, "/");
  if (normalized.startsWith("/") || /^[a-zA-Z]:/.test(normalized) || normalized.includes("\0")) throw new InfrastructureFailure("set-files accepts only repo-relative proof fixture paths");
  const parts = normalized.split("/").filter(Boolean);
  if (parts.some(part => part === "." || part === "..") || parts[0] !== "proof" || parts[1] !== "growth" || !parts.includes("fixtures") || !/\.(svg|pdf|dxf)$/i.test(parts.at(-1) ?? "")) throw new InfrastructureFailure("set-files accepts only PDF, DXF or SVG files under proof/growth/**/fixtures/");
  return parts.join("/");
}

export async function resolveProofFixtureFile(workspaceRoot, requested) {
  const relativePath = proofFixtureRelativePath(requested);
  let proofRoot, fixture;
  try {
    proofRoot = await realpath(resolve(workspaceRoot, "proof", "growth"));
    fixture = await realpath(resolve(workspaceRoot, ...relativePath.split("/")));
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new InfrastructureFailure("Cannot resolve proof fixture " + relativePath + ": " + detail);
  }
  if (fixture !== proofRoot && !fixture.startsWith(proofRoot + sep)) throw new InfrastructureFailure("Proof fixture resolves outside proof/growth");
  if (!(await stat(fixture)).isFile()) throw new InfrastructureFailure("Proof fixture is not a file: " + relativePath);
  return fixture;
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

export function matchesExpectedCancellation(event, request, expectation) {
  // Only idempotent read cancellations may be pre-declared: GET fetches and
  // HEAD availability probes (e.g. the wireframe-SVG check). A cancelled
  // POST/PUT/DELETE is never bookable here — it stays a browser error.
  const method = request?.method ?? null;
  return event.canceled === true && event.errorText === "net::ERR_ABORTED"
    && event.type === "Fetch" && (method === "GET" || method === "HEAD")
    && request.url === expectation.url && expectation.observed < expectation.maximum;
}

export function waitForFunctionSource(predicate, timeout) {
  const source = JSON.stringify(String(predicate));
  return `new Promise((resolve,reject)=>{
    const source=${source}; let observer; let frame=0; let timer; let running=false; let settled=false;
    const clean=()=>{ observer?.disconnect(); if(frame) cancelAnimationFrame(frame); clearTimeout(timer); };
    const test=async()=>{
      if(settled || running) return settled;
      running=true;
      try {
        const candidate=(0,eval)(source);
        const value=await (typeof candidate==='function'?candidate():candidate);
        if(settled) return true;
        if(value){ settled=true; clean(); resolve(true); return true; }
      } catch(error) { if(!settled){ settled=true; clean(); reject(error); } return true; }
      finally { running=false; }
      return false;
    };
    const tick=async()=>{ if(!await test() && !settled) frame=requestAnimationFrame(tick); };
    observer=new MutationObserver(()=>{ void test(); });
    observer.observe(document,{subtree:true,childList:true,attributes:true,characterData:true});
    timer=setTimeout(()=>{ settled=true; clean(); reject(Error('wait-for-function deadline: '+source)); },${timeout});
    void tick();
  })`;
}

export function scenarioAssertionSource(predicate, message) {
  const source = JSON.stringify(String(predicate ?? "false"));
  const failure = JSON.stringify(String(message ?? "Scenario assertion failed"));
  return `(async()=>{const source=${source};const candidate=(0,eval)(source);const value=await(typeof candidate==='function'?candidate():candidate);if(!value)throw Error(${failure});return value===true?true:value})()`;
}

export function touchEmulationParameters(mobile) {
  return mobile ? { enabled: true, maxTouchPoints: 1 } : { enabled: false };
}

/** Create a bounded native-value edit for a single DOM control and dispatch the
 * input/change events used by controlled UI frameworks such as React. */
export function controlValueSource(opcode, selector, value) {
  if (!new Set(["fill", "select"]).has(opcode)) throw new TypeError(`Unsupported control value action: ${opcode}`);
  if (typeof selector !== "string" || !selector.trim() || selector.length > 500) throw new TypeError("Control selector must be a nonempty CSS selector of at most 500 characters");
  if (typeof value !== "string" || value.length > 2_000) throw new TypeError("Control value must be text of at most 2,000 characters");
  return `(()=>{
    const selector=${JSON.stringify(selector)};
    const value=${JSON.stringify(value)};
    const node=document.querySelector(selector);
    if(!node) throw Error('No control matches selector '+selector);
    const expected=${JSON.stringify(opcode)};
    const input=node instanceof window.HTMLInputElement || node instanceof window.HTMLTextAreaElement;
    const select=node instanceof window.HTMLSelectElement;
    if(expected==='fill' && (!input || (node instanceof window.HTMLInputElement && ['checkbox','radio','file','button','submit','reset'].includes(node.type)))) throw Error('fill requires a text, date, or number input/textarea');
    if(expected==='select' && !select) throw Error('select requires a select element');
    if(select && !Array.from(node.options).some(option=>option.value===value)) throw Error('No select option has value '+value);
    const descriptor=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(node),'value');
    if(typeof descriptor?.set!=='function') throw Error('Control has no native value setter');
    node.focus();
    descriptor.set.call(node,value);
    node.dispatchEvent(new Event('input',{bubbles:true}));
    node.dispatchEvent(new Event('change',{bubbles:true}));
    return {selector,value:node.value,tagName:node.tagName.toLowerCase(),action:expected};
  })()`;
}

/** Resolve one visible, enabled, unoccluded pointer target by exact CSS selector. */
export function clickSelectorSource(selector) {
  if (typeof selector !== "string" || !selector.trim() || selector.length > 500) {
    throw new TypeError("Click selector must be a nonempty CSS selector of at most 500 characters");
  }
  return `(()=>{
    const selector=${JSON.stringify(selector)};
    const nodes=[...document.querySelectorAll(selector)];
    if(nodes.length!==1) throw Error('click-selector must match exactly one element; found '+nodes.length);
    const node=nodes[0];
    if(!node.matches('button,summary,a[href],[role=button],[role=link]')) throw Error('click-selector requires a button, summary, link, or button/link role');
    if(node.disabled || node.getAttribute('aria-disabled')==='true') throw Error('click-selector target is disabled');
    node.scrollIntoView({block:'center',inline:'center'});
    const rect=node.getBoundingClientRect();
    const style=getComputedStyle(node);
    if(rect.width<=0 || rect.height<=0 || style.display==='none' || style.visibility==='hidden' || style.pointerEvents==='none' || !node.getClientRects().length) throw Error('click-selector target is hidden or has no hit area');
    const x=Math.round(rect.left+rect.width/2), y=Math.round(rect.top+rect.height/2);
    if(x<0 || y<0 || x>=innerWidth || y>=innerHeight) throw Error('click-selector target is outside the visible viewport');
    const hit=document.elementFromPoint(x,y);
    if(hit!==node && !node.contains(hit)) throw Error('click-selector target is occluded by another element');
    return {x,y,label:(node.getAttribute('aria-label')||node.innerText||node.textContent||'').trim(),tagName:node.tagName.toLowerCase()};
  })()`;
}

/** Return only targets owned by a scenario's isolated browser context. A popup
 * is specifically a page opened directly by that context's scenario page. */
export function scenarioTargetSnapshot(targetInfos, browserContextId, openerTargetId) {
  if (!Array.isArray(targetInfos) || typeof browserContextId !== "string" || !browserContextId
    || typeof openerTargetId !== "string" || !openerTargetId) {
    throw new TypeError("Scenario target inventory requires target info, a browser context id, and an opener target id");
  }
  const targets = targetInfos.filter((target) => target?.browserContextId === browserContextId).map((target) => ({
    targetId: String(target.targetId ?? ""),
    type: String(target.type ?? ""),
    url: String(target.url ?? ""),
    title: String(target.title ?? ""),
    openerId: typeof target.openerId === "string" ? target.openerId : null,
    isScenarioPopup: target.type === "page" && target.targetId !== openerTargetId && target.openerId === openerTargetId,
  }));
  return {
    browserContextId,
    openerTargetId,
    targets,
    popups: targets.filter((target) => target.isScenarioPopup),
  };
}

export function normalizeExpectedPopupOrigin(value) {
  if (typeof value !== "string" || !value.trim()) throw new TypeError("Expected popup origin is required");
  let url;
  try { url = new URL(value); }
  catch { throw new TypeError(`Invalid expected popup origin: ${value}`); }
  const secureExternal = url.protocol === "https:";
  const isolatedLoopback = url.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname);
  if ((!secureExternal && !isolatedLoopback) || !url.hostname || url.username || url.password
    || url.pathname !== "/" || url.search || url.hash) {
    throw new TypeError("Expected popup origin must be HTTPS or plain HTTP on 127.0.0.1/localhost");
  }
  return url.origin;
}

export function findScenarioPopupForOrigin(snapshot, expectedOrigin) {
  const origin = normalizeExpectedPopupOrigin(expectedOrigin);
  return snapshot.popups.find((target) => {
    try { return new URL(target.url).origin === origin; }
    catch { return false; }
  }) ?? null;
}

export function findNewScenarioPageForOrigin(snapshot, expectedOrigin, existingTargetIds) {
  const origin = normalizeExpectedPopupOrigin(expectedOrigin);
  if (!(existingTargetIds instanceof Set)) throw new TypeError("Popup navigation must follow a target inventory captured before the click");
  const matches = snapshot.targets.filter((target) => {
    if (target.type !== "page" || target.targetId === snapshot.openerTargetId || existingTargetIds.has(target.targetId)) return false;
    try { return new URL(target.url).origin === origin; }
    catch { return false; }
  });
  if (matches.length > 1) throw new TypeError(`Multiple new scenario pages opened at ${origin}`);
  return matches[0] ?? null;
}

/** Resolve a close request only for a popup previously observed in this
 * scenario and still owned by its isolated context and opener page. */
export function assertScenarioPopupClosable(snapshot, targetId, observedPopupIds) {
  if (typeof targetId !== "string" || !targetId || targetId.length > 256) {
    throw new TypeError("Closing a scenario popup requires an exact target id");
  }
  if (!(observedPopupIds instanceof Set) || !observedPopupIds.has(targetId)) {
    throw new TypeError("Target was not previously observed as a scenario-created popup");
  }
  const target = snapshot.targets.find((candidate) => candidate.targetId === targetId
    && candidate.type === "page" && candidate.targetId !== snapshot.openerTargetId);
  if (!target) throw new TypeError("Target is no longer an owned scenario-created page");
  return target;
}

export function assertScenarioPopupAtOriginClosable(snapshot, expectedOrigin, observedPopupIds) {
  const origin = normalizeExpectedPopupOrigin(expectedOrigin);
  const matches = snapshot.targets.filter((target) => target.type === "page" && target.targetId !== snapshot.openerTargetId && observedPopupIds instanceof Set && observedPopupIds.has(target.targetId) && (() => {
    try { return new URL(target.url).origin === origin; }
    catch { return false; }
  })());
  if (!matches.length) throw new TypeError(`No observed scenario-created page is currently open at ${origin}`);
  if (matches.length > 1) throw new TypeError(`Multiple observed scenario pages are open at ${origin}; close one by exact target id`);
  return assertScenarioPopupClosable(snapshot, matches[0].targetId, observedPopupIds);
}

function compact(value) {
  if (typeof value === "string" && value.length > 2_000) return `${value.slice(0, 2_000)}…`;
  const encoded = JSON.stringify(value);
  if (encoded && encoded.length > 8_000) return { truncated: true, preview: encoded.slice(0, 8_000) };
  return value;
}

export function normalizeLoopbackOrigin(value) {
  if (typeof value !== "string" || !value.trim()) throw new InfrastructureFailure("A declared loopback preview origin is required for browser navigation");
  let url;
  try { url = new URL(value); }
  catch { throw new InfrastructureFailure(`Invalid preview origin: ${value}`); }
  if (url.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(url.hostname)
    || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new InfrastructureFailure(`Preview origin must be a plain HTTP loopback origin: ${value}`);
  }
  return url.origin;
}

export function assertScenarioOrigin(operations, origin) {
  const navigations = operations.filter((operation) => Array.isArray(operation) && (
    operation[0] === "navigate"
    || (operation[0] === "open" && operation.some((value) => typeof value === "string" && /^https?:\/\//i.test(value)))
  ));
  if (navigations.length === 0) return origin ? normalizeLoopbackOrigin(origin) : null;
  const expected = normalizeLoopbackOrigin(origin);
  for (const operation of navigations) {
    const urlValue = operation[0] === "navigate" ? operation[2] : operation.find((value) => typeof value === "string" && /^https?:\/\//i.test(value));
    let url;
    try { url = new URL(String(urlValue ?? "")); }
    catch { throw new InfrastructureFailure(`Scenario navigation has an invalid URL: ${String(urlValue)}`); }
    if (!["127.0.0.1", "localhost"].includes(url.hostname) || url.origin !== expected) {
      throw new InfrastructureFailure(`Scenario navigation origin ${url.origin} does not match its isolated preview origin ${expected}`);
    }
  }
  return expected;
}

function parseArguments(argv) {
  const values = {};
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index];
    if (!key.startsWith("--")) throw new InfrastructureFailure(`Unexpected argument: ${key}`);
    const value = argv[index + 1];
    if (value === undefined || value.startsWith("--")) throw new InfrastructureFailure(`Missing value for ${key}`);
    values[key.slice(2)] = value;
    index += 1;
  }
  for (const required of ["endpoint-file", "scenario", "output"]) {
    if (!values[required]) throw new InfrastructureFailure(`Missing --${required}`);
  }
  if (values["source-commit-sha"] && !/^[a-f0-9]{40}$/i.test(values["source-commit-sha"])) {
    throw new InfrastructureFailure("Source commit must be a full 40-character Git SHA");
  }
  if (values["source-tree-clean"] !== undefined && !["true", "false"].includes(values["source-tree-clean"])) {
    throw new InfrastructureFailure("Source tree cleanliness must be true or false");
  }
  return values;
}

async function writeNew(path, value) {
  await writeFile(path, value, { flag: "wx" });
}

async function readScenario(path, origin) {
  const bytes = await readFile(path);
  if (bytes.byteLength > MAX_SCENARIO_BYTES) throw new InfrastructureFailure("Scenario exceeds 32 MB quota");
  let parsed;
  try {
    parsed = JSON.parse(bytes.toString("utf8"));
  } catch (error) {
    throw new InfrastructureFailure(`Scenario is not valid JSON: ${error.message}`, { cause: error });
  }
  const operations = Array.isArray(parsed) ? parsed : parsed?.operations;
  if (!Array.isArray(operations)) throw new InfrastructureFailure("Scenario must be an opcode array or { operations: [] }");
  const originValue = origin ? new URL(origin).origin : "";
  const replace = (value) => {
    if (typeof value === "string") return value.replaceAll("{{ORIGIN}}", originValue);
    if (Array.isArray(value)) return value.map(replace);
    if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, replace(item)]));
    return value;
  };
  const replacedOperations = replace(operations);
  assertScenarioOrigin(replacedOperations, origin);
  return { bytes, input: parsed, operations: replacedOperations };
}

class CdpSocket {
  constructor(url, deadlineMs = DEFAULT_DEADLINE_MS) {
    this.url = url;
    this.deadlineMs = deadlineMs;
    this.nextId = 0;
    this.pending = new Map();
    this.listeners = new Set();
  }

  async connect() {
    if (typeof WebSocket !== "function") throw new InfrastructureFailure("Node runtime does not expose WebSocket");
    this.websocket = new WebSocket(this.url);
    await new Promise((resolvePromise, rejectPromise) => {
      const timer = setTimeout(() => rejectPromise(new InfrastructureFailure("CDP connection deadline")), this.deadlineMs);
      this.websocket.addEventListener("open", () => {
        clearTimeout(timer);
        resolvePromise();
      }, { once: true });
      this.websocket.addEventListener("error", () => {
        clearTimeout(timer);
        rejectPromise(new InfrastructureFailure("CDP connection failed"));
      }, { once: true });
    });
    this.websocket.addEventListener("message", ({ data }) => {
      let message;
      try {
        message = JSON.parse(data);
      } catch {
        return;
      }
      if (message.id !== undefined) {
        const pending = this.pending.get(message.id);
        if (!pending) return;
        clearTimeout(pending.timer);
        this.pending.delete(message.id);
        if (message.error) pending.reject(new InfrastructureFailure(`${pending.method}: ${message.error.message}`));
        else pending.resolve(message.result);
        return;
      }
      for (const listener of this.listeners) listener(message);
    });
    this.websocket.addEventListener("close", () => {
      for (const pending of this.pending.values()) {
        clearTimeout(pending.timer);
        pending.reject(new InfrastructureFailure(`CDP closed while waiting for ${pending.method}`));
      }
      this.pending.clear();
    });
  }

  onEvent(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  call(method, params = {}, sessionId, deadlineMs = this.deadlineMs) {
    return new Promise((resolvePromise, rejectPromise) => {
      const id = ++this.nextId;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        rejectPromise(new InfrastructureFailure(`${method} deadline`));
      }, deadlineMs);
      this.pending.set(id, { method, resolve: resolvePromise, reject: rejectPromise, timer });
      this.websocket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }

  async evaluate(expression, sessionId, { userGesture = false, deadlineMs = 120_000 } = {}) {
    const reply = await this.call("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture,
    }, sessionId, deadlineMs);
    if (reply.exceptionDetails) {
      const message = reply.exceptionDetails.exception?.description
        ?? reply.exceptionDetails.exception?.value
        ?? reply.exceptionDetails.text
        ?? "Browser evaluation failed";
      throw new ProductFailure(String(message));
    }
    return reply.result?.value;
  }

  close() {
    if (this.websocket?.readyState === WebSocket.OPEN) this.websocket.close();
  }
}

function browserValue(argument) {
  if (Object.hasOwn(argument, "value")) return argument.value;
  if (argument.unserializableValue) return argument.unserializableValue;
  return argument.description ?? argument.type ?? "unknown";
}

function safeScreenshotPath(output, requested) {
  if (typeof requested !== "string" || !SAFE_SCREENSHOT.test(requested) || requested.includes("..") || isAbsolute(requested)) {
    throw new InfrastructureFailure(`Invalid screenshot path: ${requested}`);
  }
  const outputRoot = resolve(output);
  const target = resolve(outputRoot, requested);
  if (target !== outputRoot && !target.startsWith(`${outputRoot}${sep}`)) throw new InfrastructureFailure("Screenshot escapes output directory");
  return target;
}

export class FastCdpCampaign {
  constructor(socket, output) {
    this.socket = socket;
    this.output = resolve(output);
    this.contexts = new Map();
    this.sessions = new Map();
    this.receipts = [];
    this.browserErrors = [];
    this.browserErrorKeys = new Set();
    this.requests = new Map();
    this.expectedCancellations = [];
    this.observedCancellations = [];
    this.screenshots = [];
    this.cleanup = { attempted: false, disposed: [], errors: [] };
    this.removeEventListener = socket.onEvent((message) => this.receiveEvent(message));
  }

  context(name) {
    const context = this.contexts.get(name);
    if (!context) throw new InfrastructureFailure(`Unknown context: ${name}`);
    return context;
  }

  addBrowserError(error) {
    const normalized = {
      context: error.context ?? null,
      kind: error.kind,
      message: String(error.message ?? "Unknown browser error"),
      url: error.url ?? null,
      timestamp: new Date().toISOString(),
      ...(error.diagnostic ? { diagnostic: error.diagnostic } : {}),
    };
    const key = `${normalized.context}|${normalized.kind}|${normalized.message}|${normalized.url}`;
    if (this.browserErrorKeys.has(key)) return;
    this.browserErrorKeys.add(key);
    this.browserErrors.push(normalized);
  }

  receiveEvent(message) {
    const contextName = this.sessions.get(message.sessionId);
    if (!contextName) return;
    const params = message.params ?? {};
    const requestKey = `${message.sessionId}:${params.requestId}`;
    if (message.method === "Network.requestWillBeSent") {
      this.requests.set(requestKey, { url: params.request?.url, method: params.request?.method, initiator: params.initiator?.type });
    }
    if (message.method === "Runtime.consoleAPICalled" && params.type === "error") {
      this.addBrowserError({
        context: contextName,
        kind: "console-error",
        message: (params.args ?? []).map(browserValue).map(String).join(" "),
      });
    } else if (message.method === "Runtime.exceptionThrown") {
      this.addBrowserError({
        context: contextName,
        kind: "uncaught-exception",
        message: params.exceptionDetails?.exception?.description ?? params.exceptionDetails?.text,
        url: params.exceptionDetails?.url,
      });
    } else if (message.method === "Log.entryAdded" && params.entry?.level === "error") {
      this.addBrowserError({
        context: contextName,
        kind: "log-error",
        message: params.entry.text,
        url: params.entry.url,
      });
    } else if (message.method === "Network.loadingFailed") {
      const request = this.requests.get(requestKey);
      const expectation = this.expectedCancellations.find(entry => matchesExpectedCancellation(params, request, entry));
      if (expectation) {
        expectation.observed++;
        this.observedCancellations.push({ context: contextName, url: request.url, reason: expectation.reason, event: params, timestamp: new Date().toISOString() });
        return;
      }
      this.addBrowserError({
        context: contextName,
        kind: "resource-load-failed",
        message: `${params.type ?? "Resource"}: ${params.errorText ?? "load failed"}${params.canceled ? " (cancelled)" : ""}`,
        url: this.requests.get(requestKey)?.url ?? params.requestId,
        diagnostic: {
          type: params.type ?? null,
          errorText: params.errorText ?? null,
          canceled: params.canceled === true,
          requestId: params.requestId ?? null,
          requestMethod: request?.method ?? null,
          requestUrl: request?.url ?? null,
          initiator: request?.initiator ?? null,
        },
      });
    } else if (message.method === "Network.responseReceived" && Number(params.response?.status) >= 400) {
      this.addBrowserError({
        context: contextName,
        kind: "resource-http-error",
        message: `${params.type ?? "Resource"}: HTTP ${params.response.status}`,
        url: params.response.url,
      });
    } else if (message.method === "Inspector.targetCrashed") {
      this.addBrowserError({ context: contextName, kind: "target-crashed", message: "Browser target crashed" });
    }
  }

  throwIfBrowserErrors() {
    if (!this.browserErrors.length) return;
    const first = this.browserErrors[0];
    throw new ProductFailure(`${first.kind} in ${first.context ?? "browser"}: ${first.message}${first.url ? ` (${first.url})` : ""}`);
  }

  async createContext(name) {
    if (typeof name !== "string" || !/^[a-zA-Z0-9_-]+$/.test(name)) throw new InfrastructureFailure(`Invalid context name: ${name}`);
    if (this.contexts.has(name)) throw new InfrastructureFailure(`Context already exists: ${name}`);
    const { browserContextId } = await this.socket.call("Target.createBrowserContext", { disposeOnDetach: true });
    await this.socket.call("Browser.setDownloadBehavior", { behavior: "deny", browserContextId });
    const { targetId } = await this.socket.call("Target.createTarget", { url: "about:blank", browserContextId });
    const { sessionId } = await this.socket.call("Target.attachToTarget", { targetId, flatten: true });
    const context = { name, browserContextId, targetId, sessionId, mobile: false, observedPopupIds: new Set(), targetIdsBeforeClick: new Set(), mouse: { x: 0, y: 0, button: "none", buttons: 0 } };
    this.contexts.set(name, context);
    this.sessions.set(sessionId, name);
    await Promise.all([
      this.socket.call("Page.enable", {}, sessionId),
      this.socket.call("Runtime.enable", {}, sessionId),
      this.socket.call("Network.enable", {}, sessionId),
      this.socket.call("Log.enable", {}, sessionId),
      this.socket.call("Inspector.enable", {}, sessionId),
      this.socket.call("DOM.enable", {}, sessionId),
      this.socket.call("Accessibility.enable", {}, sessionId),
    ]);
    return { created: name, targetId };
  }

  async defaultContext() {
    if (!this.contexts.has("default")) await this.createContext("default");
    return this.context("default");
  }

  async disposeContext(name) {
    const context = this.context(name);
    await this.socket.call("Target.disposeBrowserContext", { browserContextId: context.browserContextId });
    this.contexts.delete(name);
    this.sessions.delete(context.sessionId);
    return { disposed: name };
  }

  async waitForFunction(context, predicate, deadlineMs = 60_000) {
    const timeout = Number(deadlineMs);
    if (!Number.isFinite(timeout) || timeout < 100 || timeout > 120_000) throw new InfrastructureFailure(`Invalid wait deadline: ${deadlineMs}`);
    return waitAcrossNavigation((source, remaining) => this.socket.evaluate(source, context.sessionId, { deadlineMs: remaining }), predicate, timeout);
  }

  async scenarioTargets(context, { recordPopups = true } = {}) {
    const { targetInfos = [] } = await this.socket.call("Target.getTargets");
    const snapshot = scenarioTargetSnapshot(targetInfos, context.browserContextId, context.targetId);
    if (recordPopups) for (const popup of snapshot.popups) context.observedPopupIds.add(popup.targetId);
    return snapshot;
  }

  async waitForScenarioPopup(context, expectedOrigin, deadlineMs = 10_000) {
    const origin = normalizeExpectedPopupOrigin(expectedOrigin);
    const timeout = Number(deadlineMs);
    if (!Number.isFinite(timeout) || timeout < 100 || timeout > 30_000) {
      throw new InfrastructureFailure(`Invalid popup wait deadline: ${deadlineMs}`);
    }
    const deadline = performance.now() + timeout;
    for (;;) {
      const snapshot = await this.scenarioTargets(context, { recordPopups: false });
      const popup = findNewScenarioPageForOrigin(snapshot, origin, context.targetIdsBeforeClick);
      if (popup) {
        context.observedPopupIds.add(popup.targetId);
        return { ...popup, scenarioCreated: true };
      }
      const remaining = deadline - performance.now();
      if (remaining <= 0) throw new ProductFailure(`No scenario-created popup opened at ${origin}`);
      await new Promise((resolvePromise) => setTimeout(resolvePromise, Math.min(100, remaining)));
    }
  }

  async dispatchMouse(context, type, x, y, button = "none", buttons = 0, clickCount = 0) {
    const px = Number(x);
    const py = Number(y);
    if (!Number.isFinite(px) || !Number.isFinite(py)) throw new InfrastructureFailure("Mouse coordinates must be finite numbers");
    await this.socket.call("Input.dispatchMouseEvent", { type, x: px, y: py, button, buttons, clickCount, pointerType: "mouse" }, context.sessionId);
    context.mouse = { x: px, y: py, button, buttons };
  }

  async screenshot(context, file) {
    const target = safeScreenshotPath(this.output, file);
    await mkdir(dirname(target), { recursive: true });
    const { data } = await this.socket.call("Page.captureScreenshot", {
      format: "png",
      fromSurface: true,
      captureBeyondViewport: false,
    }, context.sessionId, 30_000);
    const bytes = Buffer.from(data, "base64");
    await writeNew(target, bytes);
    const receipt = {
      eventId: randomUUID(),
      context: context.name,
      targetId: context.targetId,
      file: relative(this.output, target).replaceAll("\\", "/"),
      bytes: bytes.byteLength,
      sha256: sha256(bytes),
    };
    this.screenshots.push(receipt);
    return receipt;
  }

  async clickAccessible(context, arguments_) {
    const [roleKeyword, role, action, nameKeyword, name, exactFlag] = arguments_;
    if (roleKeyword !== "role" || action !== "click" || nameKeyword !== "--name" || typeof name !== "string") {
      throw new InfrastructureFailure("find syntax is: ['find','role','<role>','click','--name','<accessible name>','--exact?']");
    }
    const exact = exactFlag === "--exact";
    const { nodes = [] } = await this.socket.call("Accessibility.getFullAXTree", {}, context.sessionId);
    const matches = nodes.filter((node) => {
      if (node.ignored || node.role?.value !== role || typeof node.backendDOMNodeId !== "number") return false;
      const accessibleName = String(node.name?.value ?? "");
      return exact ? accessibleName === name : accessibleName.toLocaleLowerCase().includes(name.toLocaleLowerCase());
    });
    if (!matches.length) throw new ProductFailure(`No accessible ${role} named ${JSON.stringify(name)}`);
    if (matches.length > 1) throw new ProductFailure(`Accessible ${role} named ${JSON.stringify(name)} is ambiguous (${matches.length} matches)`);
    const match = matches[0];
    const disabled = (match.properties ?? []).find((property) => property.name === "disabled")?.value?.value;
    if (disabled === true) throw new ProductFailure(`Accessible ${role} named ${JSON.stringify(name)} is disabled`);
    await this.socket.call("DOM.scrollIntoViewIfNeeded", { backendNodeId: match.backendDOMNodeId }, context.sessionId);
    const model = await this.socket.call("DOM.getBoxModel", { backendNodeId: match.backendDOMNodeId }, context.sessionId);
    const quad = model.model?.border ?? model.model?.content;
    if (!Array.isArray(quad) || quad.length !== 8) throw new ProductFailure(`Accessible ${role} named ${JSON.stringify(name)} has no clickable box`);
    const x = (quad[0] + quad[2] + quad[4] + quad[6]) / 4;
    const y = (quad[1] + quad[3] + quad[5] + quad[7]) / 4;
    await this.dispatchMouse(context, "mouseMoved", x, y, "none", 0);
    await this.dispatchMouse(context, "mousePressed", x, y, "left", 1, 1);
    await this.dispatchMouse(context, "mouseReleased", x, y, "left", 0, 1);
    return { role, name, exact, backendDOMNodeId: match.backendDOMNodeId, point: { x, y } };
  }

  async resolvePoint(context, expression) {
    const source = JSON.stringify(String(expression));
    const point = await this.socket.evaluate(`(()=>{const source=${source};const candidate=(0,eval)(source);const value=typeof candidate==='function'?candidate():candidate;if(Array.isArray(value)&&value.length>=2)return{x:Number(value[0]),y:Number(value[1])};if(value&&typeof value==='object')return{x:Number(value.x),y:Number(value.y)};throw Error('Drag point expression must return {x,y} or [x,y]')})()`, context.sessionId);
    if (!Number.isFinite(point?.x) || !Number.isFinite(point?.y)) throw new ProductFailure("Drag point expression returned non-finite coordinates");
    return point;
  }

  async dragPointer(context, fromX, fromY, toX, toY, requestedSteps = 8, requestedButton = "left") {
    const steps = Number(requestedSteps);
    if (!Number.isInteger(steps) || steps < 1 || steps > 100) throw new InfrastructureFailure(`Invalid drag step count: ${requestedSteps}`);
    const button = String(requestedButton);
    const buttons = button === "left" ? 1 : button === "right" ? 2 : button === "middle" ? 4 : 0;
    if (!buttons) throw new InfrastructureFailure(`Unsupported drag button: ${button}`);
    await this.dispatchMouse(context, "mouseMoved", fromX, fromY, "none", 0);
    await this.dispatchMouse(context, "mousePressed", fromX, fromY, button, buttons, 1);
    for (let step = 1; step <= steps; step += 1) {
      const fraction = step / steps;
      await this.dispatchMouse(
        context,
        "mouseMoved",
        Number(fromX) + (Number(toX) - Number(fromX)) * fraction,
        Number(fromY) + (Number(toY) - Number(fromY)) * fraction,
        button,
        buttons,
      );
    }
    await this.dispatchMouse(context, "mouseReleased", toX, toY, button, 0, 1);
    return { from: [Number(fromX), Number(fromY)], to: [Number(toX), Number(toY)], steps, button };
  }

  async execute(operation) {
    if (!Array.isArray(operation) || !operation.length || typeof operation[0] !== "string") {
      throw new InfrastructureFailure("Each operation must be a non-empty opcode tuple");
    }
    const [rawOpcode, ...inputArgs] = operation;
    if (rawOpcode === "expect-cancelled-fetch") {
      const [url, maximum, reason] = inputArgs;
      if (inputArgs.length !== 3 || typeof url !== "string" || !/^http:\/\/127\.0\.0\.1:\d+\/[^?#]*$/.test(url)
        || !Number.isInteger(maximum) || maximum < 1 || maximum > 10 || typeof reason !== "string" || reason.length < 20) {
        throw new InfrastructureFailure("Expected cancellation needs an exact loopback GET URL, a bounded count and a reviewed reason");
      }
      this.expectedCancellations.push({ url, maximum, reason, observed: 0 });
      return { url, maximum, reason };
    }
    let args = inputArgs;
    let compatibility = false;
    let compatibilityOpcode = rawOpcode;
    if (rawOpcode === "set" && inputArgs[0] === "viewport") {
      compatibility = true;
      compatibilityOpcode = "viewport";
      args = ["default", inputArgs[1], inputArgs[2]];
    } else if (rawOpcode === "open" && typeof inputArgs[0] === "string" && /^https?:\/\//.test(inputArgs[0])) {
      compatibility = true;
      compatibilityOpcode = "navigate";
      args = ["default", inputArgs[0]];
    } else if (rawOpcode === "wait" && inputArgs[0] === "--fn") {
      compatibility = true;
      args = ["default", inputArgs[1], inputArgs[2]];
    } else if ((rawOpcode === "eval" || rawOpcode === "screenshot") && inputArgs.length === 1) {
      compatibility = true;
      args = ["default", inputArgs[0]];
    } else if (rawOpcode === "find") {
      compatibility = true;
      args = ["default", ...inputArgs];
    } else if (rawOpcode === "key" && inputArgs.length !== 3) {
      if (inputArgs.length < 1 || inputArgs.length > 2) {
        throw new InfrastructureFailure("Key syntax is: ['key','<key>',optionalModifierBitmask] or ['key','<context>','<key>',optionalModifierBitmask]");
      }
      compatibility = true;
      args = ["default", ...inputArgs];
    } else if (rawOpcode === "drag" && inputArgs[0] === "--from") {
      compatibility = true;
      args = ["default", ...inputArgs];
    } else if (rawOpcode === "errors" && inputArgs.length === 0) {
      this.throwIfBrowserErrors();
      return { count: 0 };
    }
    if (compatibility) await this.defaultContext();
    const aliases = {
      create: "context",
      open: "navigate",
      setViewport: "viewport",
      evaluate: "eval",
      waitForFunction: "wait",
      mouse_move: "mouseMove",
      mouse_down: "mouseDown",
      mouse_up: "mouseUp",
    };
    const opcode = aliases[compatibilityOpcode] ?? compatibilityOpcode;
    if (opcode === "context") return this.createContext(args[0]);
    const context = this.context(args[0]);
    if (opcode === "init-script") {
      if (typeof args[1] !== "string" || !args[1].trim()) throw new InfrastructureFailure("init-script requires a nonempty source string");
      return this.socket.call("Page.addScriptToEvaluateOnNewDocument", { source: args[1] }, context.sessionId);
    }
    if (opcode === "navigate") {
      const url = String(args[1] ?? "");
      if (!/^https?:\/\/127\.0\.0\.1(?::\d+)?(?:\/|$)/.test(url) && !/^https?:\/\/localhost(?::\d+)?(?:\/|$)/.test(url)) {
        throw new InfrastructureFailure(`Navigation must stay on loopback: ${url}`);
      }
      const result = await this.socket.call("Page.navigate", { url }, context.sessionId);
      if (result.errorText) throw new InfrastructureFailure(`Navigation failed: ${result.errorText}`);
      return { frameId: result.frameId, url };
    }
    if (opcode === "viewport") {
      const width = Number(args[1]);
      const height = Number(args[2]);
      const mobile = args[3] === "mobile";
      if (!Number.isInteger(width) || !Number.isInteger(height) || width < 320 || width > 4_096 || height < 320 || height > 4_096) {
        throw new InfrastructureFailure(`Invalid viewport: ${args[1]}x${args[2]}`);
      }
      await this.socket.call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile }, context.sessionId);
      await this.socket.call("Emulation.setTouchEmulationEnabled", touchEmulationParameters(mobile), context.sessionId);
      context.mobile = mobile;
      return { width, height, deviceScaleFactor: 1, mobile };
    }
    if (opcode === "wait") return this.waitForFunction(context, args[1], args[2]);
    if (opcode === "target-list") {
      const snapshot = await this.scenarioTargets(context, { recordPopups: false });
      context.targetIdsBeforeClick = new Set(snapshot.targets.map((target) => target.targetId));
      return snapshot;
    }
    if (opcode === "target-wait") return this.waitForScenarioPopup(context, args[1], args[2]);
    if (opcode === "target-close-created") {
      const targetId = String(args[1] ?? "");
      const snapshot = await this.scenarioTargets(context, { recordPopups: false });
      const target = assertScenarioPopupClosable(snapshot, targetId, context.observedPopupIds);
      const result = await this.socket.call("Target.closeTarget", { targetId: target.targetId });
      if (result.success !== true) throw new ProductFailure(`Browser did not close scenario popup ${target.targetId}`);
      context.observedPopupIds.delete(target.targetId);
      return { targetId: target.targetId, url: target.url, closed: true };
    }
    if (opcode === "target-close-origin") {
      const origin = normalizeExpectedPopupOrigin(String(args[1] ?? ""));
      const snapshot = await this.scenarioTargets(context, { recordPopups: false });
      const target = assertScenarioPopupAtOriginClosable(snapshot, origin, context.observedPopupIds);
      const result = await this.socket.call("Target.closeTarget", { targetId: target.targetId });
      if (result.success !== true) throw new ProductFailure(`Browser did not close scenario popup ${target.targetId}`);
      context.observedPopupIds.delete(target.targetId);
      return { targetId: target.targetId, url: target.url, closed: true };
    }
    if (opcode === "set-files") {
      const selector = String(args[1] ?? "");
      const requestedPaths = args.slice(2);
      if (!selector || selector.length > 500 || requestedPaths.length !== 1) throw new InfrastructureFailure("set-files syntax is: ['set-files', context, file-input-selector, proof-fixture-path]");
      const filePath = await resolveProofFixtureFile(process.cwd(), requestedPaths[0]);
      const document = await this.socket.call("DOM.getDocument", { depth: -1, pierce: true }, context.sessionId);
      const matches = await this.socket.call("DOM.querySelectorAll", { nodeId: document.root.nodeId, selector }, context.sessionId);
      if (matches.nodeIds?.length !== 1) throw new ProductFailure("set-files selector must match one file input; found " + (matches.nodeIds?.length ?? 0));
      const described = await this.socket.call("DOM.describeNode", { nodeId: matches.nodeIds[0] }, context.sessionId);
      const node = described.node;
      const attributes = node?.attributes ?? [];
      let inputType = "";
      for (let index = 0; index + 1 < attributes.length; index += 2) if (attributes[index] === "type") inputType = attributes[index + 1];
      if (node?.localName !== "input" || inputType.toLowerCase() !== "file" || !Number.isInteger(node.backendNodeId)) throw new ProductFailure("set-files target must be one native file input");
      const resolved = await this.socket.call("DOM.resolveNode", { backendNodeId: node.backendNodeId }, context.sessionId);
      const objectId = resolved.object?.objectId;
      if (typeof objectId !== "string" || !objectId) throw new ProductFailure("set-files could not retain a reference to the native file input");
      await this.socket.call("DOM.setFileInputFiles", { backendNodeId: node.backendNodeId, files: [filePath] }, context.sessionId);
      const dispatched = await this.socket.call("Runtime.callFunctionOn", {
        objectId,
        functionDeclaration: `function() { const fileCount = this.files?.length ?? 0; if (fileCount !== 1) return { attached: this.isConnected, fileCount, dispatched: false }; if (!this.isConnected) return { attached: false, fileCount, dispatched: false }; this.dispatchEvent(new Event("input", { bubbles: true })); this.dispatchEvent(new Event("change", { bubbles: true })); return { attached: this.isConnected, fileCount, dispatched: true }; }`,
        returnByValue: true,
      }, context.sessionId);
      if (dispatched.exceptionDetails) throw new ProductFailure("set-files failed: " + (dispatched.exceptionDetails.exception?.description ?? dispatched.exceptionDetails.text ?? "browser evaluation failed"));
      const eventState = dispatched.result?.value;
      if (eventState?.fileCount !== 1) throw new ProductFailure("set-files did not retain the selected fixture in the native file input (" + JSON.stringify(eventState ?? null) + ")");
      return { selector, files: [proofFixtureRelativePath(requestedPaths[0])], changeEventObserved: eventState.attached === false, dispatched: eventState.dispatched === true ? ["input", "change"] : [] };
    }
    if (opcode === "intercept-file-chooser") {
      if (typeof args[1] !== "boolean") throw new InfrastructureFailure("intercept-file-chooser requires an explicit boolean enabled value");
      await this.socket.call("Page.setInterceptFileChooserDialog", { enabled: args[1] }, context.sessionId);
      return { enabled: args[1] };
    }
    if (opcode === "eval") return compact(await this.socket.evaluate(String(args[1] ?? ""), context.sessionId, { userGesture: true }));
    if (opcode === "fill" || opcode === "select") {
      const source = controlValueSource(opcode, args[1], args[2]);
      return compact(await this.socket.evaluate(source, context.sessionId, { userGesture: true }));
    }
    if (opcode === "key") {
      const definitions = {
        ArrowLeft: { key: "ArrowLeft", code: "ArrowLeft", virtualKeyCode: 37 },
        ArrowUp: { key: "ArrowUp", code: "ArrowUp", virtualKeyCode: 38 },
        ArrowRight: { key: "ArrowRight", code: "ArrowRight", virtualKeyCode: 39 },
        ArrowDown: { key: "ArrowDown", code: "ArrowDown", virtualKeyCode: 40 },
        Escape: { key: "Escape", code: "Escape", virtualKeyCode: 27 },
        Enter: { key: "Enter", code: "Enter", virtualKeyCode: 13, text: "\r" },
        Tab: { key: "Tab", code: "Tab", virtualKeyCode: 9 },
        Space: { key: " ", code: "Space", virtualKeyCode: 32, text: " " },
        Home: { key: "Home", code: "Home", virtualKeyCode: 36 },
        End: { key: "End", code: "End", virtualKeyCode: 35 },
        k: { key: "k", code: "KeyK", virtualKeyCode: 75, text: "k" },
        z: { key: "z", code: "KeyZ", virtualKeyCode: 90, text: "z" },
        "1": { key: "1", code: "Digit1", virtualKeyCode: 49, text: "1" },
        "2": { key: "2", code: "Digit2", virtualKeyCode: 50, text: "2" },
        "3": { key: "3", code: "Digit3", virtualKeyCode: 51, text: "3" },
        "4": { key: "4", code: "Digit4", virtualKeyCode: 52, text: "4" },
        "5": { key: "5", code: "Digit5", virtualKeyCode: 53, text: "5" },
        "6": { key: "6", code: "Digit6", virtualKeyCode: 54, text: "6" },
        "7": { key: "7", code: "Digit7", virtualKeyCode: 55, text: "7" },
        "8": { key: "8", code: "Digit8", virtualKeyCode: 56, text: "8" },
        "9": { key: "9", code: "Digit9", virtualKeyCode: 57, text: "9" },
      };
      const name = args[1];
      if (typeof name !== "string" || !Object.hasOwn(definitions, name)) {
        throw new InfrastructureFailure(`Unsupported key: ${String(name)}`);
      }
      const modifiers = args[2] ?? 0;
      if (!Number.isInteger(modifiers) || modifiers < 0 || modifiers > 15) {
        throw new InfrastructureFailure("Key modifiers must be an integer bitmask from 0 to 15 (Alt=1, Control=2, Meta=4, Shift=8)");
      }
      const definition = definitions[name];
      const common = {
        key: definition.key,
        code: definition.code,
        windowsVirtualKeyCode: definition.virtualKeyCode,
        nativeVirtualKeyCode: definition.virtualKeyCode,
        modifiers,
        isKeypad: false,
      };
      await this.socket.call("Input.dispatchKeyEvent", {
        ...common,
        type: definition.text ? "keyDown" : "rawKeyDown",
        ...(definition.text ? { text: definition.text, unmodifiedText: definition.text } : {}),
        autoRepeat: false,
      }, context.sessionId);
      await this.socket.call("Input.dispatchKeyEvent", { ...common, type: "keyUp" }, context.sessionId);
      return { key: name, modifiers, method: "Input.dispatchKeyEvent down/up" };
    }
    if (opcode === "assert") {
      const source = scenarioAssertionSource(args[1], args[2] ?? `Assertion failed in ${context.name}`);
      return this.socket.evaluate(source, context.sessionId);
    }
    if (opcode === "mouseMove") {
      await this.dispatchMouse(context, "mouseMoved", args[1], args[2], context.mouse.button, context.mouse.buttons);
      return { x: Number(args[1]), y: Number(args[2]) };
    }
    if (opcode === "mouseDown") {
      const button = args[3] ?? "left";
      const buttons = button === "left" ? 1 : button === "right" ? 2 : button === "middle" ? 4 : 0;
      await this.dispatchMouse(context, "mouseMoved", args[1], args[2], "none", 0);
      await this.dispatchMouse(context, "mousePressed", args[1], args[2], button, buttons, Number(args[4] ?? 1));
      return { x: Number(args[1]), y: Number(args[2]), button };
    }
    if (opcode === "mouseUp") {
      const button = args[3] ?? (context.mouse.button === "none" ? "left" : context.mouse.button);
      await this.dispatchMouse(context, "mouseReleased", args[1] ?? context.mouse.x, args[2] ?? context.mouse.y, button, 0, Number(args[4] ?? 1));
      return { x: Number(args[1] ?? context.mouse.x), y: Number(args[2] ?? context.mouse.y), button };
    }
    if (opcode === "find") return this.clickAccessible(context, args.slice(1));
    if (opcode === "click-selector") {
      if (context.mobile) throw new InfrastructureFailure("click-selector is reserved for a mouse viewport; use tap in an explicitly emulated touch viewport");
      const selector = String(args[1] ?? "");
      const count = Number(args[2] ?? 1);
      if (!Number.isInteger(count) || count < 1 || count > 3) throw new InfrastructureFailure("click-selector count must be an integer between 1 and 3");
      const target = await this.socket.evaluate(clickSelectorSource(selector), context.sessionId);
      for (let clickIndex = 0; clickIndex < count; clickIndex += 1) {
        await this.dispatchMouse(context, "mouseMoved", target.x, target.y, "none", 0);
        await this.dispatchMouse(context, "mousePressed", target.x, target.y, "left", 1, 1);
        await this.dispatchMouse(context, "mouseReleased", target.x, target.y, "left", 0, 1);
      }
      return { selector, count, ...target, method: "Input.dispatchMouseEvent" };
    }
    if (opcode === "tap") {
      if (!context.mobile) throw new InfrastructureFailure("tap is reserved for an explicitly emulated mobile/touch viewport");
      const selector = String(args[1] ?? "");
      const count = Number(args[2] ?? 1);
      if (!selector.trim() || selector.length > 500) throw new InfrastructureFailure("tap requires an exact CSS selector of at most 500 characters");
      if (!Number.isInteger(count) || count < 1 || count > 3) throw new InfrastructureFailure("tap count must be an integer between 1 and 3");
      const target = await this.socket.evaluate(`(()=>{const selector=${JSON.stringify(selector)};const nodes=[...document.querySelectorAll(selector)];if(nodes.length!==1)throw Error('tap selector must match exactly one element; found '+nodes.length);const node=nodes[0];const style=getComputedStyle(node);if(node.disabled||style.display==='none'||style.visibility==='hidden'||!node.getClientRects().length)throw Error('tap target is hidden or disabled');node.scrollIntoView({block:'center',inline:'center'});const rect=node.getBoundingClientRect();if(rect.width<=0||rect.height<=0)throw Error('tap target has no visible box');return{x:Math.round(rect.left+rect.width/2),y:Math.round(rect.top+rect.height/2),label:(node.getAttribute('aria-label')||node.innerText||node.textContent||'').trim()}})()`, context.sessionId);
      if (target.x < 0 || target.y < 0) throw new ProductFailure("tap target is outside the visible viewport");
      for (let tapIndex = 0; tapIndex < count; tapIndex += 1) {
        await this.socket.call("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 1, x: target.x, y: target.y, radiusX: 2, radiusY: 2, force: 1 }] }, context.sessionId);
        await this.socket.call("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }, context.sessionId);
      }
      return { selector, count, x: target.x, y: target.y, label: target.label, method: "Input.dispatchTouchEvent" };
    }
    if (opcode === "drag" && args[1] === "--from") {
      const fromIndex = args.indexOf("--from");
      const toIndex = args.indexOf("--to");
      const stepsIndex = args.indexOf("--steps");
      const buttonIndex = args.indexOf("--button");
      if (fromIndex === -1 || toIndex === -1 || toIndex !== fromIndex + 2) {
        throw new InfrastructureFailure("Expression drag syntax is: ['drag','--from','<JS>','--to','<JS>','--steps','8','--button','left']");
      }
      const from = await this.resolvePoint(context, args[fromIndex + 1]);
      const to = await this.resolvePoint(context, args[toIndex + 1]);
      return this.dragPointer(context, from.x, from.y, to.x, to.y, stepsIndex === -1 ? 8 : args[stepsIndex + 1], buttonIndex === -1 ? "left" : args[buttonIndex + 1]);
    }
    if (opcode === "drag") {
      const [fromX, fromY, toX, toY, requestedSteps = 8, requestedButton = "left"] = args.slice(1);
      return this.dragPointer(context, fromX, fromY, toX, toY, requestedSteps, requestedButton);
    }
    if (opcode === "screenshot") return this.screenshot(context, args[1]);
    if (opcode === "errors") {
      this.throwIfBrowserErrors();
      return { count: 0 };
    }
    if (opcode === "dispose") return this.disposeContext(args[0]);
    throw new InfrastructureFailure(`Unsupported opcode: ${rawOpcode}`);
  }

  async run(operations) {
    for (let index = 0; index < operations.length; index += 1) {
      this.throwIfBrowserErrors();
      const operation = operations[index];
      const started = performance.now();
      try {
        const value = await this.execute(operation);
        this.throwIfBrowserErrors();
        this.receipts.push({ index, opcode: operation[0], context: operation[1] ?? null, elapsedMs: performance.now() - started, value: compact(value) });
      } catch (error) {
        this.receipts.push({ index, opcode: operation?.[0] ?? null, context: operation?.[1] ?? null, elapsedMs: performance.now() - started, error: error.message });
        for (const context of this.contexts.values()) {
          try { await this.screenshot(context, `failure-op-${index}-${context.name}.png`); }
          catch (captureError) { this.receipts.push({ index, diagnostic: "failure-screenshot", error: captureError.message }); }
        }
        if (error instanceof ProductFailure || error instanceof InfrastructureFailure) throw error;
        throw new InfrastructureFailure(`Opcode ${index} (${operation?.[0] ?? "unknown"}) failed: ${error.message}`, { cause: error });
      }
    }
    for (const context of this.contexts.values()) {
      await this.socket.evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))", context.sessionId);
    }
    this.throwIfBrowserErrors();
  }

  async cleanupContexts() {
    this.cleanup.attempted = true;
    for (const [name, context] of [...this.contexts.entries()]) {
      try {
        await this.socket.call("Target.disposeBrowserContext", { browserContextId: context.browserContextId });
        this.cleanup.disposed.push(name);
      } catch (error) {
        this.cleanup.errors.push({ context: name, message: error.message });
      } finally {
        this.contexts.delete(name);
        this.sessions.delete(context.sessionId);
      }
    }
    this.removeEventListener();
    if (this.cleanup.errors.length) throw new InfrastructureFailure(`Context cleanup failed: ${this.cleanup.errors[0].message}`);
  }
}

async function hashSourceFiles(scenarioPath) {
  const candidates = [
    join(SCRIPT_DIR, "fast-cdp.mjs"),
    join(SCRIPT_DIR, "run-fast-cdp.ps1"),
    join(SCRIPT_DIR, "invoke-dans1-fast-cdp.ps1"),
    resolve(scenarioPath),
  ];
  const entries = {};
  for (const path of candidates) {
    try {
      const bytes = await readFile(path);
      entries[path === resolve(scenarioPath) ? `scenario:${basename(path)}` : basename(path)] = sha256(bytes);
    } catch (error) {
      if (path === resolve(scenarioPath)) throw error;
    }
  }
  return entries;
}

async function collectManifest(root, current = root) {
  const entries = [];
  for (const item of await readdir(current, { withFileTypes: true })) {
    const path = join(current, item.name);
    if (item.isDirectory()) entries.push(...await collectManifest(root, path));
    else if (item.isFile() && item.name !== "sha256-manifest.json") {
      const bytes = await readFile(path);
      entries.push({ path: relative(root, path).replaceAll("\\", "/"), bytes: bytes.byteLength, sha256: sha256(bytes) });
    }
  }
  return entries.sort((left, right) => left.path.localeCompare(right.path));
}

async function main() {
  const options = parseArguments(process.argv.slice(2));
  const executionHost = hostname().trim().split(".")[0].toLowerCase();
  const expectedHost = options["execution-host"] ?? "dans1";
  if (!["dans1", "daniel", "daniels"].includes(expectedHost) || executionHost !== expectedHost) {
    throw new InfrastructureFailure(`Raw-CDP execution expected ${expectedHost}; observed ${executionHost}`);
  }
  const output = resolve(options.output);
  await mkdir(output, { recursive: true });
  const startedAt = new Date().toISOString();
  const started = performance.now();
  let socket;
  let campaign;
  let operations = [];
  let browserVersion = null;
  let browserCommandLine = null;
  let failure = null;
  let cleanupFailure = null;
  let sourceHashes = {};
  let scenarioSha256 = null;
  try {
    const scenario = await readScenario(resolve(options.scenario), options.origin);
    const previewOrigin = assertScenarioOrigin(scenario.operations, options.origin);
    scenarioSha256 = sha256(scenario.bytes);
    operations = scenario.operations;
    sourceHashes = await hashSourceFiles(options.scenario);
    await writeNew(join(output, "scenario.json"), `${JSON.stringify(scenario.input, null, 2)}\n`);
    const endpointLines = (await readFile(resolve(options["endpoint-file"]), "utf8")).trim().split(/\r?\n/);
    const port = Number(endpointLines[0]);
    const websocketPath = endpointLines[1];
    if (!Number.isInteger(port) || port < 1024 || port > 65535 || !/^\/devtools\/browser\//.test(websocketPath ?? "")) {
      throw new InfrastructureFailure("Invalid DevToolsActivePort file");
    }
    socket = new CdpSocket(`ws://127.0.0.1:${port}${websocketPath}`);
    await socket.connect();
    browserVersion = await socket.call("Browser.getVersion");
    browserCommandLine = await socket.call("Browser.getBrowserCommandLine");
    const args = browserCommandLine.arguments ?? [];
    if (args.some((argument) => /^--(no-sandbox|disable-setuid-sandbox|single-process|disable-seccomp-filter-sandbox|disable-gpu-sandbox)(=|$)/.test(argument))) {
      throw new InfrastructureFailure("Unsafe browser sandbox argument detected");
    }
    campaign = new FastCdpCampaign(socket, output);
    await writeNew(join(output, "run-binding.json"), `${JSON.stringify({
      runId: options["run-id"] ?? randomUUID(),
      host: hostname(),
      startedAt,
      node: process.version,
      browserVersion,
      browserCommandLine,
      endpoint: { host: "127.0.0.1", port },
      origin: previewOrigin,
      sourceCommitSha: options["source-commit-sha"] ?? null,
      sourceTreeClean: options["source-tree-clean"] === "true",
      sourceHashes,
      scenarioSha256,
    }, null, 2)}\n`);
    await campaign.run(operations);
  } catch (error) {
    failure = error;
  } finally {
    if (campaign) {
      try {
        await campaign.cleanupContexts();
      } catch (error) {
        cleanupFailure = error;
      }
    }
    // Only a launcher that owns this exact browser opts into process shutdown.
    // Closing Chrome through CDP lets it drain its children and redirected logs.
    if (socket && options["close-browser"] === "true") {
      try { await socket.call("Browser.close", {}, undefined, 5_000); }
      catch (error) { if (!cleanupFailure) cleanupFailure = error; }
    }
    socket?.close();
  }
  if (cleanupFailure && !failure) failure = cleanupFailure;
  const verdict = failure ? (failure instanceof ProductFailure ? "FAIL" : "INFRA_FAILURE") : "PASS";
  const results = {
    schemaVersion: 1,
    method: "raw CDP hot-socket declarative opcode batch; fail-fast; reactive readiness",
    host: hostname(),
    startedAt,
    completedAt: new Date().toISOString(),
    node: process.version,
    browserVersion,
    sourceCommitSha: options["source-commit-sha"] ?? null,
    origin: options.origin ? normalizeLoopbackOrigin(options.origin) : null,
    sourceTreeClean: options["source-tree-clean"] === "true",
    sourceHashes,
    scenarioSha256,
    plannedOperations: operations.length,
    completedOperations: campaign?.receipts.filter((receipt) => !receipt.error).length ?? 0,
    elapsedMs: performance.now() - started,
    verdict,
    error: failure ? { name: failure.name, message: failure.message } : null,
    browserErrors: campaign?.browserErrors ?? [],
    expectedCancellations: campaign?.expectedCancellations ?? [],
    observedCancellations: campaign?.observedCancellations ?? [],
    screenshots: campaign?.screenshots ?? [],
    cleanup: campaign?.cleanup ?? { attempted: false, disposed: [], errors: [] },
    receipts: campaign?.receipts ?? [],
    limitations: [
      "Browser-level CDP is host authority and is never delegated to untrusted workers.",
      "This runner proves the supplied loopback scenario only; it does not claim deployment or live-device verification.",
    ],
  };
  try {
    await writeNew(join(output, "browser-results.json"), `${JSON.stringify(results, null, 2)}\n`);
    const manifest = {
      schemaVersion: 1,
      host: hostname(),
      generatedAt: new Date().toISOString(),
      entries: await collectManifest(output),
    };
    const manifestBytes = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`);
    await writeNew(join(output, "sha256-manifest.json"), manifestBytes);
    process.stdout.write(`${JSON.stringify({ ...results, receipts: undefined, manifestSha256: sha256(manifestBytes) })}\n`);
  } catch (writeError) {
    process.stderr.write(`Failed to preserve structured evidence: ${writeError.stack ?? writeError}\n`);
    process.exitCode = 2;
    return;
  }
  if (failure) process.exitCode = verdict === "FAIL" ? 1 : 2;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((error) => {
  process.stderr.write(`${error.stack ?? error}\n`);
  process.exitCode = 2;
});
