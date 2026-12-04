import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";

// Pass a clean product checkout to exercise its service and UI result contract.
const root = resolve(process.argv[2] ?? ".");
const git = (...args) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8" }).trim();
assert.equal(git("status", "--porcelain", "--", "src"), "", "Product source must be clean");
const load = (path) => import(pathToFileURL(resolve(root, path)).href);
const { searchSupplierProducts } = await load("src/lib/pricingResearch.server.ts");
const { pricingResearchResultSchema, summarisePricingResearch } = await load("src/studio/pricing/pricingResearch.ts");
const fakeEnv = { FIRECRAWL_API_KEY: "offline-catalogue-fixture-only", XRAY_PRICING_RESEARCH_WEB_ENABLED: "true" };
const north = "north-supply.example";
const south = "south-supply.example";
const catalogue = (host, item) => ({ url: `https://${host}/catalogue/${item}`, title: `Catalogue item ${item}` });
const northItem = catalogue(north, "bracket-42");
const southItem = catalogue(south, "bracket-22");
const tradeNorth = catalogue(`trade.${north}`, "bracket-19");
const tradeSouth = catalogue(`trade.${south}`, "bracket-36");
const base = { query: "galvanised angle brackets", country: "NZ", location: "Wellington", limit: 5, projectId: "fixture-procurement" };

let liveAttempts = 0;
globalThis.fetch = async () => {
  liveAttempts++;
  throw new Error("This proof has no live transport");
};
let passed = 0;
let failed = 0;
let fixtureCalls = 0;
console.log(JSON.stringify({ source: git("rev-parse", "HEAD"), sourceTree: git("rev-parse", "HEAD:src"), node: process.version }));

async function scenario(name, run) {
  try {
    await run();
    passed++;
    console.log(`PASS ${name}`);
  } catch (error) {
    failed++;
    console.log(`FAIL ${name}: ${error.message}`);
  }
}

async function search(id, changes, web, inspect = () => {}) {
  const request = { ...base, ...changes, requestId: id };
  const bodies = [];
  const started = Date.now();
  const result = await searchSupplierProducts(JSON.stringify(request), {
    env: fakeEnv,
    fetcher: async (_url, init) => {
      fixtureCalls++;
      bodies.push(JSON.parse(init.body));
      // Keep the recorded finish distinguishable from the start using the real clock.
      await delay(8);
      return Response.json({ success: true, data: { web } });
    },
  });
  const finished = Date.now();
  assert.equal(bodies.length, 1, "One in-memory provider reply per valid request");
  const [body] = bodies;
  const domains = (list) => list?.map((domain) => domain.trim().toLowerCase());
  const country = request.country.trim().toUpperCase();
  const location = request.location?.trim();
  assert.equal(body.query, request.query);
  assert.equal(body.limit, request.limit);
  assert.equal(body.country, country);
  assert.equal(body.location, location);
  assert.deepEqual(body.includeDomains, domains(request.includeDomains));
  assert.deepEqual(body.excludeDomains, domains(request.excludeDomains));
  // The client decodes the JSON again before deriving the visible result summary.
  const decoded = pricingResearchResultSchema.parse(JSON.parse(JSON.stringify(result)));
  const summary = summarisePricingResearch(decoded);
  assert.equal(decoded.requestId, request.requestId);
  assert.equal(decoded.query, request.query);
  assert.equal(decoded.country, country);
  assert.equal(decoded.location, location);
  assert.deepEqual(decoded.includeDomains, domains(request.includeDomains));
  assert.ok(started <= Date.parse(decoded.startedAt));
  assert.ok(Date.parse(decoded.startedAt) < Date.parse(decoded.finishedAt));
  assert.ok(Date.parse(decoded.finishedAt) <= finished);
  assert.equal(summary.timestamp, decoded.finishedAt);
  assert.equal(summary.count, decoded.candidates.length);
  assert.ok(summary.headline.startsWith(`${summary.count} source link`));
  assert.equal(summary.query, request.query);
  assert.equal(summary.country, country);
  assert.equal(summary.location, location ?? null);
  for (const text of [request.query, country, location, decoded.finishedAt].filter(Boolean)) {
    assert.ok(summary.headline.includes(text), `Visible headline must contain ${text}`);
  }
  if (request.includeDomains?.length) {
    assert.equal(summary.supplier, domains(request.includeDomains).join(", "));
    for (const domain of domains(request.includeDomains)) assert.ok(summary.headline.includes(domain));
  }
  console.log(JSON.stringify({
    request: id, country, location: location ?? null, included: body.includeDomains ?? [], excluded: body.excludeDomains ?? [],
    limit: body.limit, returned: web.map((item) => new URL(item.url).hostname), kept: decoded.candidates.map((item) => new URL(item.url).hostname),
    count: summary.count, supplier: summary.supplier, startedAt: decoded.startedAt, finishedAt: decoded.finishedAt, summary: summary.headline,
  }));
  inspect(decoded, summary);
  return decoded.candidates.map((item) => item.url);
}

