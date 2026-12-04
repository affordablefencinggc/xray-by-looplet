import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { PricingResearchError } from "./pricingResearch.server.ts";
import { PricingResearchBudgetError, searchSupplierProductsWithBudget, type PricingResearchBudgetStore } from "./pricingResearchBudget.server.ts";
import { pricingResearchFailureSchema } from "../studio/pricing/pricingResearch.ts";

const env = { FIRECRAWL_API_KEY: "synthetic-budget-fixture", XRAY_PRICING_RESEARCH_WEB_ENABLED: "true" };
const search = (requestId = "budget-request", extra: Record<string, unknown> = {}) =>
  JSON.stringify({ projectId: "fixture-east", query: "fixture bracket", country: "AU", requestId, limit: 3, ...extra });
const response = (actual: number | null) => Response.json({ success: true, data: { web: [] }, ...(actual === null ? {} : { creditsUsed: actual }) });

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

/** Each accepted key immediately consumes its estimate; an unreported charge retains that hold. */
function fixture(limit: number) {
  const charges = new Map<string, number>();
  const reserves: [string, number, number][] = [], settlements: [string, number | null][] = [];
  const store: PricingResearchBudgetStore = {
    async reserve(key, estimate, cap) {
      reserves.push([key, estimate, cap]);
      if (charges.has(key)) return "duplicate";
      if ([...charges.values()].reduce((sum, value) => sum + value, 0) + estimate > cap) return "exhausted";
      charges.set(key, estimate);
      return "reserved";
    },
    async settle(key, actual) {
      assert.ok(charges.has(key));
      settlements.push([key, actual]);
      if (actual !== null) charges.set(key, actual);
    },
  };
  const calls = { budget: 0, provider: 0 };
  const getBudget = async () => { calls.budget++; return { store, limit }; };
  const fetcher = async () => { calls.provider++; return response(1); };
  return { charges, reserves, settlements, calls, store, options: { env, getBudget, fetcher } };
}

async function failure(searchResult: Promise<unknown>) {
  try { await searchResult; }
  catch (error) {
    assert.ok(error instanceof PricingResearchError);
    assert.deepEqual(pricingResearchFailureSchema.parse(error.failure), error.failure);
    assert.ok(Date.parse(error.failure.startedAt) <= Date.parse(error.failure.finishedAt));
    assert.equal(error.message.includes(env.FIRECRAWL_API_KEY), false);
    return error;
  }
  assert.fail("Expected a structured supplier search refusal");
}

function expectBudget(error: PricingResearchError, status: number, code: string) {
  assert.ok(error instanceof PricingResearchBudgetError);
  assert.equal(error.status, status);
  assert.equal(error.failure.code, code);
}

test("zero or one remaining credit prevents a two-credit dispatch", async () => {
  for (const allowance of [0, 1]) {
    const run = fixture(allowance);
    const denied = await failure(searchSupplierProductsWithBudget(search(), run.options));
    expectBudget(denied, 429, "rate-limited");
    assert.match(denied.message, /operator.*credit allowance/i);
    assert.deepEqual(run.calls, { budget: 1, provider: 0 });
    assert.deepEqual(run.reserves.map(([, estimate, limit]) => [estimate, limit]), [[2, allowance]]);
    assert.equal(run.charges.size, 0);
    assert.equal(run.settlements.length, 0);
  }
});

test("invalid, unconfigured, disabled, pre-aborted and already-running checks precede the credit store", async () => {
  const run = fixture(10);
  for (const [raw, options, code] of [
    ["{}", run.options, "invalid-request"],
    [search(), { ...run.options, env: {} }, "not-configured"],
    [search(), { ...run.options, env: { FIRECRAWL_API_KEY: "fixture" } }, "disabled"],
    [search(), { ...run.options, signal: AbortSignal.abort() }, "cancelled"],
  ] as const) {
    assert.equal((await failure(searchSupplierProductsWithBudget(raw, options))).failure.code, code);
  }
  assert.deepEqual(run.calls, { budget: 0, provider: 0 });
  const entered = deferred<void>(), release = deferred<Response>();
  const first = searchSupplierProductsWithBudget(search(), {
    ...run.options, fetcher: () => { entered.resolve(); return release.promise; },
  });
  await entered.promise;
  const busy = await failure(searchSupplierProductsWithBudget(search("another"), run.options));
  assert.equal(busy.failure.code, "busy");
  assert.equal(busy instanceof PricingResearchBudgetError, false);
  assert.equal(run.calls.budget, 1);
  assert.equal(run.calls.provider, 0);
  release.resolve(response(1));
  await first;
});

