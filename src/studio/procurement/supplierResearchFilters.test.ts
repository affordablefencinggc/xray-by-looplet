import assert from "node:assert/strict";
import { test } from "node:test";
import { PRICING_RESEARCH_VERSION, pricingResearchResultSchema, type PricingResearchRequest, type SupplierCandidate } from "../pricing/pricingResearch.ts";
import {
  buildSupplierResearchRequest, prepareSupplierResearchResult, supplierLocationMaxLength, supplierResearchFieldsChanged,
  supplierResearchResultMatches, type SupplierResearchFields,
} from "./supplierResearchFilters.ts";

const fields: SupplierResearchFields = {
  query: "  fixture fastener  ", country: "AU", location: "  North Fixture, Zone 7  ",
  domain: "  SUPPLIER.EXAMPLE.COM  ", limit: 3,
};

function submit(input: SupplierResearchFields = fields, requestId = "test-request-1"): PricingResearchRequest {
  const built = buildSupplierResearchRequest(input, "synthetic-project", requestId);
  assert.equal(built.success, true);
  return built.data;
}

test("the submitted JSON includes the trimmed regional text, supplied country, supplier and limit", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(submit())), {
    schema: PRICING_RESEARCH_VERSION, query: "fixture fastener", country: "AU", location: "North Fixture, Zone 7",
    includeDomains: ["supplier.example.com"], limit: 3, projectId: "synthetic-project", requestId: "test-request-1",
  });
});

const supplierPage = { url: "https://catalogue.supplier.example.com/parts/A", title: "Fixture A", description: "  Synthetic entry  " };
const otherPage = { url: "https://supplier.example.com.rival.example.com/parts/B", title: "Different supplier" };

function serviceReply(request: PricingResearchRequest, candidates: SupplierCandidate[]) {
  return pricingResearchResultSchema.parse({
    requestId: request.requestId, query: request.query, country: request.country,
    ...(request.location ? { location: request.location } : {}),
    ...(request.includeDomains ? { includeDomains: request.includeDomains } : {}),
    ...(request.excludeDomains ? { excludeDomains: request.excludeDomains } : {}),
    startedAt: "2026-12-04T01:02:03.000Z", finishedAt: "2026-12-04T01:02:07.000Z",
    provider: "firecrawl", endpoint: "search", candidates, creditsUsed: 4, nominalCreditEstimate: 2,
    warning: "Synthetic provider warning", providerJobId: "fixture-job",
  });
}

test("older reply with only a similarly named competitor keeps its recorded metadata and shows zero links", () => {
  const request = submit();
  const reply = serviceReply(request, [otherPage]);
  const checked = prepareSupplierResearchResult(request, reply);
  assert.deepEqual(checked?.result.candidates, []);
  assert.equal(checked?.outsideScope, 1);
  assert.deepEqual(checked.result, { ...reply, candidates: [] });
  assert.deepEqual(reply.candidates, [otherPage]);
});

test("a mixed reply retains the legitimate supplier link without changing usage, timestamps or provider warning", () => {
  const request = submit();
  const reply = serviceReply(request, [otherPage, supplierPage]);
  const checked = prepareSupplierResearchResult(request, reply);
  assert.deepEqual(checked?.result.candidates, [supplierPage]);
  assert.equal(checked?.outsideScope, 1);
  assert.deepEqual(checked.result, { ...reply, candidates: [supplierPage] });
});

test("a bounded search counts outside links anywhere in the returned page and never fills beyond the requested limit", () => {
  const request = submit({ ...fields, limit: 1 });
  const second = { url: "https://supplier.example.com/parts/C" };
  const checked = prepareSupplierResearchResult(request, serviceReply(request, [supplierPage, otherPage, second, { url: "https://other.example.org/x" }]));
  assert.equal(checked?.outsideScope, 2);
  assert.deepEqual(checked.result.candidates, [supplierPage]);
});

test("normal scoped, empty and old unrestricted responses pass through unchanged", () => {
  const scoped = submit();
  const unrestricted = submit({ ...fields, domain: "", location: "" });
  for (const [request, reply] of [
    [scoped, serviceReply(scoped, [supplierPage])],
    [scoped, serviceReply(scoped, [])],
    [unrestricted, serviceReply(unrestricted, [otherPage, supplierPage])],
  ] as const) {
    const checked = prepareSupplierResearchResult(request, reply);
    assert.equal(checked?.outsideScope, 0);
    assert.equal(checked.result, reply);
  }
});

