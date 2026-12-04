import { pricingResearchRequestSchema, type PricingResearchRequest, type PricingResearchResult } from "../pricing/pricingResearch.ts";
import { selectSupplierCandidates } from "./supplierCandidateScope.ts";

export type SupplierResearchFields = {
  query: string;
  country: string;
  location: string;
  domain: string;
  limit: number;
};

export const supplierLocationMaxLength = pricingResearchRequestSchema.shape.location.unwrap().maxLength ?? undefined;

function searchFilters(fields: SupplierResearchFields) {
  const location = fields.location.trim();
  const supplier = fields.domain.trim().toLowerCase();
  return {
    query: fields.query.trim(), country: fields.country.trim().toUpperCase(), limit: fields.limit,
    ...(location ? { location } : {}),
    ...(supplier ? { includeDomains: [supplier] } : {}),
  };
}

export function buildSupplierResearchRequest(fields: SupplierResearchFields, projectId: string, requestId: string) {
  return pricingResearchRequestSchema.safeParse({ ...searchFilters(fields), projectId, requestId });
}

type SearchScope = Pick<PricingResearchRequest, "query" | "country" | "location" | "includeDomains" | "excludeDomains">;

function sameDomains(left: string[] = [], right: string[] = []) {
  return left.length === right.length && left.every((domain, index) => domain === right[index]);
}

function sameScope(left: SearchScope, right: SearchScope) {
  return left.query === right.query && left.country === right.country
    && (left.location ?? "") === (right.location ?? "")
    && sameDomains(left.includeDomains, right.includeDomains) && sameDomains(left.excludeDomains, right.excludeDomains);
}

export function supplierResearchFieldsChanged(fields: SupplierResearchFields, submitted: PricingResearchRequest) {
  const current = searchFilters(fields);
  return current.limit !== submitted.limit || !sameScope(current, submitted);
}

export function supplierResearchResultMatches(submitted: PricingResearchRequest, result: SearchScope & { requestId: string }) {
  return submitted.requestId === result.requestId && sameScope(submitted, result);
}

export function prepareSupplierResearchResult(submitted: PricingResearchRequest, result: PricingResearchResult) {
  if (!supplierResearchResultMatches(submitted, result)) return null;
  if (!submitted.includeDomains?.length && !submitted.excludeDomains?.length) return { result, outsideScope: 0 };

  // An older service can apply its limit before checking suppliers. Count every
  // out-of-scope link it actually returned, including links after the first match.
  const selected = selectSupplierCandidates(result.candidates, { ...submitted, limit: result.candidates.length });
  if (!selected.outsideScope && result.candidates.length <= submitted.limit) return { result, outsideScope: 0 };
  const keptUrls = new Set(selected.candidates.slice(0, submitted.limit).map(candidate => candidate.url));
  const candidates = result.candidates.filter(candidate => keptUrls.delete(candidate.url));
  return { result: { ...result, candidates }, outsideScope: selected.outsideScope };
}