test("settlement preserves reported zero, fractional, above-estimate and unknown usage", async () => {
  for (const reported of [0, 0.25, 2, 5.5, null, -1]) {
    const run = fixture(2);
    const result = await searchSupplierProductsWithBudget(search("  normalized-id  "), {
      ...run.options, fetcher: async () => response(reported),
    });
    const key = createHash("sha256").update("normalized-id").digest("hex");
    const actual = reported === -1 ? null : reported;
    assert.deepEqual(run.reserves, [[key, 2, 2]]);
    assert.deepEqual(run.settlements, [[key, actual]]);
    assert.deepEqual([...run.charges], [[key, actual ?? 2]]);
    assert.equal(result.requestId, "normalized-id");
    assert.equal(result.creditsUsed, actual);
    assert.equal(result.nominalCreditEstimate, 2);
  }
});

test("another active request and later retries with the same normalized ID cannot dispatch twice", async () => {
  const run = fixture(8);
  const entered = deferred<void>(), release = deferred<void>();
  const finish = run.store.settle;
  run.store.settle = async (key, amount) => { entered.resolve(); await release.promise; await finish(key, amount); };
  const first = searchSupplierProductsWithBudget(search("shared-01"), run.options);
  await entered.promise;
  const retryInput = search("  shared-01  ", { query: "second fixture", projectId: "fixture-west" });
  const concurrent = await failure(searchSupplierProductsWithBudget(retryInput, run.options));
  expectBudget(concurrent, 409, "busy");
  assert.equal(concurrent.failure.retryable, false);
  release.resolve();
  await first;
  expectBudget(await failure(searchSupplierProductsWithBudget(retryInput, run.options)), 409, "busy");
  assert.equal(run.calls.provider, 1);
  assert.equal(run.charges.size, 1);
  assert.equal(run.settlements.length, 1);
  assert.equal(new Set(run.reserves.map(([key]) => key)).size, 1);
});

test("opening a credit store after cancellation consumes no reservation", async () => {
  const run = fixture(2), controller = new AbortController();
  const opened = deferred<void>(), available = deferred<void>();
  const result = failure(searchSupplierProductsWithBudget(search(), { ...run.options, signal: controller.signal,
    getBudget: async () => { opened.resolve(); await available.promise; return { store: run.store, limit: 2 }; },
  }));
  await opened.promise;
  controller.abort();
  assert.equal((await result).failure.code, "cancelled");
  available.resolve();
  await new Promise<void>(done => setImmediate(done));
  assert.equal(run.reserves.length, 0);
  assert.equal(run.calls.provider, 0);
});

for (const reason of ["cancelled", "timeout"] as const) {
  test(`reservation acknowledged after ${reason} settles known zero without a late provider call`, async () => {
    const run = fixture(2), controller = new AbortController();
    const entered = deferred<void>(), release = deferred<void>(), reconciled = deferred<void>();
    const claim = run.store.reserve, finish = run.store.settle;
    run.store.reserve = async (...args) => { const answer = await claim(...args); entered.resolve(); await release.promise; return answer; };
    run.store.settle = async (...args) => { await finish(...args); reconciled.resolve(); };
    const result = failure(searchSupplierProductsWithBudget(search(), { ...run.options, signal: controller.signal, timeoutMs: reason === "timeout" ? 30 : 2000 }));
    const timer = setTimeout(() => {}, 3000); // Keep the event loop alive for the adapter's unref'ed deadline.
    try {
      await entered.promise;
      if (reason === "cancelled") controller.abort();
      assert.equal((await result).failure.code, reason);
      assert.equal(run.calls.provider, 0);
      assert.deepEqual([...run.charges.values()], [2]);
      release.resolve();
      await reconciled.promise;
      assert.equal(run.calls.provider, 0);
      assert.deepEqual(run.settlements.map(([, actual]) => actual), [0]);
      assert.deepEqual([...run.charges.values()], [0]);
    } finally { clearTimeout(timer); }
  });
}

