import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = new URL("../../../", import.meta.url);
const file = "src/studio/pricing/PricingResearchPanel.tsx";
const panelUrl = new URL(file, root).href;
const old = process.argv.includes("--stock");
const previous = "d03a9f7efb254fa8673501f9ff6ea9083707a9f0";
const git = (...args) => execFileSync("git", args, { cwd: fileURLToPath(root), encoding: "utf8" });
const content = old ? git("show", previous + ":" + file) : readFileSync(new URL(panelUrl), "utf8");
const blob = old ? git("rev-parse", previous + ":" + file).trim() : git("hash-object", "--path=" + file, file).trim();

let active, nextId = 0;
globalThis.p09PanelHooks = {
  useState(initial) {
    const view = active, slot = view.cursor++;
    if (!(slot in view.slots)) view.slots[slot] = typeof initial === "function" ? initial() : initial;
    return [view.slots[slot], value => { view.slots[slot] = typeof value === "function" ? value(view.slots[slot]) : value; }];
  },
  useRef(initial) {
    const slot = active.cursor++;
    if (!(slot in active.slots)) active.slots[slot] = { current: initial };
    return active.slots[slot];
  },
  useEffect(effect) {
    const slot = active.cursor++;
    if (!(slot in active.slots)) { active.slots[slot] = true; active.effects.push(effect); }
  },
};
const hookUrl = "data:text/javascript," + encodeURIComponent("export const {useState,useRef,useEffect}=globalThis.p09PanelHooks");
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL === panelUrl) {
      if (specifier === "react") return { url: hookUrl, shortCircuit: true };
      if (specifier === "./pricingResearch.css") return { url: "data:text/javascript,export default null", shortCircuit: true };
      if (specifier === "../../lib/credentialShapes") return next(specifier + ".ts", context);
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url !== panelUrl) return next(url, context);
    const transpiled = ts.transpileModule(content, { fileName: file, compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext,
    } });
    return { format: "module", source: transpiled.outputText, shortCircuit: true };
  },
});
Object.defineProperty(globalThis, "crypto", { configurable: true, value: {
  randomUUID: () => "00000000-0000-4000-8000-" + String(++nextId).padStart(12, "0"),
} });
const { PricingResearchPanel } = await import(panelUrl);
const nextTurn = () => new Promise(resolve => setImmediate(resolve));
const now = "2026-12-04T00:00:00.000Z";
const prevent = { preventDefault() {} };
const elements = node => Array.isArray(node) ? node.flatMap(elements) : node?.props ? [node, ...elements(node.props.children)] : [];

async function fixture(available) {
  const state = { cursor: 0, slots: [], effects: [] }, calls = [];
  let gets = 0;
  globalThis.fetch = (url, options) => {
    assert.equal(url, "/api/pricing-research");
    if (options.method === "GET") {
      gets++;
      return Promise.resolve(Response.json({ provider: "Fixture", configured: true, available, message: "Fixture provider status" }));
    }
    assert.equal(options.method, "POST");
    const response = Promise.withResolvers(), request = JSON.parse(options.body);
    calls.push({ request, signal: options.signal, response, answered: false });
    return response.promise;
  };
  function render() {
    active = state;
    state.cursor = 0;
    const tree = PricingResearchPanel({ projectId: "fixture-pricing-research" });
    for (const effect of state.effects.splice(0)) effect();
    return tree;
  }
  function locate(predicate) {
    const item = elements(render()).find(predicate);
    assert.ok(item, "Expected JSX form control");
    return item;
  }
  function edit(name, value) { locate(n => n.props.name === name).props.onChange({ target: { value } }); }
  function submit() { locate(n => n.type === "form").props.onSubmit(prevent); }
  function again() { locate(n => n.type === "button" && n.props.children === "Try again").props.onClick(); }
  async function answer(call, retryable = false) {
    call.answered = true;
    call.response.resolve(Response.json({ failure: { schema: "xray.pricing-research/v1", requestId: call.request.requestId,
      code: retryable ? "upstream-error" : "disabled", retryable, message: "Synthetic provider refusal",
      startedAt: now, finishedAt: now } }, { status: retryable ? 502 : 503 }));
    await nextTurn();
    await nextTurn();
  }
  async function drain() { for (const call of calls) if (!call.answered) await answer(call); }
  render();
  await nextTurn(); await nextTurn();
  assert.equal(render().props["data-research-status"], available ? "available" : "disabled");
  assert.equal(gets, 1);
  for (const [field, value] of Object.entries({ query: "Fixture timber", country: "AU", domain: "supplier.example", location: "Brisbane", limit: "3" })) edit(field, value);
  return { calls, edit, submit, again, answer, drain, render, locate };
}

const cases = [];
function record(name, result, expected) {
  let passed = true;
  try { assert.deepEqual(result, expected); } catch { passed = false; }
  cases.push({ name, result, expected, passed });
}
{
  const view = await fixture(false);
  view.submit();
  record("completed form after a confirmed disabled status", { posts: view.calls.length }, { posts: 0 });
  await view.drain();
}
{
  const view = await fixture(true);
  view.submit();
  await view.answer(view.calls[0]);
  assert.equal(view.render().props["data-research-state"], "failure");
  view.submit();
  await view.drain();
  const afterSubmit = view.calls.length;
  view.again();
  await view.drain();
  record("unchanged non-retryable 503, direct form submit and retry handlers", { afterSubmit, afterRetry: view.calls.length },
    { afterSubmit: 1, afterRetry: 1 });
}
for (const edited of [false, true]) {
  const view = await fixture(true);
  view.submit();
  await view.answer(view.calls[0], !edited);
  if (edited) view.edit("location", "Gold Coast");
  await nextTurn();
  const beforeManual = view.calls.length;
  view.again();
  assert.ok(view.calls.length >= 2, "Expected a new user-initiated POST");
  const [first, second] = view.calls.map(call => call.request);
  record(edited ? "edited non-retryable failure" : "unchanged retryable failure",
    { beforeManual, afterManual: view.calls.length, freshId: first.requestId !== second.requestId, submittedLocation: second.location },
    { beforeManual: 1, afterManual: 2, freshId: true, submittedLocation: edited ? "Gold Coast" : "Brisbane" });
  await view.drain();
}
{
  const view = await fixture(true);
  const handler = view.locate(n => n.type === "form").props.onSubmit;
  handler(prevent);
  handler(prevent);
  record("two synchronous invocations of the same submit closure", { posts: view.calls.length, firstAborted: view.calls[0].signal.aborted },
    { posts: 1, firstAborted: false });
  await view.drain();
}
console.log(JSON.stringify({ blob, cases, passed: cases.filter(result => result.passed).length, total: cases.length }, null, 2));
if (cases.some(result => !result.passed)) process.exitCode = 1;
