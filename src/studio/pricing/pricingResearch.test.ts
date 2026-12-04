import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PRICING_RESEARCH_VERSION,
  estimateSearchCredits,
  isPublicHttpsUrl,
  publicHttpsUrlIssue,
  pricingResearchFailureSchema,
  pricingResearchRequestSchema,
  pricingResearchResultSchema,
  summarisePricingResearch,
  supplierCandidateSchema,
} from "./pricingResearch.ts";
import { applyReviewedResearchRate, createResearchRateDraft } from "./pricingResearchReview.ts";
import { emptyPriceBookLibrary, pricedWorksheetTotals, resolvePricedLine } from "./priceBooks.ts";

const base = { query: "90x45 MGP10 treated pine", projectId: "QA", requestId: "req-1" };

test("request schema applies defaults, trims and bounds every field", () => {
  const parsed = pricingResearchRequestSchema.parse({ ...base, query: "  90x45 MGP10  " });
  assert.equal(parsed.schema, PRICING_RESEARCH_VERSION);
  assert.equal(parsed.query, "90x45 MGP10");
  assert.equal(parsed.country, "AU");
  assert.equal(parsed.limit, 5);
  assert.equal(parsed.location, undefined);
  assert.equal(pricingResearchRequestSchema.parse({ ...base, country: "nz" }).country, "NZ");
  assert.equal(pricingResearchRequestSchema.parse({ ...base, includeDomains: [" WWW.Bunnings.com.au "] }).includeDomains?.[0], "www.bunnings.com.au");
  assert.throws(() => pricingResearchRequestSchema.parse({ ...base, query: "   " }));
  assert.throws(() => pricingResearchRequestSchema.parse({ ...base, query: "x".repeat(201) }));
  assert.throws(() => pricingResearchRequestSchema.parse({ ...base, country: "AUS" }));
  assert.throws(() => pricingResearchRequestSchema.parse({ ...base, location: "x".repeat(121) }));
  assert.throws(() => pricingResearchRequestSchema.parse({ ...base, limit: 0 }));
  assert.throws(() => pricingResearchRequestSchema.parse({ ...base, limit: 6 }));
  assert.throws(() => pricingResearchRequestSchema.parse({ ...base, limit: 2.5 }));
  assert.throws(() => pricingResearchRequestSchema.parse({ ...base, includeDomains: ["a.com", "b.com", "c.com", "d.com"] }));
  assert.throws(() => pricingResearchRequestSchema.parse({ ...base, includeDomains: ["localhost"] }));
  assert.throws(() => pricingResearchRequestSchema.parse({ ...base, includeDomains: ["10.0.0.1"] }));
  assert.throws(() => pricingResearchRequestSchema.parse({ ...base, projectId: "" }));
  assert.throws(() => pricingResearchRequestSchema.parse({ ...base, requestId: "" }));
  assert.throws(() => pricingResearchRequestSchema.parse({ ...base, headers: { "X-Evil": "1" } }), /unrecognized|Unrecognized/i);
});

test("include and exclude domain filters are mutually exclusive", () => {
  assert.doesNotThrow(() => pricingResearchRequestSchema.parse({ ...base, includeDomains: ["www.bunnings.com.au"] }));
  assert.doesNotThrow(() => pricingResearchRequestSchema.parse({ ...base, excludeDomains: ["www.example.com"] }));
  assert.doesNotThrow(() => pricingResearchRequestSchema.parse({ ...base, includeDomains: [], excludeDomains: ["www.example.com"] }));
  assert.throws(
    () => pricingResearchRequestSchema.parse({ ...base, includeDomains: ["www.bunnings.com.au"], excludeDomains: ["www.example.com"] }),
    /cannot be combined/,
  );
});

