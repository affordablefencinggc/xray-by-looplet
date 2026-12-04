import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { searchSupplierProducts } from "../../../src/lib/pricingResearch.server.ts";
import { summarisePricingResearch } from "../../../src/studio/pricing/pricingResearch.ts";

const alpha = "supplier-a.example";
const beta = "supplier-b.example";
const base = { query: "synthetic construction panels", country: "AU", location: "Brisbane", projectId: "p02-synthetic", requestId: "fixture-catalogues", limit: 3 };
const hit = (host, path) => ({url: "https://" + host + "/" + path, title: "Synthetic catalogue entry"});

async function search(hits, selections) {
  const requests = [];
  const result = await searchSupplierProducts(JSON.stringify({...base,...selections}),{
    env:{XRAY_PRICING_RESEARCH_WEB_ENABLED:"true",FIRECRAWL_API_KEY:"fc-unit-test-credential-not-live-0123456789"},
    fetcher: async (_url, init) => {
      requests.push(JSON.parse(String(init?.body)));
      return Response.json({success:true,data:{web:hits},creditsUsed:2});
    },
  });
  assert.equal(requests.length,1);
  return {result, sent: requests[0], summary: summarisePricingResearch(result)};
}

test("normal search filters the supplied page before its limit, with truthful selected filters and timestamp", async () => {
  const fixture = JSON.parse(readFileSync(new URL("./catalogues.json", import.meta.url), "utf8"));
  const {result, sent, summary} = await search(fixture.provider.data.web, fixture.request);
  assert.deepEqual(result.candidates.map(row=>row.url),fixture.expected.include);
  assert.deepEqual([sent.country,sent.location,sent.includeDomains,sent.limit],["AU","Brisbane",[alpha],2]);
  assert.deepEqual([summary.country,summary.location,summary.supplier,summary.timestamp],["AU","Brisbane",alpha,result.finishedAt]);
  assert.ok(Date.parse(result.finishedAt)>=Date.parse(result.startedAt));
  assert.match(result.warning ?? "",/2 .*supplier/i);
  assert.match(result.warning ?? "",/1 duplicate/i);
  assert.equal(result.creditsUsed,2);
});

test("normal excluded-only search returns fewer results from its one reply without inventing a second page", async () => {
  const hits=[hit(alpha,"one"),hit("regional." + alpha,"two"),hit(beta,"three")];
  const {result,sent,summary} = await search(hits,{excludeDomains:[alpha],limit:3});
  assert.deepEqual(result.candidates.map(row=>row.url),[hits[2].url]);
  assert.deepEqual(sent.excludeDomains,[alpha]);
  assert.deepEqual(result.excludeDomains,[alpha]);
  assert.equal(summary.supplier,"excluding " + alpha);
  assert.equal(summary.timestamp,result.finishedAt);
  assert.equal(sent.limit,3);
  assert.match(result.warning ?? "",/2 .*supplier/i);
});

test("normal search with no supplier match returns an empty candidate result under the selected supplier", async () => {
  const {result,summary} = await search([hit(beta,"only")],{includeDomains:[alpha]});
  assert.deepEqual(result.candidates,[]);
  assert.equal(summary.supplier,alpha);
  assert.equal(summary.count,0);
  assert.equal(summary.timestamp,result.finishedAt);
});
