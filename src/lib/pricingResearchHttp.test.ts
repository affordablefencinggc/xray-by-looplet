import assert from "node:assert/strict";
import test from "node:test";
import { createPricingResearchHandlers } from "./pricingResearchHttp.server.ts";
import { pricingResearchFailureSchema } from "../studio/pricing/pricingResearch.ts";

const origin = "http://localhost";
const endpoint = `${origin}/api/pricing-research`;
const provider = {
  FIRECRAWL_API_KEY: "test-fixture-injected-only",
  XRAY_PRICING_RESEARCH_WEB_ENABLED: "true",
};
const raw = JSON.stringify({ query: "Fixture timber", country: "AU", limit: 1, projectId: "fixture-http", requestId: "fixture-http-request" });

function request(body = raw, extraHeaders: Record<string, string> = {}) {
  return new Request(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin, ...extraHeaders },
    body,
  });
}

function fixture(creditLimit = "2") {
  const calls = { store: 0, reserve: [] as number[], settle: [] as (number | null)[], provider: 0 };
  const store = {
    async reserve(_key: string, estimate: number, limit: number) {
      calls.reserve.push(limit);
      return estimate <= limit ? "reserved" as const : "exhausted" as const;
    },
    async settle(_key: string, credits: number | null) { calls.settle.push(credits); },
  };
  const handlers = createPricingResearchHandlers({
    env: { ...provider, XRAY_PRICING_RESEARCH_CREDIT_LIMIT: creditLimit },
    getStore: async () => { calls.store++; return store; },
    fetcher: async () => {
      calls.provider++;
      return Response.json({ success: true, data: { web: [] }, creditsUsed: 1 });
    },
  });
  return { calls, handlers };
}

test("P-09 status keeps the original provider gates and reports the required persistent budget configuration", async () => {
  const missing = createPricingResearchHandlers({ env: {} });
  const unconfigured = await missing.getStatus().json();
  assert.equal(unconfigured.configured, false);
  assert.equal(unconfigured.available, false);
  const disabled = createPricingResearchHandlers({ env: { FIRECRAWL_API_KEY: provider.FIRECRAWL_API_KEY } });
  assert.match((await disabled.getStatus().json()).message, /disabled by the operator/i);
  const noDatabase = createPricingResearchHandlers({ env: { ...provider, XRAY_PRICING_RESEARCH_CREDIT_LIMIT: "2" } });
  const status = await noDatabase.getStatus().json();
  assert.equal(status.configured, true);
  assert.equal(status.available, false);
  assert.match(status.message, /shared database/i);
  const rejected = await noDatabase.post(request());
  assert.equal(rejected.status, 503);
  assert.equal(pricingResearchFailureSchema.parse((await rejected.json()).failure).requestId, "fixture-http-request");
});

test("P-09 refuses missing, fractional, negative and imprecise operator limits before looking up a store", async () => {
  for (const invalid of ["", " ", "-1", "2.5", "2e2", "0x10", "9007199254740992"]) {
    const { handlers, calls } = fixture(invalid);
    const status = await handlers.getStatus().json();
    assert.equal(status.available, false, invalid);
    assert.match(status.message, /XRAY_PRICING_RESEARCH_CREDIT_LIMIT/);
    const response = await handlers.post(request());
    assert.equal(response.status, 503, invalid);
    assert.equal(pricingResearchFailureSchema.parse((await response.json()).failure).code, "disabled");
    assert.deepEqual(calls, { store: 0, reserve: [], settle: [], provider: 0 });
  }
});

test("P-09 enforces the server allowance while keeping the existing public response shape", async () => {
  for (const insufficient of ["0", "1"]) {
    const { handlers, calls } = fixture(insufficient);
    assert.equal((await handlers.getStatus().json()).available, false);
    const denied = await handlers.post(request());
    assert.equal(denied.status, 429);
    assert.equal(pricingResearchFailureSchema.parse((await denied.json()).failure).code, "rate-limited");
    assert.deepEqual(calls, { store: 1, reserve: [Number(insufficient)], settle: [], provider: 0 });
  }
  const { handlers, calls } = fixture(" 2 ");
  const status = await handlers.getStatus().json();
  assert.equal(status.available, true);
  assert.equal(calls.store, 0);
  const ok = await handlers.post(request());
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("cache-control"), "no-store");
  const text = await ok.text();
  assert.ok(!text.includes(provider.FIRECRAWL_API_KEY));
  const { result } = JSON.parse(text);
  assert.deepEqual([result.nominalCreditEstimate, result.creditsUsed], [2, 1]);
  assert.deepEqual(calls, { store: 1, reserve: [2], settle: [1], provider: 1 });
});