test("public HTTPS validator rejects unsafe hosts, schemes, credentials and ports", () => {
  assert.equal(isPublicHttpsUrl("https://www.bunnings.com.au/product"), true);
  assert.equal(isPublicHttpsUrl("https://www.bunnings.com.au:443/product?x=1#frag"), true);
  for (const [url, reason] of [
    ["http://www.bunnings.com.au/product", /https/],
    ["https://user:pw@www.bunnings.com.au/product", /credentials/],
    ["https://user@www.bunnings.com.au/product", /credentials/],
    ["https://127.0.0.1/product", /loopback/],
    ["https://10.0.0.1/product", /private/],
    ["https://172.20.1.1/product", /private/],
    ["https://192.168.1.1/product", /private/],
    ["https://169.254.1.1/product", /link-local/],
    ["https://[::1]/product", /loopback/],
    ["https://[fe80::1]/product", /link-local/],
    ["https://[fd00::1]/product", /private/],
    ["https://[::ffff:10.0.0.1]/product", /private/],
    ["https://[2001:db8::1]/product", /IP-literal/],
    ["https://8.8.8.8/product", /IP-literal/],
    ["https://localhost/product", /hostname/],
    ["https://intranet/product", /hostname/],
    ["https://box.localhost/product", /hostname/],
    ["https://host:8443/product", /port/],
    ["https://www.bunnings.com.au:8443/product", /port/],
    ["ftp://www.bunnings.com.au/product", /https/],
    ["javascript:alert(1)", /https/],
    ["not a url", /valid URL/],
  ] as const) {
    const issue = publicHttpsUrlIssue(url);
    assert.notEqual(issue, null, url);
    assert.match(issue ?? "", reason, url);
    assert.equal(isPublicHttpsUrl(url), false, url);
  }
  assert.doesNotThrow(() => supplierCandidateSchema.parse({ url: "https://www.bunnings.com.au/product", title: "t", description: "d" }));
  assert.throws(() => supplierCandidateSchema.parse({ url: "http://www.bunnings.com.au/product" }));
  assert.throws(() => supplierCandidateSchema.parse({ url: "https://www.bunnings.com.au/product", title: "t".repeat(301) }));
  assert.throws(() => supplierCandidateSchema.parse({ url: "https://www.bunnings.com.au/product", description: "d".repeat(1001) }));
});

test("credit estimate is two per started ten results and refuses nonsense limits", () => {
  for (const limit of [1, 2, 3, 4, 5]) assert.equal(estimateSearchCredits(limit), 2);
  assert.equal(estimateSearchCredits(10), 2);
  assert.equal(estimateSearchCredits(11), 4);
  assert.throws(() => estimateSearchCredits(0), RangeError);
  assert.throws(() => estimateSearchCredits(1.5), RangeError);
  assert.throws(() => estimateSearchCredits(101), RangeError);
});

test("result and failure schemas bound candidates and enumerate failure codes", () => {
  const timestamps = { startedAt: "2026-09-08T01:02:03.000Z", finishedAt: "2026-09-08T01:02:05.000Z" };
  const candidate = { url: "https://www.bunnings.com.au/product" };
  const result = pricingResearchResultSchema.parse({
    requestId: "req-1", query: "pine", country: "AU", provider: "firecrawl", endpoint: "search",
    candidates: [candidate], creditsUsed: null, nominalCreditEstimate: 2, ...timestamps,
  });
  assert.equal(result.schema, PRICING_RESEARCH_VERSION);
  assert.equal(result.creditsUsed, null);
  assert.throws(() => pricingResearchResultSchema.parse({ ...result, candidates: Array(6).fill(candidate) }));
  assert.throws(() => pricingResearchResultSchema.parse({ ...result, provider: "other" }));
  assert.throws(() => pricingResearchResultSchema.parse({ ...result, startedAt: "yesterday" }));
  const failure = pricingResearchFailureSchema.parse({ requestId: "req-1", code: "rate-limited", message: "Slow down.", retryable: true, ...timestamps });
  assert.equal(failure.code, "rate-limited");
  assert.throws(() => pricingResearchFailureSchema.parse({ ...failure, code: "mystery" }));
  assert.throws(() => pricingResearchFailureSchema.parse({ ...failure, message: "" }));
});

