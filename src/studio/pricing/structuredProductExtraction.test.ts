import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildAssistantPricingProposal,
  extractStructuredProductFromSnippet,
} from "./structuredProductExtraction.ts";

test("P-03 / X-09: extracts SKU, specification, unit rate, tax basis, and verbatim excerpt into an unapplied proposal", () => {
  const offer = extractStructuredProductFromSnippet({
    url: "https://supplier.example.com.au/products/colorbond-1800",
    title: "Colorbond 1800mm Fencing Sheet - Monument",
    snippet: "SKU: CB-MON-1800. 0.35mm BMT steel infill sheet. AUD $42.50 per sheet inc. GST, available Brisbane.",
    retrievedAt: "2026-12-06T00:00:00.000Z",
  });
  assert.equal(offer.sku, "CB-MON-1800");
  assert.equal(offer.unitPriceCents, 4250);
  assert.equal(offer.currency, "AUD");
  assert.equal(offer.unit, "sheet");
  assert.equal(offer.priceBasis, "unit-rate");
  assert.equal(offer.taxBasis, "inc-gst");
  assert.equal(offer.reviewed, false);
  assert.match(offer.sourceExcerpt, /AUD \$42\.50/);

  const proposal = buildAssistantPricingProposal({
    proposalId: "prop-1",
    requestedItem: "Colorbond 1800 Sheet",
    offer,
  });
  assert.equal(proposal.requiresHumanReview, true);
  assert.equal(proposal.appliedToPriceBook, false);
  assert.match(proposal.rationale, /42\.50\/sheet/);
});

test("P-03 / X-09: POA / quoted-only listings never coerce to $0.00", () => {
  const offer = extractStructuredProductFromSnippet({
    url: "https://steel.example.com.au/beams/310ub40",
    title: "310UB40.4 Structural Steel Beam",
    snippet: "Code: UB310-40. Grade 300PLUS hot-rolled universal beam. POA - request a quote for tonnage pricing.",
    retrievedAt: "2026-12-06T00:00:00.000Z",
  });
  assert.equal(offer.sku, "UB310-40");
  assert.equal(offer.priceBasis, "quoted-only");
  assert.equal(offer.unitPriceCents, null);
});
