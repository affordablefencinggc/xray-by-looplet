import { parsePriceBookLibrary } from "../../../src/studio/pricing/priceBooks.ts";
import { fixtureIds, fixtureTime, makeAcceptedMatchPricingFixture } from "../../../src/studio/procurement/acceptedMatchPricing.fixture.ts";
import { priceAcceptedMatch } from "../../../src/studio/procurement/acceptedMatchPricing.ts";

export const matchPricingIds = { ...fixtureIds, eastItem: fixtureIds.east, westItem: fixtureIds.west };

export function matchPricingFixture(jobId, { pricedEast = false } = {}) {
  const { library } = makeAcceptedMatchPricingFixture({ jobId });
  const current = pricedEast ? priceAcceptedMatch(library, fixtureIds.eastMatch, () => fixtureIds.eastLine, fixtureTime) : library;
  return parsePriceBookLibrary(JSON.stringify(current), jobId);
}