test("display summary reports query, country, timestamp, count and reported credits", () => {
  const timestamps = { startedAt: "2026-09-08T01:02:03.000Z", finishedAt: "2026-09-08T01:02:05.000Z" };
  const result = pricingResearchResultSchema.parse({
    requestId: "req-1", query: "pine", country: "NZ", location: "Auckland", provider: "firecrawl", endpoint: "search",
    candidates: [{ url: "https://www.bunnings.co.nz/a" }, { url: "https://www.bunnings.co.nz/b" }],
    creditsUsed: null, nominalCreditEstimate: 2, ...timestamps,
  });
  const summary = summarisePricingResearch(result);
  assert.deepEqual(summary, {
    query: "pine", country: "NZ", location: "Auckland", supplier: null, timestamp: "2026-09-08T01:02:05.000Z", count: 2,
    creditsReported: "not reported", nominalCreditEstimate: 2,
    headline: '2 source links for "pine" · NZ · Auckland · 2026-09-08T01:02:05.000Z',
  });
  const single = summarisePricingResearch({ ...result, location: undefined, candidates: result.candidates.slice(0, 1), creditsUsed: 2 });
  assert.equal(single.creditsReported, "2");
  assert.equal(single.location, null);
  assert.equal(single.headline, '1 source link for "pine" · NZ · 2026-09-08T01:02:05.000Z');
});

test("display summary names the supplier filter when the result carries include-only domains", () => {
  const base = {
    requestId: "req-9", query: "treated pine", country: "AU", startedAt: "2026-09-08T13:00:00.000Z", finishedAt: "2026-09-08T13:00:02.000Z",
    provider: "firecrawl" as const, endpoint: "search" as const, candidates: [], creditsUsed: null, nominalCreditEstimate: 2,
  };
  const filtered = pricingResearchResultSchema.parse({ ...base, includeDomains: ["www.bunnings.com.au"] });
  assert.equal(summarisePricingResearch(filtered).supplier, "www.bunnings.com.au");
  assert.match(summarisePricingResearch(filtered).headline, /www\.bunnings\.com\.au/);
  assert.equal(summarisePricingResearch(pricingResearchResultSchema.parse(base)).supplier, null);
  assert.throws(() => pricingResearchResultSchema.parse({ ...base, includeDomains: ["127.0.0.1"] }), "an IP literal is not a supplier hostname");
});