test("unavailable configuration or store cannot start a provider request", async () => {
  for (const mode of ["unavailable", "invalid-limit", "lost-reservation-ack"]) {
    const run = fixture(4);
    if (mode === "lost-reservation-ack") {
      const reserve = run.store.reserve;
      run.store.reserve = async (...args) => { await reserve(...args); throw Error("fixture database detail"); };
    }
    const error = await failure(searchSupplierProductsWithBudget(search(), { ...run.options, getBudget: async () => {
      if (mode === "unavailable") throw Error("fixture database detail");
      return { store: run.store, limit: mode === "invalid-limit" ? Number.NaN : 4 };
    } }));
    expectBudget(error, 503, "disabled");
    assert.equal(error.message.includes("fixture database detail"), false);
    assert.equal(run.calls.provider, 0);
    assert.equal(run.settlements.length, 0);
    assert.deepEqual([...run.charges.values()], mode === "lost-reservation-ack" ? [2] : []);
  }
});

test("upstream rejection, malformed output and transport failure retain the hold and original failure", async () => {
  const responses: [typeof fetch, string][] = [
    [async () => new Response(null, { status: 402 }), "payment-required"],
    [async () => new Response(null, { status: 429 }), "rate-limited"],
    [async () => Response.json({}), "invalid-response"],
    [async () => { throw Error("fixture transport detail"); }, "upstream-error"],
  ];
  for (const [fetcher, code] of responses) {
    const run = fixture(2);
    const error = await failure(searchSupplierProductsWithBudget(search(), { ...run.options, fetcher }));
    assert.equal(error.failure.code, code);
    assert.equal(error instanceof PricingResearchBudgetError, false);
    assert.deepEqual(run.settlements.map(([, actual]) => actual), [null]);
    assert.deepEqual([...run.charges.values()], [2]);
    expectBudget(await failure(searchSupplierProductsWithBudget(search(), run.options)), 409, "busy");
    assert.equal(run.calls.provider, 0);
  }
});

test("cancelling after dispatch retains the nominal hold despite a late provider reply", async () => {
  const run = fixture(2), controller = new AbortController();
  const entered = deferred<void>(), late = deferred<Response>();
  let sent = 0;
  const result = failure(searchSupplierProductsWithBudget(search(), { ...run.options, signal: controller.signal,
    fetcher: () => { sent++; entered.resolve(); return late.promise; },
  }));
  await entered.promise;
  controller.abort();
  assert.equal((await result).failure.code, "cancelled");
  late.resolve(response(0));
  await new Promise<void>(done => setImmediate(done));
  assert.equal(sent, 1);
  assert.deepEqual(run.settlements.map(([, actual]) => actual), [null]);
  assert.deepEqual([...run.charges.values()], [2]);
});

test("a dropped settlement does not release the nominal hold or conceal an upstream failure", async () => {
  for (const reported of [0, 1.5, 5, null, "provider-error"] as const) {
    const run = fixture(2);
    const attempts: (number | null)[] = [];
    run.store.settle = async (_, actual) => { attempts.push(actual); throw Error("fixture storage detail"); };
    let sent = 0;
    const error = await failure(searchSupplierProductsWithBudget(search(), { ...run.options, fetcher: async () => {
      sent++;
      return reported === "provider-error" ? new Response(null, { status: 402 }) : response(reported);
    } }));
    if (reported === "provider-error") {
      assert.equal(error.failure.code, "payment-required");
      assert.equal(error instanceof PricingResearchBudgetError, false);
    } else {
      expectBudget(error, 503, "disabled");
      assert.equal(error.failure.retryable, false);
      assert.ok(error.message.includes(reported === null ? "without reporting" : `reported ${reported} credits`));
    }
    assert.equal(error.message.includes("fixture storage detail"), false);
    assert.deepEqual(attempts, [reported === "provider-error" ? null : reported]);
    assert.deepEqual([...run.charges.values()], [2]);
    expectBudget(await failure(searchSupplierProductsWithBudget(search(), run.options)), 409, "busy");
    assert.equal(sent, 1);
    assert.equal(run.calls.provider, 0);
  }
});

test("a settlement with a delayed acknowledgement respects the remaining request deadline", async () => {
  const run = fixture(2), write = deferred<void>();
  let attempts = 0;
  run.store.settle = async () => { attempts++; await write.promise; };
  const timer = setTimeout(() => {}, 3000);
  try {
    const error = await failure(searchSupplierProductsWithBudget(search(), { ...run.options, timeoutMs: 40 }));
    expectBudget(error, 503, "disabled");
    assert.match(error.message, /reported 1 credit for/);
    assert.equal(attempts, 1);
    assert.deepEqual([...run.charges.values()], [2]);
    assert.equal(run.calls.provider, 1);
  } finally { write.resolve(); clearTimeout(timer); }
});

