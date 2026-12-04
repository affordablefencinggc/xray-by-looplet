import { test } from "node:test";
import assert from "node:assert/strict";
import { searchSupplierProducts } from "../../lib/pricingResearch.server.ts";
import { pricingResearchRequestSchema, summarisePricingResearch, type PricingResearchRequestInput } from "../pricing/pricingResearch.ts";
import { selectSupplierCandidates } from "./supplierCandidateScope.ts";

const alpha = "supplier-a.example";
const beta = "supplier-b.example";
const base = { query: "synthetic construction panels", country: "AU", location: "Brisbane", projectId: "p02-synthetic", requestId: "fixture-catalogues", limit: 3 };
const hit = (host: string, path: string) => ({ url: "https://" + host + "/" + path, title: "  Sample product  ", description: "  Catalogue fixture  " });

function select(hits: ReturnType<typeof hit>[], filters: Partial<PricingResearchRequestInput>) {
  return selectSupplierCandidates(hits, pricingResearchRequestSchema.parse({ ...base, ...filters }));
}

test("selected supplier branches use exact hostname labels, or descendants of the explicitly selected branch", () => {
  const hits = [hit(alpha,"root"), hit("shop." + alpha,"shop"), hit("north.shop." + alpha,"north"), hit("outside-supplier-a.example","other"), hit(beta,"other")];
  const result = select(hits, { includeDomains: ["  SHOP.SUPPLIER-A.EXAMPLE  "] });
  assert.deepEqual(result.candidates.map(row => row.url), [hits[1].url,hits[2].url]);
  assert.equal(result.outsideScope,3);
  assert.equal(result.dropped,0);
});

test("multiple included suppliers retain provider order and excluded branches leave other suppliers available", () => {
  const hits = [hit("regional." + beta,"first"), hit("unrelated.example","other"), hit(alpha,"second"), hit("branch." + alpha,"third")];
  assert.deepEqual(select(hits,{ includeDomains: [alpha,beta] }).candidates.map(row => row.url), [hits[0].url,hits[2].url,hits[3].url]);
  const result = select(hits,{ excludeDomains: [alpha,"regional." + beta] });
  assert.deepEqual(result.candidates.map(row => row.url), [hits[1].url]);
  assert.equal(result.outsideScope,3);
});

test("a scoped search deduplicates equivalent HTTPS catalogue URLs but preserves path, query and fragment variants", () => {
  const first = "https://SUPPLIER-A.EXAMPLE:443/panel?colour=red";
  const urls = [first, "https://supplier-a.example/panel?colour=red", "https://supplier-a.example/panel?colour=blue",
    "https://supplier-a.example/panel?colour=blue#long", "https://supplier-a.example/Panel?colour=blue"];
  const result = selectSupplierCandidates(urls.map(url => ({ url })), pricingResearchRequestSchema.parse({ ...base, limit: 5, includeDomains:[alpha] }));
  assert.deepEqual(result.candidates.map(row => row.url), [first, ...urls.slice(2)]);
  assert.equal(result.duplicates,1);
});

test("an unfiltered query retains original URL text, exact-string duplicate counting, first title and limits", () => {
  const rows = [hit(alpha,"panel"),hit(alpha.toUpperCase(),"panel"),hit(alpha,"panel"),hit(beta,"other")];
  const result = select(rows,{includeDomains:[],excludeDomains:[]});
  assert.deepEqual(result.candidates.map(row => row.url),[rows[0].url,rows[1].url,rows[3].url]);
  assert.equal(result.candidates[0].title,"Sample product");
  assert.equal(result.candidates[0].description,"Catalogue fixture");
  assert.deepEqual([result.outsideScope,result.dropped,result.duplicates],[0,0,1]);
});

async function search(hits: ReturnType<typeof hit>[], selections: Partial<PricingResearchRequestInput>) {
  const requests: Record<string,unknown>[] = [];
  const result = await searchSupplierProducts(JSON.stringify({...base,...selections}),{
    env:{XRAY_PRICING_RESEARCH_WEB_ENABLED:"true",FIRECRAWL_API_KEY:"synthetic-catalogue-fixture"},
    fetcher: async (_url, init) => {
      requests.push(JSON.parse(String(init?.body)));
      return Response.json({success:true,data:{web:hits},creditsUsed:2});
    },
  });
  assert.equal(requests.length,1);
  return {result, sent: requests[0], summary: summarisePricingResearch(result)};
}

test("normal search filters the supplied page before its limit, with truthful selected filters and timestamp", async () => {
  const hits = [hit(beta,"unrelated-1"),hit("other.example","unrelated-2"),hit(alpha,"one"),
    hit("SUPPLIER-A.EXAMPLE:443","one"),hit("shop." + alpha,"two"),hit(alpha,"three")];
  const {result, sent, summary} = await search(hits,{includeDomains:[" SUPPLIER-A.EXAMPLE "],limit:2});
  assert.deepEqual(result.candidates.map(row=>row.url),[hits[2].url,hits[4].url]);
  assert.deepEqual([sent.country,sent.location,sent.includeDomains,sent.limit],["AU","Brisbane",[alpha],2]);
  assert.deepEqual([summary.country,summary.location,summary.supplier,summary.timestamp],["AU","Brisbane",alpha,result.finishedAt]);
  assert.ok(Date.parse(result.finishedAt)>=Date.parse(result.startedAt));
  assert.match(result.warning ?? "",/2 .*supplier/i);
  assert.match(result.warning ?? "",/1 duplicate/i);
  assert.equal(result.creditsUsed,2);
});

test("normal excluded-only search returns fewer results from its one reply without inventing a second page", async () => {
  const hits=[hit(alpha,"one"),hit("regional." + alpha,"two"),hit(beta,"three")];
  const {result,sent} = await search(hits,{excludeDomains:[alpha],limit:3});
  assert.deepEqual(result.candidates.map(row=>row.url),[hits[2].url]);
  assert.deepEqual(sent.excludeDomains,[alpha]);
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