test("P-08 & P-07: unreviewed research never changes project costs; reviewed application preserves URL, retrieval time and currency", async () => {
  const result = pricingResearchResultSchema.parse({
    requestId: "req-p08-1",
    query: "90x45 MGP10 treated pine",
    country: "AU",
    startedAt: "2026-12-05T00:10:00.000Z",
    finishedAt: "2026-12-05T00:10:04.000Z",
    provider: "firecrawl",
    endpoint: "search",
    candidates: [{ url: "https://www.bunnings.com.au/mgp10-pine-90x45", title: "90x45 MGP10 Pine 2.4m" }],
    creditsUsed: 1,
    nominalCreditEstimate: 2,
  });

  const library = emptyPriceBookLibrary("job-p08");
  const beforeBytes = JSON.stringify(library);
  const draft = createResearchRateDraft(result, 0);
  assert.equal(draft.reviewed, false);
  assert.equal(draft.supplierHost, "www.bunnings.com.au");
  assert.equal(draft.retrievedAt, "2026-12-05T00:10:04.000Z");
  assert.equal(JSON.stringify(library), beforeBytes, "creating a draft never mutates the library");

  // Unconfirmed review is refused and leaves library byte-identical.
  await assert.rejects(
    () => applyReviewedResearchRate(library, result, draft, {
      confirmed: false, reviewedBy: "Estimator", description: "90x45 MGP10 Pine", unit: "ea", rate: "14.50", currency: "AUD", applyToWorksheet: true, quantity: "10",
    }),
    /unreviewed research/i,
  );
  assert.equal(JSON.stringify(library), beforeBytes);

  // Forged URL not present in the search result is refused.
  await assert.rejects(
    () => applyReviewedResearchRate(library, result, { ...draft, sourceUrl: "https://evil.example/fake" }, {
      confirmed: true, reviewedBy: "Estimator", description: "90x45 MGP10 Pine", unit: "ea", rate: "14.50", currency: "AUD",
    }),
    /must match a public HTTPS candidate/i,
  );
  assert.equal(JSON.stringify(library), beforeBytes);

  let n = 0;
  const makeId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}` as ReturnType<typeof crypto.randomUUID>;
  const now = "2026-12-05T00:12:00.000Z";

  // Explicit review saving rate book revision ONLY (applyToWorksheet: false) preserves provenance without changing totals.
  const savedOnly = await applyReviewedResearchRate(library, result, draft, {
    confirmed: true, reviewedBy: "Daniel", description: "90x45 MGP10 Pine", unit: "ea", rate: "14.50", currency: "AUD", taxBasis: "inclusive", taxPercent: "10", applyToWorksheet: false,
  }, { makeId, now });
  assert.equal(savedOnly.appliedToWorksheet, false);
  assert.equal(savedOnly.library.worksheet.length, 0);
  assert.deepEqual(pricedWorksheetTotals(savedOnly.library), []);
  assert.equal(savedOnly.provenance.sourceUrl, "https://www.bunnings.com.au/mgp10-pine-90x45");
  assert.equal(savedOnly.provenance.retrievedAt, "2026-12-05T00:10:04.000Z");
  assert.equal(savedOnly.provenance.currency, "AUD");
  const savedMeta = savedOnly.library.books[0].revisions[0].metadata;
  assert.equal(savedMeta.supplier, "www.bunnings.com.au");
  assert.equal(savedMeta.currency, "AUD");
  assert.equal(savedMeta.effectiveDate, "2026-12-05");
  assert.match(savedMeta.sourceReference, /https:\/\/www\.bunnings\.com\.au\/mgp10-pine-90x45/);
  assert.match(savedMeta.sourceReference, /2026-12-05T00:10:04\.000Z/);

  // Explicit review applying to worksheet updates total with full provenance.
  const applied = await applyReviewedResearchRate(library, result, draft, {
    confirmed: true, reviewedBy: "Daniel", description: "90x45 MGP10 Pine", unit: "ea", rate: "14.50", currency: "AUD", taxBasis: "inclusive", taxPercent: "10", applyToWorksheet: true, quantity: "10",
  }, { makeId, now });
  assert.equal(applied.appliedToWorksheet, true);
  assert.equal(applied.library.worksheet.length, 1);
  assert.equal(resolvePricedLine(applied.library, applied.library.worksheet[0]).amount, "145.00");
  assert.deepEqual(pricedWorksheetTotals(applied.library).map(t => [t.currency, t.amount, t.count]), [["AUD", "145.00", 1]]);

  // Quoted-only researched rate cannot be added as a numeric worksheet line.
  await assert.rejects(
    () => applyReviewedResearchRate(library, result, draft, {
      confirmed: true, reviewedBy: "Daniel", description: "Custom gate", unit: "ea", rate: "", quotedOnly: true, currency: "AUD", applyToWorksheet: true, quantity: "1",
    }, { makeId, now }),
    /quoted-only/i,
  );
  const quotedSaved = await applyReviewedResearchRate(library, result, draft, {
    confirmed: true, reviewedBy: "Daniel", description: "Custom gate", unit: "ea", rate: "", quotedOnly: true, currency: "AUD", applyToWorksheet: false,
  }, { makeId, now });
  assert.equal(quotedSaved.library.books[0].revisions[0].rows[0].rate, null);
  assert.equal(quotedSaved.library.books[0].revisions[0].rows[0].pricingBasis, "quoted-only");
  assert.equal(quotedSaved.library.worksheet.length, 0);
});