test("the real SQL balance records a billed refusal above the ceiling and refuses a fresh ID", async () => {
  const { PGlite } = await import("@electric-sql/pglite");
  const { createPricingResearchBudgetStore } = await import("./pricingResearchBudgetStore.server.ts");
  const db = new PGlite();
  try {
    await db.exec(await readFile(new URL("../../migrations/0001_pricing_research_budget.sql", import.meta.url), "utf8"));
    const store = createPricingResearchBudgetStore({ async query<T>(sql: string, params?: unknown[]): Promise<T[]> { return (await db.query<T>(sql, params)).rows; } });
    let calls = 0;
    const fetcher = async () => { calls++; return Response.json({ success: false, data: { web: [] }, creditsUsed: 7 }); };
    const error = await failure(searchSupplierProductsWithBudget(search("billed-refusal"), { env, fetcher, getBudget: async () => ({ store, limit: 2 }) }));
    assert.equal(error.failure.code, "upstream-error");
    assert.deepEqual((await db.query("select reserved_credits::text as held, actual_credits::text as actual from pricing_research_budget_requests")).rows, [{ held: "2", actual: "7" }]);
    assert.deepEqual((await db.query("select accounted_credits::text as balance from pricing_research_budget_account")).rows, [{ balance: "7" }]);
    for (const cap of [2, 4]) {
      expectBudget(await failure(searchSupplierProductsWithBudget(search("fresh-" + cap), { env, fetcher, getBudget: async () => ({ store, limit: cap }) })), 429, "rate-limited");
    }
    assert.equal(calls, 1);
  } finally { await db.close(); }
});

test("trusted complete JSON can report zero or fractional charges independently of rejected search content", async () => {
  const cases: [Response, string, number | null][] = [
    [Response.json({ success: false, creditsUsed: 0 }), "upstream-error", 0],
    [Response.json({ success: true, data: { web: [{ url: 42 }] }, creditsUsed: 7 }), "invalid-response", 7],
    [Response.json({ success: true, data: { web: [] }, warning: env.FIRECRAWL_API_KEY, creditsUsed: 0.75 }), "invalid-response", 0.75],
    [Response.json({ success: false, diagnostic: "private fixture detail", creditsUsed: 7 }, { status: 429 }), "rate-limited", 7],
    [Response.json({ success: false, creditsUsed: 0 }, { status: 402 }), "payment-required", 0],
    [Response.json({ success: false, creditsUsed: null }), "upstream-error", null],
    [Response.json({ success: false, creditsUsed: "7" }), "invalid-response", null],
    [Response.json({ success: false, billing: { creditsUsed: 7 } }), "upstream-error", null],
    [Response.json({ success: "false", creditsUsed: 7 }), "invalid-response", null],
    [Response.json({ success: false, creditsUsed: -7 }), "upstream-error", null],
    [new Response('{"success":false,"creditsUsed":1e400}'), "invalid-response", null],
  ];
  for (const [body, code, actual] of cases) {
    const run = fixture(4);
    const error = await failure(searchSupplierProductsWithBudget(search(), { ...run.options, fetcher: async () => body }));
    assert.equal(error.failure.code, code);
    assert.equal(error.failure.message.includes("private fixture detail"), false);
    assert.equal(error.failure.message.includes(env.FIRECRAWL_API_KEY), false);
    assert.deepEqual(run.settlements.map(o => o[1]), [actual]);
  }
});

test("incomplete, oversized, incorrectly framed or foreign responses cannot change a charge", async () => {
  const json = '{"success":false,"creditsUsed":7}';
  const foreign = Response.json({ success: false, creditsUsed: 7 });
  Object.defineProperty(foreign, "url", { value: "https://foreign.example.com/" });
  const redirected = Response.json({ success: false, creditsUsed: 7 });
  Object.defineProperty(redirected, "redirected", { value: true });
  const rows: [Response, string][] = [
    [new Response(json.slice(0, -1)), "invalid-response"],
    [new Response(json, { headers: { "content-length": String(json.length + 10) } }), "upstream-error"],
    [new Response(json, { headers: { "content-length": String(1024 * 1024 + 1) } }), "too-large"],
    [new Response(json + " ".repeat(1024 * 1024)), "too-large"],
    [new Response(json + " ".repeat(1024 * 1024), { status: 429 }), "rate-limited"],
    [new Response(json, { headers: { "content-type": "text/html" } }), "upstream-error"],
    [foreign, "upstream-error"], [redirected, "upstream-error"],
  ];
  for (const [body, code] of rows) {
    const run = fixture(4);
    const error = await failure(searchSupplierProductsWithBudget(search(), { ...run.options, fetcher: async () => body }));
    assert.equal(error.failure.code, code);
    assert.deepEqual(run.settlements.map(o => o[1]), [null]);
  }
});

