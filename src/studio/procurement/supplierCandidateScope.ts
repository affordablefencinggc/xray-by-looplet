import { publicHttpsUrlIssue, type PricingResearchRequest, type SupplierCandidate } from "../pricing/pricingResearch.ts";

type CatalogueHit = { url: string; title?: string | null; description?: string | null };
type SupplierScope = Pick<PricingResearchRequest, "limit" | "includeDomains" | "excludeDomains">;

function withinSupplier(host: string, domain: string) {
  return host === domain || host.endsWith("." + domain);
}

/** Request domains are already validated and normalised by pricingResearchRequestSchema.
 * Keep provider order. Only eligible, unique catalogue links count towards the requested limit. */
export function selectSupplierCandidates(hits: readonly CatalogueHit[], request: SupplierScope) {
  const candidates: SupplierCandidate[] = [];
  const seen = new Set<string>();
  const include = request.includeDomains ?? [];
  const exclude = request.excludeDomains ?? [];
  const scoped = include.length > 0 || exclude.length > 0;
  let dropped = 0, duplicates = 0, outsideScope = 0;

  for (const hit of hits) {
    if (candidates.length >= request.limit) break;
    if (hit.url.length > 2048 || publicHttpsUrlIssue(hit.url) !== null) {
      dropped++;
      continue;
    }
    let key = hit.url;
    if (scoped) {
      const url = new URL(hit.url);
      if ((include.length && !include.some(domain => withinSupplier(url.hostname, domain)))
        || exclude.some(domain => withinSupplier(url.hostname, domain))) {
        outsideScope++;
        continue;
      }
      // URL normalises host case and the default HTTPS port. Keep the path, query and
      // fragment intact because the supplier can identify a different product with any of them.
      key = url.href;
    }
    if (seen.has(key)) {
      duplicates++;
      continue;
    }
    seen.add(key);
    const title = hit.title?.trim().slice(0, 300);
    const description = hit.description?.trim().slice(0, 1000);
    candidates.push({ url: hit.url, ...(title ? { title } : {}), ...(description ? { description } : {}) });
  }
  return { candidates, dropped, duplicates, outsideScope };
}
