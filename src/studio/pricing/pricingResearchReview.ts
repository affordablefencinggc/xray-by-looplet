import {
  addPricedLine,
  appendPriceBookRevision,
  parsePriceCsv,
  priceBookLibrarySchema,
  priceImportSchema,
  previewPriceRows,
  QUOTED_ONLY_LABEL,
  suggestPriceMapping,
  type PriceBookLibrary,
  type PriceConditions,
  type PriceMetadata,
} from "./priceBooks.ts";
import {
  isPublicHttpsUrl,
  pricingResearchResultSchema,
  type PricingResearchResult,
} from "./pricingResearch.ts";
import { typedRateCsv, typedRateProblem } from "./typedRate.ts";

export type ResearchRateDraft = {
  readonly reviewed: false;
  readonly requestId: string;
  readonly sourceUrl: string;
  readonly supplierHost: string;
  readonly retrievedAt: string;
  readonly country: string;
  readonly title: string;
};

export type ResearchRateReview = {
  /** P-08: must be explicitly true after the user inspects the source page and confirms the rate. */
  confirmed: boolean;
  reviewedBy: string;
  description: string;
  unit: string;
  rate: string;
  quotedOnly?: boolean;
  currency: string;
  taxBasis?: PriceMetadata["taxBasis"];
  taxPercent?: string;
  conditions?: PriceConditions;
  /** When true (and not quotedOnly), also adds one reviewed line to the priced worksheet. */
  applyToWorksheet?: boolean;
  quantity?: string;
};

export type ResearchRateApplyOptions = {
  now?: string;
  makeId?: () => ReturnType<typeof crypto.randomUUID>;
};

export type ResearchRateProvenance = {
  sourceUrl: string;
  retrievedAt: string;
  currency: string;
  supplier: string;
  reviewedBy: string;
  requestId: string;
};

export type ResearchRateApplyResult = {
  library: PriceBookLibrary;
  bookId: string;
  revision: number;
  sourceLine: number;
  appliedToWorksheet: boolean;
  provenance: ResearchRateProvenance;
};

const SOURCE_LINE = 2;
const sha256Hex = async (text: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))]
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");

/**
 * P-08: Creates an unreviewed draft bound to one candidate returned by supplier research.
 * Calling this never changes PriceBookLibrary or any project cost.
 */
export function createResearchRateDraft(result: PricingResearchResult, candidateIndex: number): ResearchRateDraft {
  const checked = pricingResearchResultSchema.parse(result);
  if (!Number.isInteger(candidateIndex) || candidateIndex < 0 || candidateIndex >= checked.candidates.length) {
    throw RangeError("Choose an existing supplier research candidate to review.");
  }
  const candidate = checked.candidates[candidateIndex];
  if (!isPublicHttpsUrl(candidate.url)) throw Error("Candidate URL must be a public HTTPS address.");
  const supplierHost = new URL(candidate.url).hostname;
  return Object.freeze({
    reviewed: false,
    requestId: checked.requestId,
    sourceUrl: candidate.url,
    supplierHost,
    retrievedAt: checked.finishedAt,
    country: checked.country,
    title: candidate.title?.trim() || checked.query,
  });
}

/**
 * P-08 + P-07: Applies a supplier research candidate ONLY after explicit user review, binding
 * retrieval time, verified source URL and quoted currency into a real price-book revision.
 * Unreviewed or invalid attempts throw without mutating the library.
 */