test("P-09 rejects ordinary transport and request-shape failures before budget or provider work", async () => {
  const { handlers, calls } = fixture();
  const cases: Array<[Request, number]> = [
    [request(raw, { Origin: "https://cross-site.example" }), 403],
    [request(raw, { "Content-Type": "text/plain" }), 415],
    [request("x".repeat(65537)), 413],
    [request("{"), 400],
    [request(JSON.stringify({ ...JSON.parse(raw), remainingCredits: 999 })), 400],
  ];
  for (const [input, expected] of cases) {
    const response = await handlers.post(input);
    assert.equal(response.status, expected);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(pricingResearchFailureSchema.parse((await response.json()).failure).code, expected === 413 ? "too-large" : "invalid-request");
  }
  assert.deepEqual(calls, { store: 0, reserve: [], settle: [], provider: 0 });
});

test("P-09 preserves the supplier and location filters across the budgeted provider handoff", async () => {
  const reserved: string[] = [];
  let dispatched = 0;
  const handlers = createPricingResearchHandlers({
    env: { ...provider, XRAY_PRICING_RESEARCH_CREDIT_LIMIT: "2" },
    getStore: async () => ({
      async reserve(key, estimate, limit) {
        assert.match(key, /^[0-9a-f]{64}$/);
        assert.deepEqual([estimate, limit], [2, 2]);
        reserved.push(key);
        return "reserved";
      },
      async settle(key, actual) { assert.deepEqual([key, actual], [reserved[0], 0]); },
    }),
    fetcher: async (_endpoint, init) => {
      dispatched++;
      const payload = JSON.parse(String(init?.body));
      assert.deepEqual([payload.location, payload.includeDomains, payload.limit], ["Brisbane", ["supplier.example"], 1]);
      return Response.json({ success: true, creditsUsed: 0, data: { web: [{ url: "https://supplier.example/timber" }] } });
    },
  });
  const body = { ...JSON.parse(raw), location: "Brisbane", includeDomains: ["supplier.example"] };
  const response = await handlers.post(request(JSON.stringify(body)));
  assert.equal(response.status, 200);
  const { result } = await response.json();
  assert.deepEqual([result.requestId, result.location, result.includeDomains, result.creditsUsed],
    ["fixture-http-request", "Brisbane", ["supplier.example"], 0]);
  assert.deepEqual(result.candidates, [{ url: "https://supplier.example/timber" }]);
  assert.equal(dispatched, 1);
});

