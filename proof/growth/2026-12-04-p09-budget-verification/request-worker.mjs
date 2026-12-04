import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { execFileSync } from "node:child_process";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

const root = new URL("../../../", import.meta.url);
const source = new URL("src/", root);
const stockPin = "4399189a6838e363375cdb4e791fd1b5277ec250";
const stock = process.argv[2] === "stock";
const postgres = process.argv[2] === "postgres";
const contexts = new AsyncLocalStorage();
const env = { FIRECRAWL_API_KEY: "fixture-p09-test-transport-only-12345678", XRAY_PRICING_RESEARCH_WEB_ENABLED: "true",
  XRAY_PRICING_RESEARCH_CREDIT_LIMIT: "2" };
const releases = new Map(), sqlReplies = new Map();
let sqlSequence = 0, dispatchCount = 0, networkAttempts = 0;
const sql = { query(text, params = []) {
  const id = ++sqlSequence, next = Promise.withResolvers();
  sqlReplies.set(id, next);
  process.send({ kind: "sql", id, text, params });
  return next.promise;
} };

registerHooks({
  resolve(specifier, context, next) {
    // The stock TanStack route uses Vite's extensionless relative import.
    if (specifier === "../lib/pricingResearch.server" || specifier === "../lib/pricingResearchHttp.server") return next(specifier + ".ts", context);
    return next(specifier, context);
  },
  load(url, context, next) {
    if (!stock || !url.startsWith(source.href) || !url.endsWith(".ts")) return next(url, context);
    const name = decodeURIComponent(url.slice(root.href.length));
    return { format: "module-typescript", shortCircuit: true,
      source: execFileSync("git", ["show", stockPin + ":" + name], { cwd: fileURLToPath(root), encoding: "utf8" }) };
  },
});
const { pricingResearchFailureSchema, pricingResearchResultSchema } = await import("../../../src/studio/pricing/pricingResearch.ts");
const provider = async () => {
  const { id, data } = contexts.getStore();
  dispatchCount++;
  if (data.hold) {
    const released = Promise.withResolvers();
    releases.set(id, released);
    process.send({ kind: "dispatch", id });
    await released.promise;
    releases.delete(id);
  }
  if (data.providerStatus) return new Response(null, { status: data.providerStatus });
  return Response.json({ success: true, data: { web: [] }, id: "fixture-job-" + data.id,
    ...(Object.hasOwn(data, "usage") ? { creditsUsed: data.usage } : {}) });
};
let post, store, productionSql;
Object.assign(process.env, env);
if (stock || postgres) {
  globalThis.fetch = provider;
  const { Route } = await import("../../../src/routes/api.pricing-research.ts");
  post = request => Route.options.server.handlers.POST({ request });
  if (postgres) {
    assert.equal(new URL(process.env.DATABASE_URL).hostname, "127.0.0.1");
    const { dbSource, getSql } = await import("../../../src/lib/db.ts");
    assert.equal(dbSource, "neon");
    productionSql = await getSql();
    const { createPricingResearchBudgetStore } = await import("../../../src/lib/pricingResearchBudgetStore.server.ts");
    store = createPricingResearchBudgetStore(productionSql);
  }
} else {
  globalThis.fetch = () => { networkAttempts++; throw Error("Outbound networking is disabled in this fixture"); };
  const { createPricingResearchBudgetStore } = await import("../../../src/lib/pricingResearchBudgetStore.server.ts");
  const { createPricingResearchHandlers } = await import("../../../src/lib/pricingResearchHttp.server.ts");
  store = createPricingResearchBudgetStore(sql);
  post = createPricingResearchHandlers({ env, fetcher: provider, getStore: async () => {
    if (contexts.getStore().data.storeUnavailable) throw Error("Fixture store unavailable");
    return store;
  } }).post;
}

async function handle({ kind, id, data }) {
  if (kind === "sql-result") {
    const pending = sqlReplies.get(id);
    sqlReplies.delete(id);
    if (data.error) pending.reject(Error(data.error)); else pending.resolve(data.rows);
    return;
  }
  if (kind === "release") { releases.get(id).resolve(); return; }
  if (kind === "stop") { process.disconnect(); if (postgres) process.exit(0); return; }
  if (kind === "backend") {
    const [row] = await productionSql.query("select pg_backend_pid() as pid");
    process.send({ kind: "done", id, value: row.pid });
    return;
  }
  if (kind === "settle") {
    await store.settle(data.key, data.actual);
    process.send({ kind: "done", id, value: true });
    return;
  }
  assert.ok(kind === "post" || kind === "default-route");
  const requestId = data.id;
  const url = "http://fixture.invalid/api/pricing-research";
  const input = { projectId: "p09-verification", country: "AU", limit: 5, query: "Fixture timber",
    requestId, ...data.change };
  const request = new Request(url, { method: "POST", headers: { "Content-Type": "application/json", Origin: "http://fixture.invalid" },
    body: JSON.stringify(input) });
  if (kind === "default-route") {
    assert.equal(process.env.DATABASE_URL, undefined);
    const { Route } = await import("../../../src/routes/api.pricing-research.ts");
    const registered = Route.options.server.handlers;
    const get = await registered.GET();
    const status = await get.json();
    const post = await registered.POST({ request });
    const failure = pricingResearchFailureSchema.parse((await post.json()).failure);
    assert.equal(get.headers.get("Cache-Control"), "no-store");
    assert.equal(post.headers.get("Cache-Control"), "no-store");
    assert.equal(failure.requestId, requestId);
    process.send({ kind: "done", id, value: { get: get.status, configured: status.configured, available: status.available,
      post: post.status, code: failure.code, dispatches: dispatchCount, networkAttempts } });
    return;
  }
  const before = dispatchCount;
  const response = await contexts.run({ id, data }, () => post(request));
  const body = await response.json();
  const payload = response.ok ? pricingResearchResultSchema.parse(body.result) : pricingResearchFailureSchema.parse(body.failure);
  assert.equal(payload.requestId, requestId);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  process.send({ kind: "done", id, value: { status: response.status, code: response.ok ? "ok" : payload.code,
    requestId: payload.requestId, dispatches: dispatchCount - before,
    ...(response.ok ? { actual: payload.creditsUsed, nominal: payload.nominalCreditEstimate } : {}) } });
}

process.on("message", message => handle(message).catch(error => {
  process.send({ kind: "error", id: message.id, error: error.message });
}));
process.send({ kind: "ready" });