export async function applyReviewedResearchRate(
  library: PriceBookLibrary,
  result: PricingResearchResult,
  draft: ResearchRateDraft,
  review: ResearchRateReview,
  options: ResearchRateApplyOptions = {},
): Promise<ResearchRateApplyResult> {
  const current = priceBookLibrarySchema.parse(library);
  const checkedResult = pricingResearchResultSchema.parse(result);

  if (!review.confirmed) {
    throw Error("Unreviewed research cannot be applied. Confirm the reviewed supplier page and rate first.");
  }
  const reviewedBy = review.reviewedBy.trim();
  if (!reviewedBy || reviewedBy.length > 200) {
    throw Error("Enter who reviewed this supplier rate (1 to 200 characters).");
  }
  if (draft.requestId !== checkedResult.requestId || draft.retrievedAt !== checkedResult.finishedAt) {
    throw Error("Research draft does not match the recorded supplier search result.");
  }
  const matchedCandidate = checkedResult.candidates.find(c => c.url === draft.sourceUrl);
  if (!matchedCandidate || !isPublicHttpsUrl(matchedCandidate.url)) {
    throw Error("Reviewed URL must match a public HTTPS candidate returned by this search.");
  }

  const quotedOnly = Boolean(review.quotedOnly);
  const applyToWorksheet = Boolean(review.applyToWorksheet);
  if (quotedOnly && applyToWorksheet) {
    throw Error("A quoted-only researched rate cannot be added as a numeric worksheet line.");
  }
  const quantityForValidation = applyToWorksheet ? (review.quantity ?? "") : (quotedOnly ? "" : "1");
  const problem = typedRateProblem({
    description: review.description,
    unit: review.unit,
    rate: quotedOnly ? "" : review.rate,
    quantity: quantityForValidation,
    quotedOnly,
    taxBasis: review.taxBasis,
    taxPercent: review.taxPercent,
    currency: review.currency,
    conditions: review.conditions,
  });
  if (problem) throw Error(problem);

  const description = review.description.trim().replace(/\s+/g, " ");
  const unit = review.unit.trim().replace(/\s+/g, " ");
  const currency = review.currency.trim().toUpperCase();
  const rateText = quotedOnly ? QUOTED_ONLY_LABEL : review.rate.trim().replace(/^\$\s*/, "");
  const supplier = new URL(matchedCandidate.url).hostname;
  const effectiveDate = draft.retrievedAt.slice(0, 10);
  const sourceReference = `Reviewed by ${reviewedBy} from ${matchedCandidate.url} (retrieved ${draft.retrievedAt}, request ${draft.requestId})`;

  const csvText = typedRateCsv(description, unit, rateText, review.conditions);
  const table = parsePriceCsv(csvText, ",");
  const mapping = suggestPriceMapping(table.headers);
  const preview = previewPriceRows(table, mapping);
  if (preview.errors.length || preview.rows.length !== 1) {
    throw Error(preview.errors[0] ?? "Reviewed research rate could not be parsed.");
  }

  const taxBasis: PriceMetadata["taxBasis"] = review.taxBasis ?? "unspecified";
  const taxPercent = taxBasis === "unspecified" || !review.taxPercent?.trim() ? null : Number(review.taxPercent.trim());
  const incoming = priceImportSchema.parse({
    metadata: {
      supplier,
      currency,
      amountDecimals: 2,
      taxBasis,
      taxPercent,
      effectiveDate,
      sourceReference,
    },
    source: {
      fileName: `Reviewed research - ${supplier} - ${description}`.slice(0, 255),
      sha256: await sha256Hex(csvText),
      sizeBytes: new TextEncoder().encode(csvText).length,
      kind: "csv",
      delimiter: ",",
      headerRow: 1,
      headers: table.headers,
      mapping,
    },
    rows: preview.rows,
  });

  const makeId = options.makeId ?? (() => crypto.randomUUID());
  const now = options.now ?? new Date().toISOString();
  const bookName = `Researched: ${supplier} - ${description} (${unit})`.slice(0, 120);
  const existing = current.books.find(b => !b.archived && b.name.toLowerCase() === bookName.toLowerCase());
  const bookKey = (existing?.id ?? makeId()) as ReturnType<typeof crypto.randomUUID>;
  let next = appendPriceBookRevision(current, incoming, bookName, existing ? existing.id : null, () => bookKey, now);
  const bookId = existing?.id ?? bookKey;
  const revision = (existing?.revisions.length ?? 0) + 1;

  if (applyToWorksheet) {
    next = addPricedLine(next, bookId, revision, SOURCE_LINE, review.quantity!.trim(), makeId, now);
    next = priceBookLibrarySchema.parse({ ...next, revision: current.revision + 1 });
  }

  return {
    library: next,
    bookId,
    revision,
    sourceLine: SOURCE_LINE,
    appliedToWorksheet: applyToWorksheet,
    provenance: {
      sourceUrl: matchedCandidate.url,
      retrievedAt: draft.retrievedAt,
      currency,
      supplier,
      reviewedBy,
      requestId: draft.requestId,
    },
  };
}