test("exclusion is respected and replies from before an edited retry cannot reappear", () => {
  const before = submit();
  const retry = submit({ ...fields, location: "Revised fixture" }, "test-request-2");
  assert.equal(prepareSupplierResearchResult(retry, serviceReply(before, [supplierPage])), null);
  assert.equal(prepareSupplierResearchResult(retry, { ...serviceReply(before, [supplierPage]), requestId: retry.requestId }), null);
  const excluded = { ...submit({ ...fields, domain: "" }), excludeDomains: ["supplier.example.com"] };
  const checked = prepareSupplierResearchResult(excluded, serviceReply(excluded, [supplierPage, otherPage]));
  assert.equal(checked?.outsideScope, 1);
  assert.deepEqual(checked.result.candidates, [otherPage]);
});

test("empty or whitespace-only optional filters are omitted without changing the search country", () => {
  for (const blank of ["", "  \t "]) {
    const body = submit({ ...fields, country: "NZ", domain: blank, location: blank });
    assert.equal(Object.hasOwn(body, "location"), false);
    assert.equal(Object.hasOwn(body, "includeDomains"), false);
    assert.equal(body.country, "NZ");
  }
});

test("location uses the service's 120-character boundary and keeps punctuation and interior spaces", () => {
  assert.equal(supplierLocationMaxLength, 120);
  const exact = "Zone-7 / A,  B" + "x".repeat(106);
  assert.equal(exact.length, 120);
  assert.equal(submit({ ...fields, location: exact }).location, exact);
  assert.equal(buildSupplierResearchRequest({ ...fields, location: exact + "x" }, "synthetic-project", "limit-check").success, false);
});

test("invalid supplier or empty query is rejected before a request can be sent", () => {
  for (const invalid of [{ ...fields, domain: "https://supplier.example.com/catalogue" }, { ...fields, query: "   " }]) {
    assert.equal(buildSupplierResearchRequest(invalid, "synthetic-project", "invalid-input").success, false);
  }
});

test("edits to each effective field are distinguished from the submitted search", () => {
  const submitted = submit();
  for (const edit of [{ query: "another fixture" }, { country: "NZ" }, { location: "South Fixture" }, { domain: "" }, { limit: 2 }]) {
    assert.equal(supplierResearchFieldsChanged({ ...fields, ...edit }, submitted), true, JSON.stringify(edit));
  }
  assert.equal(supplierResearchFieldsChanged({
    ...fields, query: "fixture fastener", location: "North Fixture, Zone 7", domain: "supplier.example.com",
  }, submitted), false);
  assert.equal(supplierResearchFieldsChanged({ ...fields, location: "  " }, submit({ ...fields, location: "" })), false);
});

test("a retry captures the current fields under a fresh ID and keeps the earlier attempt intact", () => {
  const first = submit();
  const retry = submit({ ...fields, country: "GB", location: " ", domain: "second.example.com", limit: 1 }, "test-request-2");
  assert.equal(first.country, "AU");
  assert.equal(first.location, "North Fixture, Zone 7");
  assert.deepEqual(first.includeDomains, ["supplier.example.com"]);
  assert.equal(retry.country, "GB");
  assert.equal(Object.hasOwn(retry, "location"), false);
  assert.deepEqual(retry.includeDomains, ["second.example.com"]);
  assert.equal(retry.limit, 1);
  assert.notEqual(retry.requestId, first.requestId);
});

test("a successful reply must echo the submitted identity and filters, including a real blank search", () => {
  const request = submit();
  assert.equal(supplierResearchResultMatches(request, { ...request }), true);
  for (const edit of [
    { requestId: "old-request" }, { query: "different product" }, { country: "NZ" }, { location: undefined },
    { location: "South Fixture" }, { includeDomains: undefined }, { includeDomains: ["other.example.com"] },
    { includeDomains: ["supplier.example.com", "other.example.com"] },
  ]) {
    assert.equal(supplierResearchResultMatches(request, { ...request, ...edit }), false, JSON.stringify(edit));
  }
  const blank = submit({ ...fields, location: "", domain: "" });
  assert.equal(supplierResearchResultMatches(blank, { query: blank.query, requestId: blank.requestId, country: "AU" }), true);
});