await scenario("include only one of two ordinary catalogue hosts", async () => {
  const kept = await search("include", { country: " nz ", location: " Wellington ", includeDomains: [` ${north.toUpperCase()} `] }, [southItem, northItem]);
  assert.deepEqual(kept, [northItem.url]);
});
await scenario("apply a supplier restriction before truncating to the requested count", async () => {
  const kept = await search("before-limit", { includeDomains: [north], limit: 1 }, [southItem, tradeNorth]);
  assert.deepEqual(kept, [tradeNorth.url]);
});
await scenario("exclude a supplier and its trade subdomain", async () => {
  const kept = await search("exclude", { excludeDomains: [south] }, [southItem, tradeSouth, tradeNorth, northItem]);
  assert.deepEqual(kept, [tradeNorth.url, northItem.url]);
});
await scenario("name the excluded supplier in the completed request summary", async () => {
  await search("exclude-summary", { excludeDomains: [south] }, [northItem], (decoded, summary) => {
    assert.equal(summary.supplier, `excluding ${south}`);
    assert.ok(summary.headline.includes(`excluding ${south}`));
    assert.deepEqual(decoded.excludeDomains, [south]);
  });
});
await scenario("keep completed search details when no catalogue matches the supplier", async () => {
  const kept = await search("empty", { includeDomains: [north] }, [southItem, tradeSouth]);
  assert.deepEqual(kept, []);
});
await scenario("two different requested regions can return the same two catalogue pages", async () => {
  const pages = [southItem, northItem];
  const first = await search("nz", {}, pages);
  const second = await search("au", { country: "AU", location: "Hobart" }, pages);
  assert.deepEqual(first, pages.map((item) => item.url));
  assert.deepEqual(second, first);
});
await scenario("accept an omitted location on an unrestricted search", async () => {
  assert.deepEqual(await search("no-location", { location: undefined }, [northItem]), [northItem.url]);
});
await scenario("read an older completed result with no supplier restriction", async () => {
  const oldResult = pricingResearchResultSchema.parse({
    schema: "xray.pricing-research/v1", requestId: "older-unrestricted", query: "shelf bracket",
    country: "NZ", startedAt: "2026-09-08T00:00:00.000Z", finishedAt: "2026-09-08T00:00:03.000Z",
    provider: "firecrawl", endpoint: "search", candidates: [northItem], creditsUsed: null, nominalCreditEstimate: 2,
  });
  const summary = summarisePricingResearch(oldResult);
  assert.equal(summary.supplier, null);
  assert.equal(summary.location, null);
  assert.equal(summary.count, 1);
  assert.equal(summary.timestamp, oldResult.finishedAt);
});
await scenario("reject an ordinary supplier display name entered in the hostname field", async () => {
  const before = fixtureCalls;
  await assert.rejects(search("bad-name", { includeDomains: ["North Trade Supply"] }, []), (error) => error.failure?.code === "invalid-request");
  assert.equal(fixtureCalls, before);
});
await scenario("reject a request that combines include and exclude modes", async () => {
  const before = fixtureCalls;
  await assert.rejects(search("both", { includeDomains: [north], excludeDomains: [south] }, []), (error) => error.failure?.code === "invalid-request");
  assert.equal(fixtureCalls, before);
});
assert.equal(liveAttempts, 0);
console.log(JSON.stringify({ passed, failed, fixtureCalls, liveAttempts }));
process.exitCode = failed ? 1 : 0;
