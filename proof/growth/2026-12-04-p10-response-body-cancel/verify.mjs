import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const base = "710ef50841f825d1677125111f94ac8c0cdb213f";
const panelPath = "src/studio/pricing/PricingResearchPanel.tsx";
const panelUrl = new URL("../../../" + panelPath, import.meta.url).href;
const historical = process.argv.includes("--original");
let slots = [], cursor = 0, effects = [], changed = Promise.withResolvers();
const hookUrl = "data:text/javascript," + encodeURIComponent("export const {useEffect,useRef,useState}=globalThis.p10PanelHooks");
globalThis.p10PanelHooks = {
  useState(initial) {
    const at = cursor++;
    if (at === slots.length) slots.push(typeof initial === "function" ? initial() : initial);
    return [slots[at], next => {
      slots[at] = typeof next === "function" ? next(slots[at]) : next;
      const previous = changed; changed = Promise.withResolvers(); previous.resolve();
    }];
  },
  useRef(initial) { const at = cursor++; if (at === slots.length) slots.push({ current: initial }); return slots[at]; },
  useEffect(effect) { const at = cursor++; if (at === slots.length) { slots.push(true); effects.push(effect); } },
};
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL === panelUrl) {
      if (specifier === "react") return { url: hookUrl, shortCircuit: true };
      if (specifier.endsWith(".css")) return { url: "data:text/javascript,export%20default%20null", shortCircuit: true };
      if (specifier.endsWith("/credentialShapes")) return next(specifier + ".ts", context);
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url !== panelUrl) return next(url, context);
    const source = historical ? execFileSync("git", ["show", base + ":" + panelPath], { cwd: root, encoding: "utf8" }) : readFileSync(new URL(url), "utf8");
    const compiled = ts.transpileModule(source, { fileName: panelPath, compilerOptions: {
      target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX,
    } });
    return { format: "module", source: compiled.outputText, shortCircuit: true };
  },
});
const { PricingResearchPanel } = await import(panelUrl);
const render = () => { cursor = 0; return PricingResearchPanel({ projectId: "fixture-body-cancel" }); };
function children(node) {
  if (Array.isArray(node)) return node.flatMap(children);
  return node?.props ? [node, ...children(node.props.children)] : [];
}
function control(predicate) {
  const found = children(render()).find(predicate); assert.ok(found, "Expected panel element"); return found;
}
async function within(wait, label) {
  let timer;
  try { return await Promise.race([wait, new Promise((_, reject) => { timer = setTimeout(() => reject(Error(label)), 4000); })]); }
  finally { clearTimeout(timer); }
}
async function phase(attribute, value) {
  while (render().props[attribute] !== value) await within(changed.promise, "Panel never reached " + value);
}

let mode, received, reading, closed, searches;
const server = createServer(async (req, res) => {
  if (req.url !== "/api/pricing-research") throw Error("Unexpected route in fixture");
  res.setHeader("Content-Type", "application/json");
  if (req.method === "GET") return res.end(JSON.stringify({ provider: "Firecrawl", configured: true, available: true, message: "Synthetic allowance available" }));
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const request = JSON.parse(Buffer.concat(chunks));
  searches.push(request.requestId);
  res.once("close", () => { if (!res.writableEnded) closed.resolve(); });
  received.resolve();
  if (mode === "before-headers") return;
  if (mode === "after-headers") { res.write('{"result":'); return; }
  if (mode === "malformed") { res.end('{"result":'); return; }
  const now = new Date().toISOString();
  res.end(JSON.stringify({ result: { requestId: request.requestId, query: request.query, country: request.country,
    startedAt: now, finishedAt: now, provider: "firecrawl", endpoint: "search", candidates: [{ url: "https://supplier.example/bracket" }],
    creditsUsed: 1, nominalCreditEstimate: 2 } }));
});
const nativeFetch = globalThis.fetch;
const results = {};
try {
  server.listen(0, "127.0.0.1"); await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  globalThis.fetch = async (url, init) => {
    assert.equal(url, "/api/pricing-research");
    const result = await nativeFetch(origin + url, init);
    if (init.method === "POST" && mode === "after-headers") {
      const json = result.json.bind(result);
      result.json = () => { const body = json(); reading.resolve(); return body; };
    }
    return result;
  };
  for (const scenario of ["before-headers", "after-headers", "malformed"]) {
    mode = scenario; slots = []; effects = []; searches = [];
    received = Promise.withResolvers(); reading = Promise.withResolvers(); closed = Promise.withResolvers();
    render();
    const cleanups = effects.map(effect => effect());
    await phase("data-research-status", "available");
    control(e => e.props.name === "query").props.onChange({ target: { value: "synthetic bracket" } });
    control(e => e.type === "form").props.onSubmit({ preventDefault() {} });
    await within(received.promise, "No fixture POST");
    if (scenario === "after-headers") await within(reading.promise, "Native JSON reader never began");
    if (scenario !== "malformed") {
      control(e => e.type === "button" && children(e).some(c => c.props.children?.includes?.("Cancel search"))).props.onClick();
      await within(closed.promise, "Abort did not close held socket");
    }
    await phase("data-research-state", "failure");
    const failure = control(e => e.props["data-failure-code"]);
    const retry = control(e => e.type === "button" && e.props.children === "Try again");
    const record = { nativeJsonReadStartedBeforeCancel: scenario === "after-headers", cancelledSocketClosed: scenario !== "malformed",
      code: failure.props["data-failure-code"], http: failure.props["data-failure-http"], retryEnabled: !retry.props.disabled,
      postsBeforeManualRetry: searches.length, freshRetryId: null, retryCandidates: null };
    if (record.retryEnabled) {
      mode = "success"; retry.props.onClick(); await phase("data-research-state", "result");
      record.freshRetryId = searches[0] !== searches[1];
      record.retryCandidates = control(e => e.props["data-candidate-count"] !== undefined).props["data-candidate-count"];
    }
    record.totalPosts = searches.length;
    results[scenario] = record;
    for (const dispose of cleanups) dispose?.();
  }
} finally {
  globalThis.fetch = nativeFetch;
  const stopped = once(server, "close"); server.close(); server.closeAllConnections(); await stopped;
}
console.log(JSON.stringify({ source: historical ? base : execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim(),
  results, loopbackClosed: !server.listening }, null, 2));
for (const name of ["before-headers", "after-headers"]) {
  const item = results[name];
  assert.equal(item.code, "cancelled", name + " must remain a cancellation");
  assert.equal(item.retryEnabled, true);
  assert.equal(item.postsBeforeManualRetry, 1);
  assert.equal(item.totalPosts, 2);
  assert.equal(item.freshRetryId, true);
  assert.equal(item.retryCandidates, 1);
}
assert.equal(results.malformed.code, "invalid-response");
assert.equal(results.malformed.http, 200);
assert.equal(results.malformed.retryEnabled, false);
assert.equal(results.malformed.totalPosts, 1);
