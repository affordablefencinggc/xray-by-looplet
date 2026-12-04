import { test } from "node:test";
import assert from "node:assert/strict";
import { pricingResearchRequestSchema, type PricingResearchRequestInput } from "../pricing/pricingResearch.ts";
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

test("missing or unusable catalogue links do not take a result slot or count as an unrelated supplier", () => {
  const valid = hit(alpha,"last");
  const hits = [{ ...valid, url: "No link supplied" }, hit(beta,"other"), valid];
  const result = select(hits, { includeDomains: [alpha], limit: 1 });
  assert.deepEqual(result.candidates.map(row => row.url), [valid.url]);
  assert.deepEqual([result.dropped, result.outsideScope, result.duplicates], [1,1,0]);
});