test("P-09 rejects cross-tenant requests before reserving credits in the real SQL ledger or calling the supplier", async () => {
  const { readFile } = await import("node:fs/promises");
  const { PGlite } = await import("@electric-sql/pglite");
  const { createPricingResearchBudgetStore } = await import("./pricingResearchBudgetStore.server.ts");
  const db = new PGlite();
  try {
    await db.exec(await readFile(new URL("../../migrations/0001_pricing_research_budget.sql", import.meta.url), "utf8"));
    const store = createPricingResearchBudgetStore({
      async query<T>(sql: string, params?: unknown[]): Promise<T[]> { return (await db.query<T>(sql, params)).rows; },
    });
    const owners = new Map<string, string>([["tenant-a-project", "tenant-a"]]);
    let storeOpens = 0, providerCalls = 0;
    const handlers = createPricingResearchHandlers({
      env: { ...provider, XRAY_PRICING_RESEARCH_CREDIT_LIMIT: "2" },
      getStore: async () => { storeOpens++; return store; },
      authorize: ({ request: incoming, projectId }) => {
        const caller = incoming.headers.get("x-test-tenant");
        if (!caller) return "unauthenticated";
        return owners.get(projectId) === caller ? "allowed" : "forbidden";
      },
      fetcher: async () => {
        providerCalls++;
        return Response.json({ success: true, creditsUsed: 1, data: { web: [{ url: "https://supplier.example/post" }] } });
      },
    });
    const body = JSON.stringify({ query: "Fixture post", country: "AU", limit: 1, projectId: "tenant-a-project", requestId: "shared-tenant-req-1" });

    // Cross-tenant attempt by tenant-b against tenant-a's project
    const crossTenant = await handlers.post(request(body, { "x-test-tenant": "tenant-b" }));
    assert.equal(crossTenant.status, 403);
    assert.equal(crossTenant.headers.get("cache-control"), "no-store");
    const crossFailure = pricingResearchFailureSchema.parse((await crossTenant.json()).failure);
    assert.deepEqual([crossFailure.code, crossFailure.retryable, crossFailure.requestId], ["unauthorized", false, "shared-tenant-req-1"]);
    assert.equal(storeOpens, 0);
    assert.equal(providerCalls, 0);
    assert.deepEqual((await db.query("select * from pricing_research_budget_requests")).rows, []);
    assert.deepEqual((await db.query("select provider, accounted_credits::text as accounted_credits from pricing_research_budget_account")).rows, [{ provider: "firecrawl", accounted_credits: "0" }]);

    // Unauthenticated attempt
    const unauth = await handlers.post(request(body));
    assert.equal(unauth.status, 401);
    const unauthFailure = pricingResearchFailureSchema.parse((await unauth.json()).failure);
    assert.deepEqual([unauthFailure.code, unauthFailure.retryable, unauthFailure.requestId], ["unauthorized", false, "shared-tenant-req-1"]);
    assert.equal(storeOpens, 0);
    assert.equal(providerCalls, 0);
    assert.deepEqual((await db.query("select * from pricing_research_budget_requests")).rows, []);

    // Authorized owner request using the same requestId succeeds cleanly (not poisoned by the rejected cross-tenant attempt)
    const authorized = await handlers.post(request(body, { "x-test-tenant": "tenant-a" }));
    assert.equal(authorized.status, 200);
    assert.equal(storeOpens, 1);
    assert.equal(providerCalls, 1);
    assert.deepEqual((await db.query("select reserved_credits::text as held, actual_credits::text as actual from pricing_research_budget_requests")).rows, [{ held: "2", actual: "1" }]);
    assert.deepEqual((await db.query("select accounted_credits::text as balance from pricing_research_budget_account")).rows, [{ balance: "1" }]);
  } finally {
    await db.close();
  }
});

test("P-09 fails closed when project authorization errors or auth is enabled without an authorizer", async () => {
  const calls = { store: 0, provider: 0 };
  const failingAuth = createPricingResearchHandlers({
    env: { ...provider, XRAY_PRICING_RESEARCH_CREDIT_LIMIT: "2" },
    getStore: async () => { calls.store++; throw new Error("store must not be opened"); },
    authorize: async () => { throw new Error("internal-auth-db-detail"); },
    fetcher: async () => { calls.provider++; throw new Error("provider must not be called"); },
  });
  const outage = await failingAuth.post(request());
  assert.equal(outage.status, 503);
  const outageFailure = pricingResearchFailureSchema.parse((await outage.json()).failure);
  assert.deepEqual([outageFailure.code, outageFailure.retryable], ["disabled", true]);
  assert.equal(outageFailure.message.includes("internal-auth-db-detail"), false);

  const authEnabledNoHook = createPricingResearchHandlers({
    env: { ...provider, VITE_AUTH_ENABLED: "true", XRAY_PRICING_RESEARCH_CREDIT_LIMIT: "2" },
    getStore: async () => { calls.store++; throw new Error("store must not be opened"); },
    fetcher: async () => { calls.provider++; throw new Error("provider must not be called"); },
  });
  const denied = await authEnabledNoHook.post(request());
  assert.equal(denied.status, 403);
  const deniedFailure = pricingResearchFailureSchema.parse((await denied.json()).failure);
  assert.deepEqual([deniedFailure.code, deniedFailure.retryable], ["unauthorized", false]);
  assert.deepEqual(calls, { store: 0, provider: 0 });
});