test("a delayed billed error envelope settles within the original request deadline and keeps the refusal", async () => {
  const run = fixture(4);
  const encoded = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoded.encode('{"success":false,"creditsUsed":'));
      setTimeout(() => { controller.enqueue(encoded.encode('7}')); controller.close(); }, 80);
    },
  });
  const error = await failure(searchSupplierProductsWithBudget(search(), { ...run.options, timeoutMs: 1000,
    fetcher: async () => new Response(stream, { status: 429, headers: { "content-type": "application/json" } }) }));
  assert.equal(error.failure.code, "rate-limited");
  assert.deepEqual(run.settlements.map(o => o[1]), [7]);
  assert.deepEqual([...run.charges.values()], [7]);
});

test("schema-valid accepted search content keeps its outcome while unusual or untrusted billing framing is distinguished", async () => {
  const json = JSON.stringify({ success: true, data: { web: [{ url: "https://supplier.example.com/bracket" }] }, creditsUsed: 7 });
  const foreign = new Response(json);
  Object.defineProperty(foreign, "url", { value: "https://foreign.example.com/" });
  const rows: [Response, number | null][] = [
    [new Response(json), 7],
    [new Response(json, { headers: { "content-type": "application/vnd.fixture+json; charset=UTF-8" } }), 7],
    [new Response(json, { headers: { "content-type": "application/json", "content-encoding": "gzip", "content-length": "5" } }), 7],
    [new Response(json, { headers: { "content-type": "text/html" } }), null],
    [new Response(json, { headers: { "content-length": String(json.length + 10) } }), null],
    [new Response(json, { headers: { "content-encoding": "unknown-transfer" } }), null],
    [new Response(json, { status: 206, headers: { "content-range": `bytes 0-${json.length - 1}/${json.length + 40}` } }), null],
    [foreign, null],
  ];
  for (const [body, actual] of rows) {
    const run = fixture(4);
    const result = await searchSupplierProductsWithBudget(search(), { ...run.options, fetcher: async () => body });
    assert.deepEqual(result.candidates.map(hit => hit.url), ["https://supplier.example.com/bracket"]);
    assert.equal(result.creditsUsed, actual);
    assert.deepEqual(run.settlements.map(o => o[1]), [actual]);
  }
});

test("aborting a successful HTTP stream before EOF cannot bill a complete-looking JSON prefix", async () => {
  const run = fixture(4), controller = new AbortController(), reading = deferred<void>();
  let cancelled = 0;
  const stream = new ReadableStream<Uint8Array>({
    start(source) { source.enqueue(new TextEncoder().encode('{"success":false,"creditsUsed":7}')); },
    pull() { reading.resolve(); },
    cancel() { cancelled++; },
  });
  const result = failure(searchSupplierProductsWithBudget(search(), { ...run.options, signal: controller.signal,
    fetcher: async () => new Response(stream, { headers: { "content-type": "application/json" } }) }));
  await reading.promise;
  controller.abort();
  assert.equal((await result).failure.code, "cancelled");
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(cancelled, 1);
  assert.deepEqual(run.settlements.map(o => o[1]), [null]);
});

test("a stalled HTTP error body retains its hold at the actual request deadline and keeps its original refusal", async () => {
  let cancelled = 0;
  const run = fixture(4), parked = deferred<void>();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) { controller.enqueue(new TextEncoder().encode('{"success":false,"creditsUsed":7}')); },
    cancel() { cancelled++; return parked.promise; },
  });
  const timeout = setTimeout(() => parked.resolve(), 2000);
  try {
    const started = performance.now();
    const error = await failure(searchSupplierProductsWithBudget(search(), { ...run.options, timeoutMs: 80,
      fetcher: async () => new Response(stream, { status: 429, headers: { "content-type": "application/json" } }) }));
    assert.equal(error.failure.code, "rate-limited");
    const elapsed = performance.now() - started;
    assert.ok(elapsed >= 50 && elapsed < 1000, `Expected the 80 ms request deadline, observed ${elapsed} ms`);
    assert.equal(cancelled, 1);
    assert.deepEqual(run.settlements.map(o => o[1]), [null]);
  } finally { clearTimeout(timeout); parked.resolve(); }
});
